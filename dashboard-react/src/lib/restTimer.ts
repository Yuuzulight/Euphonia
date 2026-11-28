export const REST_AFTER_MS = 10 * 60 * 1000;

export function shouldRest(elapsedMs: number): boolean {
  return elapsedMs >= REST_AFTER_MS;
}
