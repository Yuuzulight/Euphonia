import { t } from "../i18n";
import type { EngineStatus } from "../wasm/pyodideEngine";

// Browser-mode badge text; null once the engine is ready, so it stops covering content.
export function engineBadgeText(status: EngineStatus): string | null {
  if (status === "ready") return null;
  return status === "error" ? t("⚠️ engine failed to load — see console") : t("⏳ loading YIN/LPC engine (WebAssembly)…");
}
