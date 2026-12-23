const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyb761oz3VLs0exXc1Ig790LKv_bkAB_8SdKvrB3CM9a_ZCauFOyT3Z4jpQ7oA5oFuY/exec";
let allQuestions = [], imgCache = {}, score = 0, answeredCount = 0, activeCardIdx = null;

function switchMode(mode) {
  ["study", "test", "photos"].forEach(m => {
    document.getElementById("tab" + m[0].toUpperCase() + m.slice(1)).classList.toggle("active", mode === m);
    document.getElementById(m + "View").style.display = mode === m ? "block" : "none";
  });
  if (mode === "test") startMockTest();
  if (mode === "photos") renderPhotos();
}

function toggleSavedList(forceShow) {
  const box = document.getElementById("savedQuestionsBox");
  const btn = document.getElementById("toggleListBtn");
  const show = forceShow !== undefined ? forceShow : box.style.display === "none";
  box.style.display = show ? "block" : "none";
  btn.innerText = show ? "Hide Saved Questions" : "Show Saved Questions (" + allQuestions.length + ")";
}

function populateTopicDropdowns() {
  const topics = Array.from(new Set(allQuestions.map(q => (q.Topic || "General").trim()))).sort();
  const datalist = document.getElementById("topicSuggestions");
  const defaults = ["Tamil", "English", "General"];
  const allUnique = Array.from(new Set([...defaults, ...topics]));
  datalist.innerHTML = allUnique.map(t => `<option value="${escapeHTML(t)}"></option>`).join("");

  ["studyTopicFilter", "testTopicSelect"].forEach(id => {
    const sel = document.getElementById(id);
    const prev = sel.value || "ALL";
    sel.innerHTML = `<option value="ALL">All Topics (${allQuestions.length})</option>` +
      topics.map(t => {
        const count = allQuestions.filter(q => (q.Topic || "General").trim() === t).length;
        return `<option value="${escapeHTML(t)}">${escapeHTML(t)} (${count})</option>`;
      }).join("");
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  });
}

function extractDriveId(raw) {
  const str = String(raw || "").trim();
  if (!str || str.startsWith("data:image")) return "";
  if (str.startsWith("drive_id:")) return str.replace("drive_id:", "").trim();
  const match = str.replace(/^https?:\/\/google\.com/i, "").match(/[-\w]{28,}/);
  return match ? match[0] : "";
}

async function fetchDriveImage(rawUrl) {
  const str = String(rawUrl || "").trim();
  if (!str || str.startsWith("data:image")) return str;
  const fileId = extractDriveId(str);
  if (!fileId) return str;
  if (imgCache[fileId]) return imgCache[fileId];
  const res = await fetch(SCRIPT_URL + "?imgId=" + encodeURIComponent(fileId) + "&t=" + Date.now());
  const data = await res.json();
  if (data.dataUrl) { imgCache[fileId] = data.dataUrl; return data.dataUrl; }
  return "";
}

function hydrateAllImages() {
  document.querySelectorAll("img[data-raw-img]").forEach(async imgEl => {
    const resolved = await fetchDriveImage(imgEl.getAttribute("data-raw-img"));
    if (resolved) imgEl.src = resolved;
  });
}

async function openModalByIdx(event, idx) {
  if (event) { event.stopPropagation(); event.preventDefault(); }
  const item = allQuestions[idx];
  if (!item || !item.Image) return;

  let modal = document.getElementById("imgModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "imgModal";
    modal.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,0.95);z-index:99999;flex-direction:column;justify-content:center;align-items:center;padding:16px;";
    modal.onclick = () => { modal.style.display = "none"; };
    modal.innerHTML =
      '<button onclick="document.getElementById(\'imgModal\').style.display=\'none\'" style="position:absolute;top:16px;right:16px;background:#fff;color:#111;border:none;border-radius:999px;width:40px;height:40px;font-size:20px;font-weight:700;">✕</button>' +
      '<div style="overflow:auto;max-width:100%;max-height:76vh;display:flex;justify-content:center;" onclick="event.stopPropagation()"><img id="modalImg" src="" style="max-width:100%;max-height:76vh;border-radius:8px;transition:transform 0.2s;" /></div>' +
      '<div id="modalCaption" style="color:#f3f4f6;font-size:14px;margin-top:12px;text-align:center;"></div>' +
      '<div style="display:flex;gap:10px;margin-top:12px;" onclick="event.stopPropagation()">' +
        '<button onclick="const i=document.getElementById(\'modalImg\');const z=i.dataset.z===\'1\';i.style.transform=z?\'scale(1)\':\'scale(1.8)\';i.dataset.z=z?\'0\':\'1\';" style="background:#2563eb;color:#fff;padding:8px 16px;border-radius:6px;">Zoom In / Out</button>' +
        '<a id="modalDownloadBtn" download="diagram.jpg" style="background:#16a34a;color:#fff;text-decoration:none;padding:8px 16px;border-radius:6px;font-weight:600;font-size:13px;">Save to Phone</a>' +
      '</div>';
    document.body.appendChild(modal);
  }

  const modalImg = document.getElementById("modalImg");
  const modalCaption = document.getElementById("modalCaption");
  const dlBtn = document.getElementById("modalDownloadBtn");
  modalImg.style.transform = "scale(1)"; modalImg.dataset.z = "0"; modalImg.src = "";
  modalCaption.innerText = "Loading image for #" + (idx + 1) + "...";
  modal.style.display = "flex";

  const resolved = await fetchDriveImage(item.Image);
  modalImg.src = resolved;
  modalCaption.innerText = "#" + (idx + 1) + " [" + (item.Topic || "General") + "]: " + String(item.Question || "").split("\n")[0];
  dlBtn.href = resolved;
  dlBtn.download = "Question_" + (idx + 1) + ".jpg";
}

function compressImage(file, cb) {
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      const s = Math.min(1, 800 / img.width);
      c.width = img.width * s; c.height = img.height * s;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      cb(c.toDataURL("image/jpeg", 0.75));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function handleImageFile(e) {
  const file = e.target.files[0];
  if (file) compressImage(file, c => { document.getElementById("imgInput").value = c; updatePreview(c); });
}

function triggerCardPhoto(idx) {
  activeCardIdx = idx;
  document.getElementById("cardFilePicker").value = "";
  document.getElementById("cardFilePicker").click();
}

function handleCardPhotoUpload(e) {
  const file = e.target.files[0];
  if (file && activeCardIdx !== null) compressImage(file, c => savePhotoOnly(activeCardIdx, c));
}

async function attachPhotoToQuestion() {
  const qNum = Number(document.getElementById("targetQNum").value);
  const img = document.getElementById("imgInput").value.trim();
  if (!img || !qNum || qNum < 1 || qNum > allQuestions.length) return alert("Enter a valid question # and image.");
  const btn = document.getElementById("attachBtn");
  btn.disabled = true; btn.innerText = "Saving...";
  await savePhotoOnly(qNum - 1, img);
  btn.disabled = false; btn.innerText = "Add Photo to Q#";
  clearImage(); document.getElementById("targetQNum").value = "";
}

async function savePhotoOnly(idx, imgData) {
  await fetch(SCRIPT_URL, { method: "POST", body: JSON.stringify({ action: "photo", row: allQuestions[idx].row, image: imgData }) });
  await loadQA();
  alert("Photo attached to Question #" + (idx + 1) + "!");
}

async function updatePreview(src) {
  const box = document.getElementById("previewBox");
  if (!src.trim()) { box.style.display = "none"; return; }
  box.style.display = "block";
  document.getElementById("previewImg").src = await fetchDriveImage(src.trim());
}

function clearImage() {
  document.getElementById("imgInput").value = "";
  document.getElementById("filePicker").value = "";
  updatePreview("");
}

function normalizeText(s) { return String(s || "").trim().toLowerCase().replace(/\s+/g, " "); }

function findDuplicateIndex(qText, ignoreIdx) {
  const t = normalizeText(qText);
  return t ? allQuestions.findIndex((it, i) => i !== ignoreIdx && normalizeText(it.Question) === t) : -1;
}

function checkDuplicate() {
  const qIn = document.getElementById("qInput"), hint = document.getElementById("dupHint"), btn = document.getElementById("saveBtn");
  const ed = document.getElementById("editIdx").value;
  const dup = findDuplicateIndex(qIn.value, ed !== "" ? Number(ed) : -1);
  qIn.classList.toggle("duplicate-border", dup !== -1);
  hint.style.display = dup !== -1 ? "block" : "none";
  if (dup !== -1) hint.innerText = "Already added! Matches Question #" + (dup + 1) + ".";
  btn.disabled = dup !== -1;
}

async function loadQA() {
  const listEl = document.getElementById("qaList");
  listEl.innerHTML = '<div class="status">Loading questions...</div>';
  try {
    const res = await fetch(SCRIPT_URL);
    allQuestions = await res.json();
    document.getElementById("totalBadge").innerText = allQuestions.length + " Questions";
    const vis = document.getElementById("savedQuestionsBox").style.display !== "none";
    document.getElementById("toggleListBtn").innerText = vis ? "Hide Saved Questions" : "Show Saved Questions (" + allQuestions.length + ")";
    populateTopicDropdowns();
    filterQA();
    checkDuplicate();
    if (document.getElementById("photosView").style.display === "block") renderPhotos();
  } catch (err) {
    listEl.innerHTML = '<div class="status" style="color:#b91c1c;">Failed to load data. Check SCRIPT_URL.</div>';
  }
}

function renderQA(items) {
  const container = document.getElementById("qaList");
  if (!items.length) { container.innerHTML = '<div class="status">No questions found.</div>'; return; }
  container.innerHTML = items.map(({ item, originalIdx }) => {
    const viewImgBtn = item.Image ? `<button class="btn-sm btn-view-img" onclick="openModalByIdx(event, ${originalIdx})">View Image</button>` : "";
    const topic = escapeHTML(item.Topic || "General");
    return `<div class="qa-card" id="card-${originalIdx}">
      <div class="question-box" onclick="toggleBox(${originalIdx})">
        <span class="q-num">#${originalIdx + 1}</span>
        <div class="q-content">
          <span class="topic-badge">${topic}</span>
          <div class="q-text">${escapeHTML(item.Question)}</div>
        </div>
        <span class="icon">▼</span>
      </div>
      <div class="answer-box">
        <div class="a-text">Answer: ${escapeHTML(item.Answer)}</div>
        <div class="card-actions">
          ${viewImgBtn}
          <button class="btn-sm btn-photo-card" onclick="triggerCardPhoto(${originalIdx})">${item.Image ? "Change Photo" : "Add Photo"}</button>
          <button class="btn-sm btn-edit" onclick="startEdit(${originalIdx})">Edit</button>
          <button class="btn-sm btn-delete" onclick="deleteQA(${originalIdx})">Delete</button>
        </div>
      </div>
    </div>`;
  }).join("");
}

function renderPhotos() {
  const container = document.getElementById("photoGridContainer");
  const term = document.getElementById("photoSearchInput").value.toLowerCase();
  const photos = allQuestions.map((item, originalIdx) => ({ item, originalIdx }))
    .filter(({ item, originalIdx }) => item.Image && (String(item.Question || "").toLowerCase().includes(term) || ("#" + (originalIdx + 1)).includes(term)));
  if (!photos.length) {
    container.innerHTML = '<div class="status">No photos uploaded yet.</div>';
    return;
  }
  container.innerHTML = '<div class="photo-grid">' + photos.map(({ item, originalIdx }) => {
    const firstLine = String(item.Question || "").split("\n")[0];
    return `<div class="photo-card">
      <img src="" data-raw-img="${escapeHTML(item.Image)}" alt="Q#${originalIdx + 1}" onclick="openModalByIdx(event, ${originalIdx})" />
      <div class="photo-meta">
        <div class="photo-title">#${originalIdx + 1} [${escapeHTML(item.Topic || "General")}] • ${escapeHTML(firstLine)}</div>
        <div class="photo-actions">
          <button class="btn-view-full" onclick="openModalByIdx(event, ${originalIdx})">Full View</button>
          <button class="btn-view-full" onclick="jumpToQuestion(${originalIdx})">Go to Q#${originalIdx + 1}</button>
        </div>
      </div>
    </div>`;
  }).join("") + '</div>';
  hydrateAllImages();
}

function jumpToQuestion(idx) {
  switchMode("study");
  toggleSavedList(true);
  setTimeout(() => {
    const c = document.getElementById("card-" + idx);
    if (c) {
      c.classList.add("open");
      c.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, 100);
}

function toggleBox(idx) {
  const c = document.getElementById("card-" + idx);
  if (c) c.classList.toggle("open");
}

async function saveQA() {
  const q = document.getElementById("qInput").value.trim();
  const a = document.getElementById("aInput").value.trim();
  const img = document.getElementById("imgInput").value.trim();
  const topic = document.getElementById("topicInput").value.trim() || "General";
  const editIdx = document.getElementById("editIdx").value;
  const btn = document.getElementById("saveBtn");

  if (!q || !a) return alert("Enter both question and answer.");
  btn.disabled = true;
  btn.innerText = "Saving...";
  const payload = editIdx !== ""
    ? { action: "edit", row: allQuestions[Number(editIdx)].row, question: q, answer: a, image: img, topic }
    : { action: "add", question: q, answer: a, image: img, topic };

  await fetch(SCRIPT_URL, { method: "POST", body: JSON.stringify(payload) });
  resetForm();
  await loadQA();
  btn.disabled = false;
  btn.innerText = "+ Save Question";
}

function startEdit(idx) {
  const it = allQuestions[idx];
  document.getElementById("editIdx").value = idx;
  document.getElementById("qInput").value = it.Question;
  document.getElementById("aInput").value = it.Answer;
  document.getElementById("topicInput").value = it.Topic || "General";
  document.getElementById("imgInput").value = it.Image || "";
  updatePreview(it.Image || "");
  document.getElementById("saveBtn").innerText = "Update Question";
  document.getElementById("cancelBtn").style.display = "inline-block";
  checkDuplicate();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetForm() {
  document.getElementById("editIdx").value = "";
  document.getElementById("qInput").value = "";
  document.getElementById("aInput").value = "";
  document.getElementById("topicInput").value = "";
  clearImage();
  document.getElementById("saveBtn").innerText = "+ Save Question";
  document.getElementById("cancelBtn").style.display = "none";
  checkDuplicate();
}

async function deleteQA(idx) {
  if (!confirm("Delete Question #" + (idx + 1) + "?")) return;
  await fetch(SCRIPT_URL, { method: "POST", body: JSON.stringify({ action: "delete", row: allQuestions[idx].row }) });
  await loadQA();
}

function filterQA() {
  const term = document.getElementById("searchInput").value.toLowerCase();
  const topicSel = document.getElementById("studyTopicFilter").value;
  const filtered = allQuestions.map((item, originalIdx) => ({ item, originalIdx }))
    .filter(({ item, originalIdx }) => {
      const itemTopic = (item.Topic || "General").trim();
      const matchTopic = topicSel === "ALL" || itemTopic === topicSel;
      const matchText = String(item.Question || "").toLowerCase().includes(term) ||
        String(item.Answer || "").toLowerCase().includes(term) ||
        itemTopic.toLowerCase().includes(term) || ("#" + (originalIdx + 1)).includes(term);
      return matchTopic && matchText;
    });
  renderQA(filtered);
}

function startMockTest() {
  score = 0;
  answeredCount = 0;
  const container = document.getElementById("testList");
  const selectedTopic = document.getElementById("testTopicSelect").value;
  const testItems = allQuestions.map((item, originalIdx) => ({ item, originalIdx }))
    .filter(({ item }) => selectedTopic === "ALL" || (item.Topic || "General").trim() === selectedTopic);

  document.getElementById("scoreBanner").innerText = `Score: 0 / ${testItems.length} (${selectedTopic === "ALL" ? "All Topics" : selectedTopic})`;
  if (!testItems.length) {
    container.innerHTML = '<div class="status">No questions found for this topic.</div>';
    return;
  }

  container.innerHTML = testItems.map(({ item, originalIdx }, idx) => {
    const lines = String(item.Question || "").split("\n").map(l => l.trim()).filter(Boolean);
    const opts = lines.filter(l => /^[•\-*]?\s*[A-Da-d][).]/.test(l));
    const stem = lines.filter(l => !/^[•\-*]?\s*[A-Da-d][).]/.test(l));
    const imgTag = item.Image ? `<img class="q-img" src="" data-raw-img="${escapeHTML(item.Image)}" alt="Diagram" onclick="openModalByIdx(event, ${originalIdx})" />` : "";
    const btns = opts.length
      ? opts.map(o => {
          const c = o.replace(/^[•\-*]\s*/, "");
          return `<button class="option-btn" data-opt="${escapeHTML(c)}" onclick="checkMockAnswer(this, ${idx}, ${originalIdx}, ${testItems.length})">${escapeHTML(c)}</button>`;
        }).join("")
      : `<button class="option-btn" onclick="this.innerText='Answer: ' + escapeHTML(allQuestions[${originalIdx}].Answer)">Tap to Reveal Answer</button>`;
    return `<div class="test-card" id="test-card-${idx}">
      <span class="topic-badge">${escapeHTML(item.Topic || "General")}</span>
      <div style="font-weight:600;margin-bottom:8px;white-space:pre-wrap;">#${idx + 1}. ${escapeHTML(stem.join("\n"))}</div>
      ${imgTag}${btns}
    </div>`;
  }).join("");
  hydrateAllImages();
}

function checkMockAnswer(btn, cardIdx, originalIdx, totalInTest) {
  const card = document.getElementById("test-card-" + cardIdx);
  if (card.dataset.answered) return;
  card.dataset.answered = "true";
  answeredCount++;
  const chosen = btn.dataset.opt.trim().toLowerCase();
  const ans = String(allQuestions[originalIdx].Answer || "").replace(/^[•\-*]\s*/, "").trim().toLowerCase();
  const ok = chosen === ans || ans.startsWith(chosen.slice(0, 2)) || chosen.startsWith(ans.slice(0, 2));
  if (ok) {
    btn.classList.add("correct");
    score++;
  } else {
    btn.classList.add("wrong");
    card.querySelectorAll(".option-btn").forEach(b => {
      const v = (b.dataset.opt || "").trim().toLowerCase();
      if (v === ans || ans.startsWith(v.slice(0, 2)) || v.startsWith(ans.slice(0, 2))) b.classList.add("correct");
    });
  }
  const selTopic = document.getElementById("testTopicSelect").value;
  document.getElementById("scoreBanner").innerText = `Score: ${score} / ${totalInTest} (${selTopic === "ALL" ? "All Topics" : selTopic} • Answered: ${answeredCount})`;
}

function escapeHTML(s) {
  return String(s || "").replace(/[&<>'"]/g, t => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
  }[t]));
}

loadQA();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
