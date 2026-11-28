// English text is the key; es.json maps it to Spanish. A missing key shows the English text,
// so untranslated strings never break the screen. Switching language reloads the page
// (shortcut: no live re-render, fine because it is a rare setting).
import es from "./es.json";

export type Lang = "en" | "es";
const KEY = "vc:lang";
const table: Record<string, string> = es;

// Pure so it can be tested without a browser.
export function translate(
  dict: Record<string, string>,
  lang: Lang,
  en: string,
  vars?: Record<string, string | number>,
): string {
  const s = lang === "es" ? (dict[en] ?? en) : en;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

let cached: Lang | null = null;
export function getLang(): Lang {
  if (cached) return cached;
  try {
    const v = localStorage.getItem(KEY);
    if (v === "en" || v === "es") return (cached = v);
  } catch {
    /* no storage: fall through to the browser language */
  }
  const nav = typeof navigator !== "undefined" ? navigator.language : "";
  return (cached = nav.toLowerCase().startsWith("es") ? "es" : "en");
}

export function setLang(l: Lang): void {
  cached = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* the choice just won't persist */
  }
}

export const t = (en: string, vars?: Record<string, string | number>): string => translate(table, getLang(), en, vars);

// Screen readers pick the voice from <html lang>; language changes reload, so setting it once at load is enough.
if (typeof document !== "undefined") document.documentElement.lang = getLang();
