"""Phase 2 Handshake: Verify free AI trend sources (Hacker News + arXiv + HuggingFace)."""

import json
import urllib.request
import xml.etree.ElementTree as ET


def check_hackernews() -> list[str]:
    url = "https://hn.algolia.com/api/v1/search?query=Artificial%20Intelligence%20OR%20LLM&tags=story&hitsPerPage=3"
    req = urllib.request.Request(url, headers={"User-Agent": "Project9-LinkedInAI/1.0"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return [h.get("title", "Untitled") for h in data.get("hits", [])]


def check_arxiv() -> list[str]:
    url = "http://export.arxiv.org/api/query?search_query=cat:cs.AI&sortBy=submittedDate&sortOrder=descending&max_results=3"
    req = urllib.request.Request(url, headers={"User-Agent": "Project9-LinkedInAI/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        xml_data = resp.read().decode("utf-8")
    root = ET.fromstring(xml_data)
    ns = {"atom": "http://www.w3.org/2005/Atom"}
    titles = []
    for entry in root.findall("atom:entry", ns):
        t = entry.find("atom:title", ns)
        if t is not None and t.text:
            titles.append(" ".join(t.text.split()))
    return titles


def check_huggingface() -> list[str]:
    url = "https://huggingface.co/api/daily_papers?limit=3"
    req = urllib.request.Request(url, headers={"User-Agent": "Project9-LinkedInAI/1.0"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return [item.get("title", item.get("paper", {}).get("title", "Untitled")) for item in data[:3]]


def main() -> int:
    ok = True
    for name, fn in [
        ("HackerNews AI", check_hackernews),
        ("arXiv cs.AI", check_arxiv),
        ("HuggingFace Daily Papers", check_huggingface),
    ]:
        try:
            items = fn()
            print(f"[OK] {name}: {len(items)} items fetched")
            for idx, title in enumerate(items, 1):
                print(f"     {idx}. {title[:90]}")
        except Exception as exc:
            ok = False
            print(f"[FAIL] {name}: {exc}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

