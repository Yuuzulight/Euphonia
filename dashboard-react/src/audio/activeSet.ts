// Immutable add/remove of an id; returns the same set when nothing changes (no re-render).
export function setActive(s: ReadonlySet<string>, id: string, on: boolean): ReadonlySet<string> {
  if (s.has(id) === on) return s;
  const n = new Set(s);
  if (on) n.add(id);
  else n.delete(id);
  return n;
}
