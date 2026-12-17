"""Layer 3 Tool: Generate images (ElevenLabs / Gemini Nano Banana) and captioned MP4 videos."""

from __future__ import annotations

import base64
import json
import os
import random
import shutil
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from db import MEDIA_DIR, get_content_item, get_settings, update_content_item
from verify_env import load_env_file

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _generate_comfyui_image(prompt: str, comfyui_url: str, checkpoint: str) -> tuple[bytes, str]:
    base = (comfyui_url or "http://127.0.0.1:8189").rstrip("/")
    ckpt = (checkpoint or "").strip()

    if not ckpt:
        with urllib.request.urlopen(f"{base}/object_info/CheckpointLoaderSimple", timeout=10) as resp:
            info = json.loads(resp.read().decode("utf-8"))
        ckpts = info.get("CheckpointLoaderSimple", {}).get("input", {}).get("required", {}).get("ckpt_name", [[]])[0]
        if not ckpts:
            raise RuntimeError(f"No checkpoints found in ComfyUI at {base}/models/checkpoints")
        ckpt = ckpts[0]

    workflow = {
        "3": {
            "class_type": "KSampler",
            "inputs": {
                "cfg": 7.0,
                "denoise": 1.0,
                "latent_image": ["5", 0],
                "model": ["4", 0],
                "negative": ["7", 0],
                "positive": ["6", 0],
                "sampler_name": "euler",
                "scheduler": "normal",
                "seed": random.randint(1, 2**31 - 1),
                "steps": 20,
            },
        },
        "4": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt}},
        "5": {"class_type": "EmptyLatentImage", "inputs": {"batch_size": 1, "height": 1024, "width": 1024}},
        "6": {
            "class_type": "CLIPTextEncode",
            "inputs": {
                "clip": ["4", 1],
                "text": f"clean minimal tech editorial visual, dark slate background, high contrast: {prompt}",
            },
        },
        "7": {
            "class_type": "CLIPTextEncode",
            "inputs": {"clip": ["4", 1], "text": "blurry, watermark, cluttered text, low quality"},
        },
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["3", 0], "vae": ["4", 2]}},
        "9": {"class_type": "SaveImage", "inputs": {"filename_prefix": "linkedin_ai", "images": ["8", 0]}},
    }

    req = urllib.request.Request(
        f"{base}/prompt",
        data=json.dumps({"prompt": workflow}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        prompt_id = json.loads(resp.read().decode("utf-8"))["prompt_id"]

    img_meta = None
    for _ in range(90):
        time.sleep(2)
        with urllib.request.urlopen(f"{base}/history/{prompt_id}", timeout=10) as h_resp:
            hist = json.loads(h_resp.read().decode("utf-8"))
        if prompt_id in hist:
            outputs = hist[prompt_id].get("outputs", {})
            for node_out in outputs.values():
                if node_out.get("images"):
                    img_meta = node_out["images"][0]
                    break
        if img_meta:
            break

    if not img_meta:
        raise RuntimeError(f"ComfyUI generation timed out (prompt_id={prompt_id})")

    query = urllib.parse.urlencode({
        "filename": img_meta["filename"],
        "subfolder": img_meta.get("subfolder", ""),
        "type": img_meta.get("type", "output"),
    })
    with urllib.request.urlopen(f"{base}/view?{query}", timeout=30) as img_resp:
        return img_resp.read(), f"comfyui:{ckpt}"


def _generate_elevenlabs_image(prompt: str, model: str) -> tuple[bytes, str]:
    api_key = os.getenv("ELEVENLABS_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("ELEVENLABS_API_KEY is missing")

    model_id = (model or "gpt-image-2").strip()
    styled_prompt = (
        f"Clean, professional, high-contrast LinkedIn editorial tech visual, minimal text: {prompt}"
    )
    payload = json.dumps({"model_id": model_id, "prompt": styled_prompt}).encode("utf-8")
    req = urllib.request.Request(
        "https://api.elevenlabs.io/v1/flows/image",
        data=payload,
        headers={
            "Content-Type": "application/json",
            "xi-api-key": api_key,
            "User-Agent": "Project9-LinkedInAI/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            created = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"ElevenLabs POST HTTP {exc.code}: {body[:300]}")

    gen_id = created.get("id")
    if created.get("url"):
        img_url = created["url"]
    elif gen_id:
        img_url = ""
        poll_url = f"https://api.elevenlabs.io/v1/flows/image/{gen_id}"
        for _ in range(30):
            time.sleep(2)
            poll_req = urllib.request.Request(
                poll_url,
                headers={"xi-api-key": api_key, "User-Agent": "Project9-LinkedInAI/1.0"},
            )
            with urllib.request.urlopen(poll_req, timeout=20) as p_resp:
                status_data = json.loads(p_resp.read().decode("utf-8"))
            st = (status_data.get("status") or "").lower()
            if st == "completed" and status_data.get("url"):
                img_url = status_data["url"]
                break
            if st in ("failed", "error"):
                raise RuntimeError(f"ElevenLabs generation failed: {status_data}")
        if not img_url:
            raise RuntimeError(f"ElevenLabs generation timed out (id={gen_id})")
    else:
        raise RuntimeError(f"Unexpected ElevenLabs response: {created}")

    dl_req = urllib.request.Request(img_url, headers={"User-Agent": "Project9-LinkedInAI/1.0"})
    with urllib.request.urlopen(dl_req, timeout=30) as img_resp:
        return img_resp.read(), f"elevenlabs:{model_id}"


def _generate_nano_banana_image(prompt: str, model: str) -> tuple[bytes, str]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is missing")

    candidates = [
        model,
        "gemini-nano-banana-2.1",
        "gemini-3.1-flash-image-preview",
        "gemini-3-pro-image-preview",
        "gemini-2.5-flash-image",
    ]
    seen: list[str] = []
    for m in candidates:
        if m and m not in seen:
            seen.append(m)

    last_err: Exception | None = None
    for m in seen:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={api_key}"
        payload = json.dumps({
            "contents": [{"parts": [{"text": f"Create a clean, professional, high-contrast LinkedIn visual (editorial tech style, minimal text): {prompt}"}]}],
            "generationConfig": {"responseModalities": ["IMAGE"]},
        }).encode("utf-8")
        req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=45) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            parts = data["candidates"][0]["content"]["parts"]
            for part in parts:
                inline = part.get("inlineData") or part.get("inline_data")
                if inline and inline.get("data"):
                    return base64.b64decode(inline["data"]), m
        except Exception as exc:
            last_err = exc
            continue
    raise RuntimeError(f"Image generation failed across {seen}: {last_err}")


def _build_captioned_video(image_path: Path, video_path: Path, captions_text: str) -> bool:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        return False

    safe_caption = (captions_text or "AI Architecture Breakdown").replace("'", "\\'").replace(":", "\\:")
    words = safe_caption.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        if len(cur) + len(w) + 1 <= 42:
            cur = f"{cur} {w}".strip()
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    wrapped = "\\n".join(lines[:4])

    vf = (
        "scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,"
        "zoompan=z='min(zoom+0.0008,1.08)':d=180:s=1080x1080:fps=30,"
        f"drawbox=x=40:y=840:w=1000:h=190:color=black@0.72:t=fill,"
        f"drawtext=text='{wrapped}':fontcolor=white:fontsize=34:line_spacing=10:"
        "x=(w-text_w)/2:y=870"
    )
    cmd = [
        ffmpeg, "-y", "-loop", "1", "-i", str(image_path),
        "-t", "6", "-vf", vf, "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(video_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    return res.returncode == 0 and video_path.exists()


def generate_media_for_item(item_id: str) -> dict[str, Any]:
    load_env_file(PROJECT_ROOT / ".env")
    item = get_content_item(item_id)
    if not item:
        raise ValueError(f"Content item {item_id} not found")

    fmt = item.get("format", "text")
    if fmt == "text":
        return item

    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    cfg = get_settings()
    prompt = item.get("media", {}).get("prompt_used") or item.get("topic", "AI System Architecture")
    provider = (cfg.get("image_provider") or "elevenlabs").lower()

    if provider == "comfyui":
        img_bytes, model_used = _generate_comfyui_image(
            prompt,
            cfg.get("comfyui_url", "http://127.0.0.1:8189"),
            cfg.get("comfyui_checkpoint", ""),
        )
    elif provider == "elevenlabs":
        try:
            img_bytes, model_used = _generate_elevenlabs_image(
                prompt, cfg.get("elevenlabs_image_model", "gpt-image-2")
            )
        except Exception as el_exc:
            if os.getenv("GEMINI_API_KEY", "").strip():
                try:
                    img_bytes, model_used = _generate_nano_banana_image(
                        prompt, cfg.get("image_model", "gemini-nano-banana-2.1")
                    )
                except Exception:
                    raise el_exc
            else:
                raise el_exc
    else:
        img_bytes, model_used = _generate_nano_banana_image(
            prompt, cfg.get("image_model", "gemini-nano-banana-2.1")
        )

    img_path = MEDIA_DIR / f"{item_id}.png"
    img_path.write_bytes(img_bytes)

    media_info = {
        "type": "image",
        "local_path": str(img_path),
        "url_path": f"/media/{item_id}.png",
        "prompt_used": prompt,
        "model_used": model_used,
    }

    if fmt == "video":
        vid_path = MEDIA_DIR / f"{item_id}.mp4"
        if _build_captioned_video(img_path, vid_path, item.get("captions_text", "")):
            media_info.update({
                "type": "video",
                "local_path": str(vid_path),
                "url_path": f"/media/{item_id}.mp4",
                "model_used": f"{model_used} + ffmpeg-captions",
            })

    return update_content_item(item_id, {"media": media_info}) or item
