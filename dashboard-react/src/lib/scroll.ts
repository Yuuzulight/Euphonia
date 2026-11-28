// Teleprompter scroll position: linear over the reading time (words / wpm), clamped
// to the scrollable height. Invalid (negative / NaN) inputs count as 0.
export function scrollOffsetPx(
  elapsedMs: number,
  wordsPerMinute: number,
  wordCount: number,
  totalHeightPx: number,
  viewportPx: number,
): number {
  const pos = (n: number) => (n > 0 ? n : 0); // NaN > 0 is false
  const scrollable = pos(totalHeightPx) - pos(viewportPx);
  const durationMs = (pos(wordCount) / pos(wordsPerMinute)) * 60000;
  if (scrollable <= 0 || !(durationMs > 0) || !isFinite(durationMs)) return 0;
  return Math.min(1, pos(elapsedMs) / durationMs) * scrollable;
}
