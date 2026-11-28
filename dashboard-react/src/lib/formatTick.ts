// Axis labels: one decimal on narrow ranges (semitone errors), whole numbers otherwise.
export function formatTick(v: number, range: number): string {
  if (range < 5) {
    const s = v.toFixed(1);
    return s === "-0.0" ? "0.0" : s;
  }
  return String(Math.round(v) || 0); // || 0 avoids "-0"
}
