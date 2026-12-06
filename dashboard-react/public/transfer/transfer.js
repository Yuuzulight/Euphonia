const stores = ["recordings", "audio", "insights", "details"];
const themeKey = "euphonia:theme";
const backupFormat = "euphonia-browser-backup";
const exportButton = document.querySelector("#export");
const importButton = document.querySelector("#import");
const fileInput = document.querySelector("#backup");
const themeInput = document.querySelector("#theme");
const status = document.querySelector("#status");

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("euphonia-browser", 2);
    request.onupgradeneeded = () => {
      for (const store of stores) {
        if (!request.result.objectStoreNames.contains(store)) {
          request.result.createObjectStore(store, { keyPath: "id" });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function done(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error ?? new Error("The storage transaction was canceled."));
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readAudio(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function exportBackup() {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(stores, "readonly");
    const [recordings, audio, insights, details] = await Promise.all(
      stores.map((store) => requestResult(transaction.objectStore(store).getAll()))
    );
    const byId = (rows) => new Map(rows.map((row) => [row.id, row]));
    const audioById = byId(audio);
    const insightById = byId(insights);
    const detailById = byId(details);
    const entries = [];
    for (const recording of recordings) {
      const audioRow = audioById.get(recording.id);
      entries.push({
        recording,
        audio: audioRow ? { mimeType: audioRow.mimeType, base64: await readAudio(audioRow.blob) } : null,
        insight: insightById.get(recording.id) ?? null,
        detail: detailById.get(recording.id) ?? null,
      });
    }
    const backup = { format: backupFormat, version: 1, entries, theme: localStorage.getItem(themeKey) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "euphonia-full-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return "Backup downloaded. It contains " + entries.length + " recordings.";
  } finally {
    db.close();
  }
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateRecording(recording) {
  return isObject(recording) && Number.isSafeInteger(recording.id) && recording.id > 0 &&
    ["label", "note", "date", "source_file"].every((key) => typeof recording[key] === "string") &&
    ["pitch", "formants", "voice_quality", "intensity"].every((key) => isObject(recording[key]));
}

function validateDetail(detail) {
  return isObject(detail) && isObject(detail.frames) && Array.isArray(detail.frames.t) &&
    Array.isArray(detail.frames.hz) && detail.frames.t.length === detail.frames.hz.length &&
    Array.isArray(detail.phrases) && isObject(detail.summary);
}

function validateInsight(insight) {
  return isObject(insight) && ["summary", "focus_area", "tip", "generated_at"].every(
    (key) => typeof insight[key] === "string"
  ) && Array.isArray(insight.strengths) && insight.strengths.every((item) => typeof item === "string");
}

async function prepareEntry(entry) {
  if (!isObject(entry) || !validateRecording(entry.recording) ||
      (entry.detail !== null && !validateDetail(entry.detail)) ||
      (entry.insight !== null && !validateInsight(entry.insight))) {
    throw new Error("This backup contains an invalid recording.");
  }
  const { id, audio: _audio, detail: _detail, backupFingerprint, ...recording } = entry.recording;
  const { id: _insightId, ...insight } = entry.insight ?? {};
  const { id: _detailId, ...detail } = entry.detail ?? {};
  let audio = null;
  if (entry.audio !== null) {
    if (!isObject(entry.audio) || typeof entry.audio.base64 !== "string" ||
        typeof entry.audio.mimeType !== "string" ||
        !/^(audio\/|video\/|application\/octet-stream$)/i.test(entry.audio.mimeType)) {
      throw new Error("This backup contains invalid audio.");
    }
    const bytes = Uint8Array.from(atob(entry.audio.base64), (character) => character.charCodeAt(0));
    audio = { blob: new Blob([bytes], { type: entry.audio.mimeType }), mimeType: entry.audio.mimeType };
  }
  const fingerprintBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(
    JSON.stringify([recording, entry.audio, insight, detail])
  ));
  const fingerprint = Array.from(new Uint8Array(fingerprintBytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { id, recording, audio, insight: entry.insight ? insight : null, detail: entry.detail ? detail : null, fingerprint };
}

async function importBackup() {
  const file = fileInput.files[0];
  if (!file) throw new Error("Choose a backup file first.");
  const backup = JSON.parse(await file.text());
  if (backup?.format !== backupFormat || backup.version !== 1 || !Array.isArray(backup.entries)) {
    throw new Error("Choose a full Euphonia backup exported from the transfer page.");
  }
  const entries = [];
  for (const entry of backup.entries) entries.push(await prepareEntry(entry));

  const db = await openDatabase();
  let imported = 0;
  try {
    const transaction = db.transaction(stores, "readwrite");
    const completion = done(transaction);
    const recordings = transaction.objectStore("recordings");
    const existing = recordings.getAll();
    existing.onsuccess = () => {
      const ids = new Set(existing.result.map((row) => row.id));
      const fingerprints = new Set(existing.result.map((row) => row.backupFingerprint));
      let latestId = 0;
      for (const id of ids) latestId = Math.max(latestId, id);
      for (const entry of entries) latestId = Math.max(latestId, entry.id);
      let nextId = latestId + 1;
      for (const entry of entries) {
        if (fingerprints.has(entry.fingerprint)) continue;
        const id = ids.has(entry.id) ? nextId++ : entry.id;
        if (!Number.isSafeInteger(id)) {
          transaction.abort();
          return;
        }
        ids.add(id);
        fingerprints.add(entry.fingerprint);
        recordings.add({ ...entry.recording, id, audio: null, backupFingerprint: entry.fingerprint });
        if (entry.audio) transaction.objectStore("audio").add({ ...entry.audio, id });
        if (entry.insight) transaction.objectStore("insights").add({ ...entry.insight, id });
        if (entry.detail) transaction.objectStore("details").add({ ...entry.detail, id });
        imported++;
      }
    };
    await completion;
  } finally {
    db.close();
  }
  if (themeInput.checked && typeof backup.theme === "string") {
    try {
      localStorage.setItem(themeKey, backup.theme);
    } catch {
      return "Imported " + imported + " recordings. This browser could not save the theme.";
    }
  }
  return "Imported " + imported + " recordings. Skipped " + (entries.length - imported) + " already imported. Return to Euphonia to open your history.";
}

function run(action) {
  return async () => {
    exportButton.disabled = importButton.disabled = true;
    status.textContent = "Working…";
    try {
      status.textContent = await action();
    } catch (error) {
      status.textContent = "Transfer failed. " + error.message;
    } finally {
      exportButton.disabled = importButton.disabled = false;
    }
  };
}

exportButton.addEventListener("click", run(exportBackup));
importButton.addEventListener("click", run(importBackup));
