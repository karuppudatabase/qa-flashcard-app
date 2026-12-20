const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyb761oz3VLs0exXc1Ig790LKv_bkAB_8SdKvrB3CM9a_ZCauFOyT3Z4jpQ7oA5oFuY/exec";
let allQuestions = [];
let imgCache = {};
let score = 0, answeredCount = 0;
let activeCardIdx = null;

function switchMode(mode) {
  document.getElementById("tabStudy").classList.toggle("active", mode === "study");
  document.getElementById("tabTest").classList.toggle("active", mode === "test");
  document.getElementById("tabPhotos").classList.toggle("active", mode === "photos");

  document.getElementById("studyView").style.display = mode === "study" ? "block" : "none";
  document.getElementById("testView").style.display = mode === "test" ? "block" : "none";
  document.getElementById("photosView").style.display = mode === "photos" ? "block" : "none";

  if (mode === "test") startMockTest();
  if (mode === "photos") renderPhotos();
}

function toggleSavedList(forceShow) {
  const box = document.getElementById("savedQuestionsBox");
  const btn = document.getElementById("toggleListBtn");
  const shouldShow = forceShow !== undefined ? forceShow : box.style.display === "none";
  box.style.display = shouldShow ? "block" : "none";
  btn.innerText = shouldShow
    ? "Hide Saved Questions"
    : "Show Saved Questions (" + allQuestions.length + ")";
}

function extractDriveId(raw) {
  const str = String(raw || "").trim();
  if (!str || str.startsWith("data:image")) return "";
  if (str.startsWith("drive_id:")) return str.replace("drive_id:", "").trim();
  const cleaned = str.replace(/^https?:\/\/google\.com/i, "");
  const match = cleaned.match(/[-\w]{28,}/);
  return match ? match[0] : "";
}

async function fetchDriveImage(rawUrl) {
  const str = String(rawUrl || "").trim();
  if (!str) return "";
  if (str.startsWith("data:image")) return str;
  const fileId = extractDriveId(str);
  if (!fileId) return str;
  if (imgCache[fileId] && imgCache[fileId].startsWith("data:image")) {
    return imgCache[fileId];
  }

  const res = await fetch(SCRIPT_URL + "?imgId=" + encodeURIComponent(fileId) + "&t=" + Date.now());
  const data = await res.json();
  if (data.error) {
    alert("Drive Image Error: " + data.error);
    return "";
  }
  if (data.dataUrl) {
    imgCache[fileId] = data.dataUrl;
    return data.dataUrl;
  }
  return "";
}

function hydrateAllImages() {
  document.querySelectorAll("img[data-raw-img]").forEach(async (imgEl) => {
    const raw = imgEl.getAttribute("data-raw-img");
    if (!raw) return;
    try {
      const resolved = await fetchDriveImage(raw);
      if (resolved) imgEl.src = resolved;
    } catch (err) {
      console.error("Image load error:", err);
    }
  });
}

async function openModalByIdx(event, idx) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  const item = allQuestions[idx];
  if (!item || !item.Image) return;

  let modal = document.getElementById("imgModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "imgModal";
    modal.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,0.95);z-index:99999;flex-direction:column;justify-content:center;align-items:center;padding:16px;";
    modal.onclick = closeImgModal;
    modal.innerHTML =
      '<button onclick="closeImgModal()" style="position:absolute;top:16px;right:16px;background:#fff;color:#111;border:none;border-radius:999px;width:40px;height:40px;font-size:20px;font-weight:700;cursor:pointer;z-index:2;">✕</button>' +
      '<div style="overflow:auto;max-width:100%;max-height:76vh;display:flex;justify-content:center;align-items:center;" onclick="event.stopPropagation()">' +
        '<img id="modalImg" src="" style="max-width:100%;max-height:76vh;border-radius:8px;transition:transform 0.2s;" />' +
      '</div>' +
      '<div id="modalCaption" style="color:#f3f4f6;font-size:14px;margin-top:12px;text-align:center;max-width:90%;"></div>' +
      '<div style="display:flex;gap:10px;margin-top:12px;" onclick="event.stopPropagation()">' +
        '<button onclick="toggleZoomModal()" style="background:#2563eb;color:#fff;border:none;padding:8px 16px;border-radius:6px;font-weight:600;font-size:13px;">Zoom In / Out</button>' +
        '<a id="modalDownloadBtn" download="diagram.jpg" style="background:#16a34a;color:#fff;text-decoration:none;padding:8px 16px;border-radius:6px;font-weight:600;font-size:13px;">Save to Phone</a>' +
      '</div>';
    document.body.appendChild(modal);
  }

  const modalImg = document.getElementById("modalImg");
  const modalCaption = document.getElementById("modalCaption");
  const dlBtn = document.getElementById("modalDownloadBtn");
  const firstLine = String(item.Question || "").split("\n")[0];

  modalImg.style.transform = "scale(1)";
  modalImg.dataset.zoomed = "false";
  modalImg.src = "";
  modalCaption.innerText = "Loading image for #" + (idx + 1) + "...";
  modal.style.display = "flex";

  try {
    const resolved = await fetchDriveImage(item.Image);
    if (resolved) {
      modalImg.src = resolved;
      modalCaption.innerText = "#" + (idx + 1) + ": " + firstLine;
      if (dlBtn) {
        dlBtn.href = resolved;
        dlBtn.download = "Question_" + (idx + 1) + "_Diagram.jpg";
      }
    } else {
      modalCaption.innerText = "Image not found for #" + (idx + 1);
    }
  } catch (err) {
    modalCaption.innerText = "Failed to load image: " + err.message;
  }
}

function toggleZoomModal() {
  const modalImg = document.getElementById("modalImg");
  if (!modalImg) return;
  const isZoomed = modalImg.dataset.zoomed === "true";
  modalImg.style.transform = isZoomed ? "scale(1)" : "scale(1.8)";
  modalImg.dataset.zoomed = isZoomed ? "false" : "true";
}

function closeImgModal() {
  const modal = document.getElementById("imgModal");
  if (modal) modal.style.display = "none";
}

function compressImage(file, callback) {
  const reader = new FileReader();
  reader.onload = function(ev) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement("canvas");
      const maxW = 800;
      const scale = Math.min(1, maxW / img.width);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      callback(canvas.toDataURL("image/jpeg", 0.75));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function handleImageFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  compressImage(file, (compressed) => {
    document.getElementById("imgInput").value = compressed;
    updatePreview(compressed);
  });
}

function triggerCardPhoto(idx) {
  activeCardIdx = idx;
  document.getElementById("cardFilePicker").value = "";
  document.getElementById("cardFilePicker").click();
}

function handleCardPhotoUpload(e) {
  const file = e.target.files[0];
  if (!file || activeCardIdx === null) return;
  const idx = activeCardIdx;
  compressImage(file, async (compressed) => {
    await savePhotoOnly(idx, compressed);
  });
}

async function attachPhotoToQuestion() {
  const qNum = Number(document.getElementById("targetQNum").value);
  const img = document.getElementById("imgInput").value.trim();
  if (!img) return alert("Upload or paste an image first.");
  if (!qNum || qNum < 1 || qNum > allQuestions.length) {
    return alert("Enter a valid question number between 1 and " + allQuestions.length + ".");
  }
  const btn = document.getElementById("attachBtn");
  btn.disabled = true;
  btn.innerText = "Saving to Drive...";
  await savePhotoOnly(qNum - 1, img);
  btn.disabled = false;
  btn.innerText = "Add Photo to Q#";
  clearImage();
  document.getElementById("targetQNum").value = "";
}

async function savePhotoOnly(idx, imgData) {
  const item = allQuestions[idx];
  if (!item) return;
  try {
    const res = await fetch(SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify({ action: "photo", row: item.row, image: imgData })
    });
    const result = await res.json();
    if (result.status !== "photo_saved") throw new Error("Upload failed");
    await loadQA();
    alert("Photo saved to Google Drive and attached to Question #" + (idx + 1) + "!");
  } catch (err) {
    alert("Failed to save photo to Drive: " + err.message);
  }
}

async function updatePreview(src) {
  const box = document.getElementById("previewBox");
  const img = document.getElementById("previewImg");
  const str = String(src || "").trim();
  if (!str) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";
  img.src = await fetchDriveImage(str);
}

function clearImage() {
  document.getElementById("imgInput").value = "";
  document.getElementById("filePicker").value = "";
  updatePreview("");
}

function normalizeText(str) {
  return String(str || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function findDuplicateIndex(qText, ignoreIdx) {
  const target = normalizeText(qText);
  if (!target) return -1;
  return allQuestions.findIndex((item, idx) => idx !== ignoreIdx && normalizeText(item.Question) === target);
}

function checkDuplicate() {
  const qInput = document.getElementById("qInput");
  const dupHint = document.getElementById("dupHint");
  const saveBtn = document.getElementById("saveBtn");
  const editVal = document.getElementById("editIdx").value;
  const dupIdx = findDuplicateIndex(qInput.value, editVal !== "" ? Number(editVal) : -1);

  if (dupIdx !== -1) {
    qInput.classList.add("duplicate-border");
    dupHint.style.display = "block";
    dupHint.innerHTML = "Already added! Matches Question #" + (dupIdx + 1) + ".";
    saveBtn.disabled = true;
  } else {
    qInput.classList.remove("duplicate-border");
    dupHint.style.display = "none";
    saveBtn.disabled = false;
  }
}

async function loadQA() {
  const listEl = document.getElementById("qaList");
  listEl.innerHTML = '<div class="status">Loading questions...</div>';
  try {
    const res = await fetch(SCRIPT_URL);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error("Invalid response format");
    allQuestions = data;
    document.getElementById("totalBadge").innerText = allQuestions.length + " Questions";

    const isListVisible = document.getElementById("savedQuestionsBox").style.display !== "none";
    document.getElementById("toggleListBtn").innerText = isListVisible
      ? "Hide Saved Questions"
      : "Show Saved Questions (" + allQuestions.length + ")";

    filterQA();
    checkDuplicate();
    if (document.getElementById("photosView").style.display === "block") {
      renderPhotos();
    }
  } catch (err) {
    listEl.innerHTML = '<div class="status" style="color:#b91c1c;">Failed to load data (' + escapeHTML(err.message) + ').<br/>Verify SCRIPT_URL ends in <b>/exec</b> and access is set to <b>Anyone</b>.</div>';
  }
}

function renderQA(items) {
  const container = document.getElementById("qaList");
  if (!items.length) {
    container.innerHTML = '<div class="status">No questions found.</div>';
    return;
  }
  container.innerHTML = items.map(({ item, originalIdx }) => {
    const imgTag = item.Image
      ? '<img class="q-img" src="" data-raw-img="' + escapeHTML(item.Image) + '" alt="Diagram" onclick="openModalByIdx(event, ' + originalIdx + ')" />'
      : "";
    const viewImgBtn = item.Image
      ? '<button class="btn-sm btn-view-img" onclick="openModalByIdx(event, ' + originalIdx + ')">View Image</button>'
      : "";

    return '<div class="qa-card" id="card-' + originalIdx + '">' +
      '<div class="question-box" onclick="toggleBox(' + originalIdx + ')">' +
        '<span class="q-num">#' + (originalIdx + 1) + '</span>' +
        '<div class="q-content">' +
          '<div class="q-text">' + escapeHTML(item.Question) + '</div>' +
          imgTag +
        '</div>' +
        '<span class="icon">▼</span>' +
      '</div>' +
      '<div class="answer-box">' +
        '<div class="a-text">Answer: ' + escapeHTML(item.Answer) + '</div>' +
        '<div class="card-actions">' +
          viewImgBtn +
          '<button class="btn-sm btn-photo-card" onclick="triggerCardPhoto(' + originalIdx + ')">' + (item.Image ? "Change Photo" : "Add Photo") + '</button>' +
          '<button class="btn-sm btn-edit" onclick="startEdit(' + originalIdx + ')">Edit</button>' +
          '<button class="btn-sm btn-delete" onclick="deleteQA(' + originalIdx + ')">Delete</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }).join("");
  hydrateAllImages();
}

function renderPhotos() {
  const container = document.getElementById("photoGridContainer");
  const term = document.getElementById("photoSearchInput").value.toLowerCase();

  const photoItems = allQuestions
    .map((item, originalIdx) => ({ item, originalIdx }))
    .filter(({ item, originalIdx }) =>
      item.Image && (
        String(item.Question || "").toLowerCase().includes(term) ||
        ("#" + (originalIdx + 1)).includes(term)
      )
    );

  if (!photoItems.length) {
    container.innerHTML = '<div class="status">No photos uploaded yet. Add a photo to any question in Study & Add!</div>';
    return;
  }

  container.innerHTML = '<div class="photo-grid">' + photoItems.map(({ item, originalIdx }) => {
    const firstLine = String(item.Question || "").split("\n")[0];
    return '<div class="photo-card">' +
      '<img src="" data-raw-img="' + escapeHTML(item.Image) + '" alt="Q#' + (originalIdx + 1) + '" onclick="openModalByIdx(event, ' + originalIdx + ')" />' +
      '<div class="photo-meta">' +
        '<div class="photo-title">#' + (originalIdx + 1) + ' • ' + escapeHTML(firstLine) + '</div>' +
        '<div class="photo-actions">' +
          '<button class="btn-view-full" onclick="openModalByIdx(event, ' + originalIdx + ')">Full View</button>' +
          '<button class="btn-view-full" onclick="jumpToQuestion(' + originalIdx + ')">Go to Q#' + (originalIdx + 1) + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }).join("") + '</div>';
  hydrateAllImages();
}

function jumpToQuestion(idx) {
  switchMode("study");
  toggleSavedList(true);
  setTimeout(() => {
    const card = document.getElementById("card-" + idx);
    if (card) {
      card.classList.add("open");
      card.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, 100);
}

function toggleBox(idx) {
  const card = document.getElementById("card-" + idx);
  if (card) card.classList.toggle("open");
}

async function saveQA() {
  const q = document.getElementById("qInput").value.trim();
  const a = document.getElementById("aInput").value.trim();
  const img = document.getElementById("imgInput").value.trim();
  const editIdx = document.getElementById("editIdx").value;
  const btn = document.getElementById("saveBtn");

  if (!q || !a) return alert("Please enter both a question and an answer.");
  if (findDuplicateIndex(q, editIdx !== "" ? Number(editIdx) : -1) !== -1) return alert("Already added.");

  btn.disabled = true;
  btn.innerText = editIdx !== "" ? "Updating..." : "Saving to Drive & Sheet...";

  const payload = editIdx !== ""
    ? { action: "edit", row: allQuestions[Number(editIdx)].row, question: q, answer: a, image: img }
    : { action: "add", question: q, answer: a, image: img };

  try {
    await fetch(SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    resetForm();
    await loadQA();
  } catch (err) {
    alert("Save failed: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerText = "+ Save New Question";
  }
}

function startEdit(idx) {
  const item = allQuestions[idx];
  if (!item) return;
  document.getElementById("editIdx").value = idx;
  document.getElementById("qInput").value = item.Question;
  document.getElementById("aInput").value = item.Answer;
  document.getElementById("imgInput").value = item.Image || "";
  updatePreview(item.Image || "");
  document.getElementById("saveBtn").innerText = "Update Question";
  document.getElementById("cancelBtn").style.display = "inline-block";
  checkDuplicate();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetForm() {
  document.getElementById("editIdx").value = "";
  document.getElementById("qInput").value = "";
  document.getElementById("aInput").value = "";
  clearImage();
  document.getElementById("saveBtn").innerText = "+ Save New Question";
  document.getElementById("cancelBtn").style.display = "none";
  checkDuplicate();
}

async function deleteQA(idx) {
  if (!confirm("Delete Question #" + (idx + 1) + " permanently?")) return;
  try {
    await fetch(SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify({ action: "delete", row: allQuestions[idx].row })
    });
    await loadQA();
  } catch (err) {
    alert("Error deleting from Google Sheet.");
  }
}

function filterQA() {
  const term = document.getElementById("searchInput").value.toLowerCase();
  const filtered = allQuestions
    .map((item, originalIdx) => ({ item, originalIdx }))
    .filter(({ item, originalIdx }) =>
      String(item.Question || "").toLowerCase().includes(term) ||
      String(item.Answer || "").toLowerCase().includes(term) ||
      ("#" + (originalIdx + 1)).includes(term)
    );
  renderQA(filtered);
}

function startMockTest() {
  score = 0;
  answeredCount = 0;
  const container = document.getElementById("testList");
  document.getElementById("scoreBanner").innerText = "Score: 0 / " + allQuestions.length;

  if (!allQuestions.length) {
    container.innerHTML = '<div class="status">Add questions first to start a Mock Test.</div>';
    return;
  }

  container.innerHTML = allQuestions.map((item, qIdx) => {
    const lines = String(item.Question || "").split("\n").map(l => l.trim()).filter(Boolean);
    const optionLines = lines.filter(l => /^[•\-*]?\s*[A-Da-d][).]/.test(l));
    const stemLines = lines.filter(l => !/^[•\-*]?\s*[A-Da-d][).]/.test(l));
    const imgTag = item.Image
      ? '<img class="q-img" src="" data-raw-img="' + escapeHTML(item.Image) + '" alt="Diagram" onclick="openModalByIdx(event, ' + qIdx + ')" />'
      : "";

    const buttonsHtml = optionLines.length
      ? optionLines.map(opt => {
          const cleanOpt = opt.replace(/^[•\-*]\s*/, "");
          return '<button class="option-btn" data-opt="' + escapeHTML(cleanOpt) + '" onclick="checkMockAnswer(this, ' + qIdx + ')">' + escapeHTML(cleanOpt) + '</button>';
        }).join("")
      : '<button class="option-btn" onclick="this.innerText=\'Answer: \' + escapeHTML(allQuestions[' + qIdx + '].Answer)">Tap to Reveal Answer</button>';

    return '<div class="test-card" id="test-card-' + qIdx + '">' +
      '<div style="font-weight: 600; margin-bottom: 8px; white-space: pre-wrap;">#' + (qIdx + 1) + '. ' + escapeHTML(stemLines.join("\n")) + '</div>' +
      imgTag +
      buttonsHtml +
    '</div>';
  }).join("");
  hydrateAllImages();
}

function checkMockAnswer(btn, qIdx) {
  const card = document.getElementById("test-card-" + qIdx);
  if (card.dataset.answered) return;
  card.dataset.answered = "true";
  answeredCount++;

  const chosen = btn.dataset.opt.trim().toLowerCase();
  const correctAns = String(allQuestions[qIdx].Answer || "").replace(/^[•\-*]\s*/, "").trim().toLowerCase();
  const isCorrect = chosen === correctAns || correctAns.startsWith(chosen.slice(0, 2)) || chosen.startsWith(correctAns.slice(0, 2));

  if (isCorrect) {
    btn.classList.add("correct");
    score++;
  } else {
    btn.classList.add("wrong");
    card.querySelectorAll(".option-btn").forEach(b => {
      const optVal = (b.dataset.opt || "").trim().toLowerCase();
      if (optVal === correctAns || correctAns.startsWith(optVal.slice(0, 2)) || optVal.startsWith(correctAns.slice(0, 2))) {
        b.classList.add("correct");
      }
    });
  }
  document.getElementById("scoreBanner").innerText = "Score: " + score + " / " + allQuestions.length + " (Answered: " + answeredCount + ")";
}

function escapeHTML(str) {
  return String(str || "").replace(/[&<>'"]/g, tag => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
  }[tag]));
}

loadQA();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js");
}
