// Exponential moving average for display; null input resets so a pause never leaves a stale value.
export function ema(prev: number | null, next: number | null, alpha: number): number | null {
  if (next === null) return null;
  return prev === null ? next : prev + alpha * (next - prev);
}
