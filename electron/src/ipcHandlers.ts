import { trustedSender } from "./trust";
import type { BrowserWindow, IpcMain } from "electron";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { runAnalyze } from "./sidecar";
import { getApiKey, setApiKey, clearApiKey } from "./settings";
import type { RecordingSummary } from "./gemini";
import { generateInsight, regenerateWithGemini, readCachedInsight } from "./insights";
import { deleteRecording, deleteAllRecordings, exportRecordings } from "./recordings";
import { installUpdate } from "./updater";
import { chromeFor, writeCachedTheme } from "./theme";

interface CreateRecordingPayload {
  audioBase64: string;
  mimeType: string; // e.g. "audio/webm"
  label: string;
  note?: string;
}

function extFromMimeType(mimeType: string): string {
  if (mimeType.includes("webm")) return ".webm";
  if (mimeType.includes("wav")) return ".wav";
  if (mimeType.includes("mpeg") || mimeType.includes("mp3")) return ".mp3";
  return ".m4a";
}

export function registerIpcHandlers(win: BrowserWindow): void {
  const ipc = win.webContents.ipc;
  const handle: IpcMain["handle"] = (channel, listener) => {
    ipc.handle(channel, (event, ...args) => {
      if (!trustedSender(event)) throw new Error("Untrusted IPC sender");
      return listener(event, ...args);
    });
  };

  handle("recordings:create", async (_event, payload: CreateRecordingPayload) => {
    const tempPath = path.join(
      os.tmpdir(),
      `voicegarden-${randomUUID()}${extFromMimeType(payload.mimeType)}`,
    );
    fs.writeFileSync(tempPath, Buffer.from(payload.audioBase64, "base64"));
    try {
      await runAnalyze({ audioTempPath: tempPath, label: payload.label, note: payload.note });
    } finally {
      fs.rmSync(tempPath, { force: true });
    }
  });

  handle("recordings:delete", (_event, id: number) => deleteRecording(id));
  handle("recordings:deleteAll", () => deleteAllRecordings());
  handle("recordings:export", () => exportRecordings(win));

  handle("updates:install", () => installUpdate());

  handle("settings:getStatus", () => ({ hasKey: getApiKey() !== null }));
  handle("settings:setKey", (_event, key: string) => setApiKey(key));
  handle("settings:clearKey", () => clearApiKey());

  handle("insights:get", (_event, recordingId: number) => readCachedInsight(recordingId));
  handle("insights:generate", (_event, recording: RecordingSummary) =>
    generateInsight(recording),
  );
  handle("insights:regenerateWithGemini", (_event, recording: RecordingSummary) =>
    regenerateWithGemini(recording),
  );

  ipc.on("theme:set", (event, id: unknown) => {
    if (!trustedSender(event)) return;
    // The `id: string` on the preload side is only a compile-time promise —
    // a compromised or buggy renderer can send anything over the wire, so
    // main must not trust the payload's shape before it reaches theme.ts's
    // own-property lookup.
    if (typeof id !== "string") return;
    const chrome = chromeFor(id);
    writeCachedTheme(id);
    if (!win.isDestroyed()) {
      win.setTitleBarOverlay({
        color: chrome.titlebar,
        symbolColor: chrome.symbol,
        height: 40,
      });
    }
  });
}
