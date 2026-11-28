import { getLang, setLang, t } from "../i18n";

// Pill showing the current language; clicking switches to the other one and reloads
// (strings are translated at render time). Inert while a take is recording.
export function LangToggle({ disabled = false }: { disabled?: boolean }) {
  const lang = getLang();
  return (
    <button
      className="theme-toggle lang-toggle"
      aria-label={t("Switch language")}
      title={t("Switch language")}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (disabled) return;
        setLang(lang === "es" ? "en" : "es");
        window.location.reload();
      }}
    >
      {lang.toUpperCase()}
    </button>
  );
}
