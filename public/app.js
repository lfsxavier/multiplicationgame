const TILE_COUNT = 16;
const LEGACY_DB_NAME = "picture-times-db";
const LEGACY_DB_VERSION = 1;
const LEGACY_STORE = "photos";
const SETTINGS_KEY = "picture-times-settings";

const state = {
  photos: [],
  roundPhoto: null,
  answer: "",
  currentProblem: null,
  recentProblems: [],
  completed: false,
  correct: 0,
  target: 8,
  streak: 0,
  revealMode: "blur"
};

const els = {
  lockScreen: document.querySelector("#lockScreen"),
  lockForm: document.querySelector("#lockForm"),
  familyCode: document.querySelector("#familyCode"),
  lockNotice: document.querySelector("#lockNotice"),
  screenTitle: document.querySelector("#screenTitle"),
  photoInput: document.querySelector("#photoInput"),
  photoGrid: document.querySelector("#photoGrid"),
  photoCount: document.querySelector("#photoCount"),
  unusedCount: document.querySelector("#unusedCount"),
  resetUsedBtn: document.querySelector("#resetUsedBtn"),
  clearPhotosBtn: document.querySelector("#clearPhotosBtn"),
  setupNotice: document.querySelector("#setupNotice"),
  startBtn: document.querySelector("#startBtn"),
  setupScreen: document.querySelector("#setupScreen"),
  gameScreen: document.querySelector("#gameScreen"),
  minFactor: document.querySelector("#minFactor"),
  maxFactor: document.querySelector("#maxFactor"),
  targetCorrect: document.querySelector("#targetCorrect"),
  roundImage: document.querySelector("#roundImage"),
  tileOverlay: document.querySelector("#tileOverlay"),
  completeBadge: document.querySelector("#completeBadge"),
  progressBar: document.querySelector("#progressBar"),
  correctCount: document.querySelector("#correctCount"),
  targetCount: document.querySelector("#targetCount"),
  streakCount: document.querySelector("#streakCount"),
  problemText: document.querySelector("#problemText"),
  answerDisplay: document.querySelector("#answerDisplay"),
  feedbackText: document.querySelector("#feedbackText"),
  saveSettingsBtn: document.querySelector("#saveSettingsBtn"),
  keypad: document.querySelector(".keypad"),
  skipBtn: document.querySelector("#skipBtn"),
  homeBtn: document.querySelector("#homeBtn")
};

async function api(path, options = {}) {
  const response = await fetch(path, options);
  if (response.status === 401) {
    showLock("Enter the family code to keep playing.");
    throw new Error("Please unlock the app.");
  }
  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed: ${response.status}`);
  }
  const contentType = response.headers.get("content-type") || "";
  return contentType.includes("application/json") ? response.json() : response.text();
}

async function unlock(code) {
  await api("/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code })
  });
  hideLock();
  await refreshPhotos();
  await migrateLegacyPhotos();
  await showDefaultScreen();
}

async function checkSession() {
  try {
    await api("/api/session");
    hideLock();
    return true;
  } catch (error) {
    showLock("");
    return false;
  }
}

function showLock(message) {
  els.lockScreen.classList.remove("hidden");
  els.lockNotice.textContent = message;
  els.lockNotice.className = message ? "setup-notice try" : "setup-notice";
  window.setTimeout(() => els.familyCode.focus(), 0);
}

function hideLock() {
  els.lockScreen.classList.add("hidden");
  els.familyCode.value = "";
  els.lockNotice.textContent = "";
}

async function showDefaultScreen() {
  if (state.photos.length === 0) {
    setScreen("setup");
    return;
  }

  const unused = state.photos.filter((photo) => !photo.used);
  if (unused.length === 0) {
    await resetUsedPhotos(false);
  }

  await startRound();
}

async function getAllPhotos() {
  return api("/api/photos");
}

async function setPhotoUsed(photo, used) {
  return api(`/api/photos/${encodeURIComponent(photo.id)}/used`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ used })
  });
}

async function resetUsedPhotos(showMessage = true) {
  await api("/api/photos/reset-used", { method: "POST" });
  await refreshPhotos();
  if (showMessage) setSetupNotice("Photos are ready again.", "good");
}

async function clearPhotos() {
  await api("/api/photos", { method: "DELETE" });
  await refreshPhotos();
}

async function compressImage(file) {
  try {
    const bitmap = await loadBitmap(file);
    const maxSide = 1800;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false });
    context.drawImage(bitmap, 0, 0, width, height);
    return await new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", 0.88);
    });
  } catch (error) {
    console.warn("Uploading original photo because compression failed", error);
    return file;
  }
}

async function loadBitmap(file) {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file);
    } catch (error) {
      console.warn("Falling back to image element decoding", error);
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image."));
    };
    img.src = url;
  });
}

async function refreshPhotos() {
  state.photos = await getAllPhotos();
  renderPhotoGrid();
  updateCounts();
}

function updateCounts() {
  const unused = state.photos.filter((photo) => !photo.used).length;
  els.photoCount.textContent = String(state.photos.length);
  els.unusedCount.textContent = String(unused);
}

function renderPhotoGrid() {
  els.photoGrid.innerHTML = "";
  els.photoGrid.classList.toggle("empty", state.photos.length === 0);

  if (state.photos.length === 0) {
    els.photoGrid.innerHTML = `
      <div class="empty-state">
        <div class="empty-frame"></div>
        <p>Add a few favorite pictures to begin.</p>
      </div>
    `;
    return;
  }

  const fragment = document.createDocumentFragment();
  state.photos.forEach((photo) => {
    const tile = document.createElement("div");
    tile.className = `thumb${photo.used ? " used" : ""}`;
    const img = document.createElement("img");
    img.src = `${photo.url}?v=${photo.createdAt}`;
    img.alt = photo.name;
    tile.append(img);
    fragment.append(tile);
  });
  els.photoGrid.append(fragment);
}

function clampNumber(value, min, max, fallback) {
  const number = Number.parseInt(value, 10);
  if (Number.isNaN(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function getSettings() {
  let min = clampNumber(els.minFactor.value, 1, 12, 1);
  let max = clampNumber(els.maxFactor.value, 1, 12, 9);
  if (min > max) [min, max] = [max, min];
  els.minFactor.value = String(min);
  els.maxFactor.value = String(max);

  const target = clampNumber(els.targetCorrect.value, 3, 20, 8);
  els.targetCorrect.value = String(target);

  const selectedMode = document.querySelector("input[name='revealMode']:checked");
  const settings = { min, max, target, revealMode: selectedMode ? selectedMode.value : "blur" };
  saveSettings(settings);
  return settings;
}

function loadSettings() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  } catch (error) {
    saved = {};
  }

  els.minFactor.value = String(clampNumber(saved.min, 1, 12, 1));
  els.maxFactor.value = String(clampNumber(saved.max, 1, 12, 9));
  els.targetCorrect.value = String(clampNumber(saved.target, 3, 20, 8));

  const revealMode = saved.revealMode === "tiles" ? "tiles" : "blur";
  const modeInput = document.querySelector(`input[name='revealMode'][value='${revealMode}']`);
  if (modeInput) modeInput.checked = true;
}

function saveSettings(settings = getSettingsSnapshot()) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function getSettingsSnapshot() {
  const selectedMode = document.querySelector("input[name='revealMode']:checked");
  return {
    min: clampNumber(els.minFactor.value, 1, 12, 1),
    max: clampNumber(els.maxFactor.value, 1, 12, 9),
    target: clampNumber(els.targetCorrect.value, 3, 20, 8),
    revealMode: selectedMode ? selectedMode.value : "blur"
  };
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function problemKey(a, b) {
  return `${a}x${b}`;
}

function orderedPairCount(min, max) {
  const length = max - min + 1;
  return length * length;
}

function chooseProblem(min, max) {
  const allProblems = [];
  for (let a = min; a <= max; a += 1) {
    for (let b = min; b <= max; b += 1) {
      allProblems.push({ a, b, key: problemKey(a, b) });
    }
  }

  const recentLimit = Math.min(12, Math.max(0, orderedPairCount(min, max) - 1));
  const recentKeys = recentLimit > 0 ? new Set(state.recentProblems.slice(-recentLimit)) : new Set();
  let candidates = allProblems.filter((problem) => !recentKeys.has(problem.key));
  if (candidates.length === 0) candidates = allProblems;

  const selected = candidates[Math.floor(Math.random() * candidates.length)];
  state.recentProblems.push(selected.key);
  state.recentProblems = recentLimit > 0 ? state.recentProblems.slice(-recentLimit) : [];
  return selected;
}

function choosePhoto(excludeId = null) {
  let unused = state.photos.filter((photo) => !photo.used && photo.id !== excludeId);
  if (unused.length === 0) unused = state.photos.filter((photo) => !photo.used);
  if (unused.length === 0) return null;
  return unused[Math.floor(Math.random() * unused.length)];
}

function buildTiles() {
  els.tileOverlay.innerHTML = "";
  const fragment = document.createDocumentFragment();
  for (let index = 0; index < TILE_COUNT; index += 1) {
    const tile = document.createElement("div");
    tile.className = "tile";
    tile.dataset.index = String(index);
    fragment.append(tile);
  }
  els.tileOverlay.append(fragment);
}

async function startRound() {
  const settings = getSettings();
  await refreshPhotos();
  let photo = choosePhoto(state.roundPhoto ? state.roundPhoto.id : null);
  if (!photo && state.photos.length > 0) {
    await resetUsedPhotos(false);
    photo = choosePhoto(state.roundPhoto ? state.roundPhoto.id : null);
  }

  if (!photo) {
    if (state.photos.length) {
      setSetupNotice("All photos have had a turn. Use all photos again to recycle them.", "try");
    } else {
      setSetupNotice("Add photos first.", "try");
    }
    return;
  }

  state.roundPhoto = photo;
  state.completed = false;
  state.correct = 0;
  state.streak = 0;
  state.answer = "";
  state.target = settings.target;
  state.revealMode = settings.revealMode;
  await loadRoundImage(`${state.roundPhoto.url}?v=${state.roundPhoto.createdAt}`, state.roundPhoto.name);
  els.targetCount.textContent = String(state.target);
  els.completeBadge.classList.remove("visible");
  els.roundImage.closest(".photo-frame").classList.remove("complete");
  buildTiles();
  setScreen("game");
  updateReveal();
  nextProblem();
}

async function loadRoundImage(url, alt) {
  els.roundImage.alt = alt;
  els.roundImage.src = url;
  if (typeof els.roundImage.decode === "function") {
    try {
      await els.roundImage.decode();
    } catch (error) {
      console.warn("Round image did not decode before play started", error);
    }
  }
}

function setScreen(screen) {
  const isGame = screen === "game";
  els.setupScreen.classList.toggle("active", !isGame);
  els.gameScreen.classList.toggle("active", isGame);
  els.screenTitle.textContent = isGame ? "Reveal" : "Practice";
}

function nextProblem() {
  const { min, max } = getSettings();
  const { a, b } = chooseProblem(min, max);
  state.currentProblem = { a, b, answer: a * b };
  state.answer = "";
  els.problemText.textContent = `${a} x ${b}`;
  els.answerDisplay.textContent = " ";
  els.feedbackText.textContent = "Your turn";
  els.feedbackText.className = "feedback";
}

function updateReveal() {
  const progress = Math.min(1, state.correct / state.target);
  els.correctCount.textContent = String(state.correct);
  els.streakCount.textContent = String(state.streak);
  els.progressBar.style.width = `${progress * 100}%`;

  if (progress >= 1) {
    revealCompleteImage();
  } else if (state.revealMode === "blur") {
    els.tileOverlay.style.display = "none";
    const blur = Math.round((1 - progress) * 28);
    const saturation = 0.7 + progress * 0.45;
    const scale = 1.03 - progress * 0.03;
    els.roundImage.style.filter = `blur(${blur}px) saturate(${saturation})`;
    els.roundImage.style.transform = `scale(${scale})`;
  } else {
    els.tileOverlay.style.display = "grid";
    els.roundImage.style.filter = "none";
    els.roundImage.style.transform = "scale(1)";
    const revealCount = Math.floor(progress * TILE_COUNT);
    [...els.tileOverlay.children].forEach((tile, index) => {
      tile.classList.toggle("revealed", index < revealCount);
    });
  }

  els.completeBadge.classList.toggle("visible", progress >= 1);
}

function revealCompleteImage() {
  els.roundImage.closest(".photo-frame").classList.add("complete");
  els.tileOverlay.style.display = "none";
  els.roundImage.style.filter = "none";
  els.roundImage.style.transform = "scale(1)";
}

async function completeRound() {
  if (!state.roundPhoto || state.completed) return;
  state.completed = true;
  await setPhotoUsed(state.roundPhoto, true);
  await refreshPhotos();
}

async function checkAnswer() {
  if (!state.currentProblem || !state.answer || state.completed) return;
  const guess = Number.parseInt(state.answer, 10);
  if (guess === state.currentProblem.answer) {
    state.correct += 1;
    state.streak += 1;
    els.feedbackText.textContent = state.correct >= state.target ? "Photo unlocked" : "Nice";
    els.feedbackText.className = "feedback good";
    updateReveal();

    if (state.correct >= state.target) {
      await completeRound();
      return;
    }

    window.setTimeout(nextProblem, 450);
  } else {
    state.streak = 0;
    els.streakCount.textContent = "0";
    els.feedbackText.textContent = `Try ${state.currentProblem.a} x ${state.currentProblem.b} again`;
    els.feedbackText.className = "feedback try";
    state.answer = "";
    els.answerDisplay.textContent = " ";
  }
}

function handleKey(key) {
  if (/^\d$/.test(key)) {
    if (state.answer.length < 3) {
      state.answer += key;
      els.answerDisplay.textContent = state.answer;
    }
    return;
  }

  if (key === "clear" || key === "Backspace") {
    state.answer = state.answer.slice(0, -1);
    els.answerDisplay.textContent = state.answer || " ";
    return;
  }

  if (key === "submit" || key === "Enter") {
    checkAnswer();
  }
}

function setSetupNotice(text, tone = "") {
  els.setupNotice.textContent = text;
  els.setupNotice.className = `setup-notice ${tone}`.trim();
}

async function importPhotos(files) {
  const images = [...files].filter((file) => file.type.startsWith("image/"));
  if (images.length === 0) return;

  setSetupNotice(`Adding ${images.length} photo${images.length === 1 ? "" : "s"}...`);
  const formData = new FormData();
  for (const file of images) {
    const blob = await compressImage(file);
    const filename = blob === file ? file.name : `${file.name.replace(/\.[^.]+$/, "")}.jpg`;
    formData.append("photos", blob, filename);
  }

  await api("/api/photos", { method: "POST", body: formData });
  await refreshPhotos();
  setSetupNotice(`${images.length} photo${images.length === 1 ? "" : "s"} added.`, "good");
}

function openLegacyDb() {
  return new Promise((resolve) => {
    if (!("indexedDB" in window)) {
      resolve(null);
      return;
    }

    const request = indexedDB.open(LEGACY_DB_NAME, LEGACY_DB_VERSION);
    request.onerror = () => resolve(null);
    request.onsuccess = () => resolve(request.result);
  });
}

async function migrateLegacyPhotos() {
  if (state.photos.length > 0 || localStorage.getItem("picture-times-migrated") === "yes") return;

  const db = await openLegacyDb();
  if (!db || !db.objectStoreNames.contains(LEGACY_STORE)) return;

  const photos = await new Promise((resolve) => {
    const request = db.transaction(LEGACY_STORE).objectStore(LEGACY_STORE).getAll();
    request.onerror = () => resolve([]);
    request.onsuccess = () => resolve(request.result || []);
  });

  const legacyPhotos = photos.filter((photo) => photo.blob instanceof Blob);
  if (legacyPhotos.length === 0) return;

  setSetupNotice(`Moving ${legacyPhotos.length} saved photo${legacyPhotos.length === 1 ? "" : "s"} to this Mac...`);
  const formData = new FormData();
  legacyPhotos.forEach((photo, index) => {
    formData.append("photos", photo.blob, photo.name || `saved-photo-${index + 1}.jpg`);
  });
  await api("/api/photos", { method: "POST", body: formData });
  localStorage.setItem("picture-times-migrated", "yes");
  await refreshPhotos();
  setSetupNotice("Saved laptop photos are now shared.", "good");
}

function bindEvents() {
  els.lockForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    els.lockNotice.textContent = "Checking...";
    els.lockNotice.className = "setup-notice";
    try {
      await unlock(els.familyCode.value);
    } catch (error) {
      console.error(error);
      showLock("That code did not work.");
    }
  });

  els.photoInput.addEventListener("change", async (event) => {
    try {
      await importPhotos(event.target.files);
    } catch (error) {
      console.error(error);
      setSetupNotice("That photo import did not finish. Try fewer photos at once.", "try");
    } finally {
      els.photoInput.value = "";
    }
  });

  els.startBtn.addEventListener("click", startRound);
  [els.minFactor, els.maxFactor, els.targetCorrect].forEach((input) => {
    input.addEventListener("change", () => saveSettings());
  });
  document.querySelectorAll("input[name='revealMode']").forEach((input) => {
    input.addEventListener("change", () => saveSettings());
  });
  els.saveSettingsBtn.addEventListener("click", () => {
    const settings = getSettings();
    state.target = settings.target;
    els.targetCount.textContent = String(settings.target);
    els.feedbackText.textContent = "Saved";
    els.feedbackText.className = "feedback good";
  });
  els.resetUsedBtn.addEventListener("click", () => resetUsedPhotos(true));
  els.clearPhotosBtn.addEventListener("click", async () => {
    if (!window.confirm("Clear all imported photos?")) return;
    await clearPhotos();
    setSetupNotice("Photos cleared.", "good");
  });

  els.keypad.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-key]");
    if (button) handleKey(button.dataset.key);
  });

  window.addEventListener("keydown", (event) => {
    if (els.gameScreen.classList.contains("active")) handleKey(event.key);
  });

  els.homeBtn.addEventListener("click", async () => {
    setScreen("setup");
    await refreshPhotos();
  });
  els.skipBtn.addEventListener("click", startRound);
}

async function boot() {
  loadSettings();
  bindEvents();
  if (await checkSession()) {
    await refreshPhotos();
    await migrateLegacyPhotos();
    await showDefaultScreen();
  }
}

boot().catch((error) => {
  console.error(error);
  els.photoGrid.innerHTML = "<p>Something went wrong loading the shared photo library.</p>";
});
