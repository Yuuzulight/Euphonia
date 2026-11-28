import { t } from "../i18n";
// A take cut short by a mic dropout is kept only if it is at least minMs long.
export function partialTake(durationMs: number, minMs = 1000): { keep: boolean; seconds: number } {
  return { keep: durationMs >= minMs, seconds: Math.floor(durationMs / 1000) };
}

export type Dropout = { seconds: number };

export function dropoutMessage({ seconds }: Dropout): string {
  return seconds < 1
    ? t("Headset disconnected — that take was too short to keep")
    : seconds === 1
      ? t("Headset disconnected — kept 1 second of your take")
      : t("Headset disconnected — kept {seconds} seconds of your take", { seconds });
}
