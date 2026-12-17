let allPosts = [];
let currentSettings = {};
let currentTab = "ready";

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 3500);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data;
}

async function refreshAll() {
  const [postsData, settingsData] = await Promise.all([
    api("/api/posts"),
    api("/api/settings"),
  ]);
  allPosts = postsData.items || [];
  currentSettings = settingsData.settings || {};
  renderStats();
  renderTab();
}

function renderStats() {
  const ready = allPosts.filter((p) => ["pending_approval", "approved", "scheduled"].includes(p.status)).length;
  const posted = allPosts.filter((p) => p.status === "posted").length;
  const failed = allPosts.filter((p) => p.status === "failed").length;
  const cadence = currentSettings.cadence_days || 2;
  document.getElementById("statsRow").innerHTML = `
    <div class="stat-card"><div class="stat-label">Ready / Scheduled</div><div class="stat-val">${ready}</div></div>
    <div class="stat-card"><div class="stat-label">Posted Archive</div><div class="stat-val">${posted}</div></div>
    <div class="stat-card"><div class="stat-label">Failed</div><div class="stat-val">${failed}</div></div>
    <div class="stat-card"><div class="stat-label">Cadence</div><div class="stat-val">Every ${cadence}d · ${currentSettings.daily_run_time || "09:00"}</div></div>
  `;
}

function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === tab));
  renderTab();
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function renderPostCard(item) {
  const media = item.media || {};
  const mediaUrl = media.url_path || "";
  let mediaHtml = "";
  if (mediaUrl && media.type === "video") {
    mediaHtml = `<div class="media-preview"><video controls src="${mediaUrl}?t=${Date.now()}"></video></div>`;
  } else if (mediaUrl && media.type === "image") {
    mediaHtml = `<div class="media-preview"><img src="${mediaUrl}?t=${Date.now()}" alt="Generated visual" /></div>`;
  } else if (item.format !== "text") {
    mediaHtml = `<div class="meta-line" style="padding:10px; border:1px dashed var(--border); border-radius:8px;">No visual attached yet — click <strong>Regenerate Visual</strong> (requires Gemini image quota) or <strong>Upload Image/Video</strong>.</div>`;
  }

  const errMsg = item.linkedin_response?.error_message;
  const errHtml = errMsg ? `<div class="error-box">${escapeHtml(errMsg)}</div>` : "";
  const hashtags = (item.hashtags || []).join(" ");
  const sched = item.scheduled_for ? `Scheduled: ${item.scheduled_for}` : "";
  const postedAt = item.posted_at ? `Posted: ${item.posted_at}` : "";
  const captions = item.captions_text ? `<div class="meta-line"><strong>Captions:</strong> ${escapeHtml(item.captions_text)}</div>` : "";

  let actions = `<button class="btn btn-sm" onclick="openEditModal('${item.id}')">Edit</button>`;
  if (item.status === "pending_approval") {
    actions += `
      <button class="btn btn-sm btn-primary" onclick="approvePost('${item.id}')">Approve &amp; Schedule</button>
      <button class="btn btn-sm btn-success" onclick="publishNow('${item.id}')">Post Now</button>
      <button class="btn btn-sm" onclick="rejectPost('${item.id}')">Reject</button>
    `;
  } else if (item.status === "scheduled" || item.status === "approved") {
    actions += `<button class="btn btn-sm btn-success" onclick="publishNow('${item.id}')">Post Now</button>`;
  } else if (item.status === "failed") {
    actions += `<button class="btn btn-sm btn-primary" onclick="retryPost('${item.id}')">Retry Publish</button>`;
  }
  if (item.format !== "text" && item.status !== "posted") {
    actions += `<button class="btn btn-sm" onclick="genMedia('${item.id}')">Regenerate Visual</button>`;
  }
  if (item.status !== "posted") {
    actions += `<button class="btn btn-sm" onclick="triggerUploadMedia('${item.id}')">Upload Image/Video</button>`;
  }
  actions += `<button class="btn btn-sm btn-danger" onclick="deletePost('${item.id}')">Delete</button>`;

  return `
    <article class="card">
      <div class="card-header">
        <h3 class="card-title">${escapeHtml(item.topic)}</h3>
        <div class="badges">
          <span class="badge ${item.status}">${item.status.replace("_", " ")}</span>
          <span class="badge">${item.format}</span>
          <span class="badge">${item.tone}</span>
          <span class="badge">${item.pillar.replace("_", " ")}</span>
        </div>
      </div>
      <div class="meta-line">${sched} ${postedAt} · Source: ${escapeHtml(item.trend_source?.source_name || item.source)}</div>
      <div class="post-body">${escapeHtml(item.post_text)}${hashtags ? "\n\n" + escapeHtml(hashtags) : ""}</div>
      ${captions}
      ${mediaHtml}
      ${errHtml}
      <div class="card-actions">${actions}</div>
    </article>
  `;
}

async function renderTab() {
  const main = document.getElementById("mainContent");
  if (currentTab === "ready") {
    const items = allPosts.filter((p) => ["pending_approval", "approved", "scheduled"].includes(p.status));
    main.innerHTML = items.length
      ? `<div class="cards-grid">${items.map(renderPostCard).join("")}</div>`
      : `<div class="empty-state">No content waiting to be posted. Click <strong>Generate AI Draft</strong> or <strong>Paste / Create Post</strong>.</div>`;
  } else if (currentTab === "posted") {
    const items = allPosts.filter((p) => p.status === "posted");
    main.innerHTML = items.length
      ? `<div class="cards-grid">${items.map(renderPostCard).join("")}</div>`
      : `<div class="empty-state">No posts published yet.</div>`;
  } else if (currentTab === "failed") {
    const items = allPosts.filter((p) => p.status === "failed");
    main.innerHTML = items.length
      ? `<div class="cards-grid">${items.map(renderPostCard).join("")}</div>`
      : `<div class="empty-state">Zero failed posts.</div>`;
  } else if (currentTab === "schedule") {
    await renderScheduleAndTrends(main);
  } else if (currentTab === "settings") {
    renderSettings(main);
  }
}

async function renderScheduleAndTrends(main) {
  const scheduled = allPosts.filter((p) => ["pending_approval", "approved", "scheduled"].includes(p.status));
  let trends = [];
  try {
    const data = await api("/api/trends");
    trends = data.trends || [];
  } catch (e) {}

  main.innerHTML = `
    <div class="split-grid">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Upcoming Queue (Alternate Days · ${currentSettings.daily_run_time || "09:00"})</h3>
          <button class="btn btn-sm btn-primary" onclick="runCronNow()">Run Cron Check Now</button>
        </div>
        ${scheduled.length ? scheduled.map((s) => `
          <div style="padding:10px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; gap:10px; align-items:center;">
            <div>
              <strong>${escapeHtml(s.topic)}</strong>
              <div class="meta-line">${s.status} · ${s.scheduled_for || "Unscheduled"}</div>
            </div>
            <button class="btn btn-sm" onclick="openEditModal('${s.id}')">Reschedule</button>
          </div>
        `).join("") : `<p class="meta-line">No upcoming scheduled posts.</p>`}
      </div>
      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">Live AI Industry Trends</h3>
        ${trends.map((t) => `
          <div style="padding:10px 0; border-bottom:1px solid var(--border);">
            <div style="font-weight:600; font-size:13px;">${escapeHtml(t.title)}</div>
            <div class="meta-line">${escapeHtml(t.source_name)}</div>
            <button class="btn btn-sm" onclick="generateFromTopic('${escapeHtml(t.title).replace(/'/g, "")}')">Draft from this Trend</button>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

function renderSettings(main) {
  const s = currentSettings;
  main.innerHTML = `
    <form class="card" onsubmit="saveSettings(event)">
      <h3 class="card-title" style="margin-bottom:14px;">Content Generation &amp; Schedule Settings</h3>
      <div class="form-grid">
        <div class="field">
          <label>LLM Provider</label>
          <select id="sProvider">
            <option value="gemini" ${s.llm_provider === "gemini" ? "selected" : ""}>Gemini</option>
            <option value="groq" ${s.llm_provider === "groq" ? "selected" : ""}>Groq</option>
          </select>
        </div>
        <div class="field">
          <label>Gemini Text Model</label>
          <input type="text" id="sTextModel" value="${escapeHtml(s.text_model || "gemini-3-flash-preview")}" />
        </div>
        <div class="field">
          <label>Image Provider</label>
          <select id="sImageProvider">
            <option value="comfyui" ${s.image_provider === "comfyui" ? "selected" : ""}>ComfyUI (Local Free)</option>
            <option value="elevenlabs" ${(s.image_provider || "elevenlabs") === "elevenlabs" ? "selected" : ""}>ElevenLabs</option>
            <option value="gemini" ${s.image_provider === "gemini" ? "selected" : ""}>Gemini Nano Banana</option>
          </select>
        </div>
        <div class="field">
          <label>ComfyUI URL</label>
          <input type="text" id="sComfyUrl" value="${escapeHtml(s.comfyui_url || "http://127.0.0.1:8189")}" />
        </div>
        <div class="field">
          <label>ComfyUI Checkpoint (blank = auto)</label>
          <input type="text" id="sComfyCkpt" value="${escapeHtml(s.comfyui_checkpoint || "")}" placeholder="Auto-detect first installed checkpoint" />
        </div>
        <div class="field">
          <label>ElevenLabs Image Model</label>
          <input type="text" id="sElevenImageModel" value="${escapeHtml(s.elevenlabs_image_model || "gpt-image-2")}" />
        </div>
        <div class="field">
          <label>Nano Banana Image Model</label>
          <input type="text" id="sImageModel" value="${escapeHtml(s.image_model || "gemini-nano-banana-2.1")}" />
        </div>
        <div class="field">
          <label>Groq Model</label>
          <input type="text" id="sGroqModel" value="${escapeHtml(s.groq_model || "openai/gpt-oss-120b")}" />
        </div>
        <div class="field">
          <label>Default Format</label>
          <select id="sFormat">
            <option value="image" ${s.default_format === "image" ? "selected" : ""}>Image (Nano Banana)</option>
            <option value="text" ${s.default_format === "text" ? "selected" : ""}>Text Only</option>
            <option value="video" ${s.default_format === "video" ? "selected" : ""}>Video (Captioned MP4)</option>
          </select>
        </div>
        <div class="field">
          <label>Post Cadence (Days — 2 = Alternate Days)</label>
          <input type="number" min="1" max="14" id="sCadence" value="${s.cadence_days || 2}" />
        </div>
        <div class="field">
          <label>Run Time (24h)</label>
          <input type="time" id="sTime" value="${s.daily_run_time || "09:00"}" />
        </div>
        <div class="field">
          <label>Timezone</label>
          <input type="text" id="sTz" value="${escapeHtml(s.timezone || "Asia/Kolkata")}" />
        </div>
      </div>
      <div class="field">
        <label>LinkedIn Profile Context</label>
        <textarea id="sProfile" rows="2">${escapeHtml(s.profile_context || "")}</textarea>
      </div>
      <div class="field">
        <label>Master Generation Prompt</label>
        <textarea id="sPrompt" rows="8">${escapeHtml(s.generation_prompt || "")}</textarea>
      </div>
      <label class="checkbox-row">
        <input type="checkbox" id="sAutoGen" ${s.auto_generate_drafts ? "checked" : ""} />
        <span>Automatically generate next pending draft if queue is empty (still requires approval before posting)</span>
      </label>
      <div class="modal-footer">
        <button type="submit" class="btn btn-primary">Save Settings</button>
      </div>
    </form>
  `;
}

function openModal(id) { document.getElementById(id).classList.remove("hidden"); }
function closeModal(id) { document.getElementById(id).classList.add("hidden"); }

function openCreateModal() {
  document.getElementById("postModalTitle").textContent = "Paste / Create LinkedIn Post";
  document.getElementById("editPostId").value = "";
  document.getElementById("postForm").reset();
  document.getElementById("createActions").classList.remove("hidden");
  document.getElementById("editActions").classList.add("hidden");
  openModal("postModal");
}

function openEditModal(id) {
  const item = allPosts.find((p) => p.id === id);
  if (!item) return;
  document.getElementById("postModalTitle").textContent = "Edit LinkedIn Post";
  document.getElementById("editPostId").value = item.id;
  document.getElementById("fTopic").value = item.topic || "";
  document.getElementById("fFormat").value = item.format || "text";
  document.getElementById("fTone").value = item.tone || "practical";
  document.getElementById("fPillar").value = item.pillar || "architecture_breakdown";
  document.getElementById("fPostText").value = item.post_text || "";
  document.getElementById("fHashtags").value = (item.hashtags || []).join(" ");
  document.getElementById("fCaptions").value = item.captions_text || "";
  document.getElementById("fMediaPrompt").value = item.media?.prompt_used || "";
  document.getElementById("fScheduledFor").value = item.scheduled_for ? item.scheduled_for.slice(0, 16) : "";
  document.getElementById("createActions").classList.add("hidden");
  document.getElementById("editActions").classList.remove("hidden");
  openModal("postModal");
}

function openGenerateModal() { openModal("genModal"); }

async function submitPostForm(e) {
  e.preventDefault();
  const editId = document.getElementById("editPostId").value;
  const hashtags = document.getElementById("fHashtags").value.split(/\s+/).filter(Boolean);
  const schedRaw = document.getElementById("fScheduledFor").value;
  const payload = {
    topic: document.getElementById("fTopic").value,
    format: document.getElementById("fFormat").value,
    tone: document.getElementById("fTone").value,
    pillar: document.getElementById("fPillar").value,
    post_text: document.getElementById("fPostText").value,
    hashtags,
    captions_text: document.getElementById("fCaptions").value,
    scheduled_for: schedRaw ? schedRaw + ":00+05:30" : null,
  };

  try {
    if (editId) {
      await api(`/api/posts/${editId}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("Post updated");
    } else {
      payload.media_prompt = document.getElementById("fMediaPrompt").value;
      payload.generate_media = document.getElementById("fGenMedia").checked;
      payload.action = document.getElementById("fAction").value;
      await api("/api/posts", { method: "POST", body: JSON.stringify(payload) });
      showToast(payload.action === "post_now" ? "Published to LinkedIn!" : "Post saved!");
    }
    closeModal("postModal");
    await refreshAll();
  } catch (err) {
    showToast("Error: " + err.message);
  }
}

async function submitGenerateForm(e) {
  e.preventDefault();
  const btn = document.getElementById("btnGenSubmit");
  btn.disabled = true;
  btn.textContent = "Generating...";
  try {
    await api("/api/posts/generate", {
      method: "POST",
      body: JSON.stringify({
        format: document.getElementById("gFormat").value || null,
        pillar: document.getElementById("gPillar").value || null,
        tone: document.getElementById("gTone").value || null,
        custom_topic: document.getElementById("gTopic").value || null,
        generate_media: true,
      }),
    });
    closeModal("genModal");
    showToast("AI Draft generated & queued for approval!");
    await refreshAll();
  } catch (err) {
    showToast("Generation error: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Generate Draft";
  }
}

async function generateFromTopic(topic) {
  showToast("Generating draft from trend...");
  try {
    await api("/api/posts/generate", {
      method: "POST",
      body: JSON.stringify({ custom_topic: topic, generate_media: true }),
    });
    showToast("Draft created!");
    switchTab("ready");
    await refreshAll();
  } catch (err) {
    showToast("Error: " + err.message);
  }
}

async function approvePost(id) {
  await api(`/api/posts/${id}/approve`, { method: "POST" });
  showToast("Approved & scheduled for next 9:00 AM slot!");
  await refreshAll();
}
async function rejectPost(id) {
  await api(`/api/posts/${id}/reject`, { method: "POST" });
  showToast("Draft rejected");
  await refreshAll();
}
async function publishNow(id) {
  if (!confirm("Publish this post to your LinkedIn profile right now?")) return;
  try {
    const res = await api(`/api/posts/${id}/publish-now`, { method: "POST" });
    showToast(res.item?.status === "posted" ? "Published to LinkedIn!" : "Publish failed — check Failed tab");
    await refreshAll();
  } catch (err) {
    showToast("Error: " + err.message);
  }
}
async function retryPost(id) {
  const res = await api(`/api/posts/${id}/retry`, { method: "POST" });
  showToast(res.item?.status === "posted" ? "Retry succeeded!" : "Retry failed");
  await refreshAll();
}
async function genMedia(id) {
  showToast("Generating visual via Nano Banana...");
  try {
    await api(`/api/posts/${id}/generate-media`, { method: "POST" });
    showToast("Visual updated!");
    await refreshAll();
  } catch (err) {
    showToast("Media error: " + err.message);
  }
}
function triggerUploadMedia(id) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*,video/*";
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await api(`/api/posts/${id}/upload-media`, {
          method: "POST",
          body: JSON.stringify({ filename: file.name, data_base64: reader.result }),
        });
        showToast("Media uploaded & attached!");
        await refreshAll();
      } catch (err) {
        showToast("Upload error: " + err.message);
      }
    };
    reader.readAsDataURL(file);
  };
  input.click();
}
async function deletePost(id) {
  if (!confirm("Delete this post permanently?")) return;
  await api(`/api/posts/${id}`, { method: "DELETE" });
  showToast("Post deleted");
  await refreshAll();
}
async function runCronNow() {
  try {
    const res = await api("/api/dashboard/run-cron", { method: "POST" });
    showToast(`Cron checked: published=${res.published_ids.length}, generated=${res.generated_draft_id ? 1 : 0}`);
    await refreshAll();
  } catch (err) {
    showToast("Cron error: " + err.message);
  }
}
async function saveSettings(e) {
  e.preventDefault();
  await api("/api/settings", {
    method: "PUT",
    body: JSON.stringify({
      llm_provider: document.getElementById("sProvider").value,
      text_model: document.getElementById("sTextModel").value,
      image_provider: document.getElementById("sImageProvider").value,
      comfyui_url: document.getElementById("sComfyUrl").value,
      comfyui_checkpoint: document.getElementById("sComfyCkpt").value,
      elevenlabs_image_model: document.getElementById("sElevenImageModel").value,
      image_model: document.getElementById("sImageModel").value,
      groq_model: document.getElementById("sGroqModel").value,
      default_format: document.getElementById("sFormat").value,
      cadence_days: parseInt(document.getElementById("sCadence").value, 10) || 2,
      daily_run_time: document.getElementById("sTime").value,
      timezone: document.getElementById("sTz").value,
      profile_context: document.getElementById("sProfile").value,
      generation_prompt: document.getElementById("sPrompt").value,
      auto_generate_drafts: document.getElementById("sAutoGen").checked,
    }),
  });
  showToast("Settings saved!");
  await refreshAll();
}

refreshAll();

