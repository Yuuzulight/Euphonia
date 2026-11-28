import { useEffect } from "react";
import { TABS, canSwitch, type TabId } from "../lib/tabs";
import { t } from "../i18n";

export function AppTabs({ active, onChange, locked = false }: { active: TabId; onChange: (t: TabId) => void; locked?: boolean }) {
  // remember the selection; storage may be blocked
  useEffect(() => {
    try {
      localStorage.setItem("vc:tab", active);
    } catch {
      /* ignore */
    }
  }, [active]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (locked) return;
    const i = TABS.findIndex((t) => t.id === active);
    let n = i;
    if (e.key === "ArrowRight") n = (i + 1) % TABS.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = TABS.length - 1;
    else return;
    e.preventDefault();
    onChange(TABS[n].id);
    document.getElementById(`tab-${TABS[n].id}`)?.focus();
  }

  return (
    <>
    <div className="app-tabs" role="tablist" aria-label={t("Sections")} onKeyDown={onKeyDown}>
      {TABS.map((t) => (
        <button
          key={t.id}
          id={`tab-${t.id}`}
          role="tab"
          aria-selected={t.id === active}
          aria-controls="tab-panel"
          aria-disabled={!canSwitch(locked, active, t.id) || undefined}
          aria-describedby={!canSwitch(locked, active, t.id) ? "tabs-lock-note" : undefined}
          tabIndex={t.id === active ? 0 : -1}
          className={t.id === active ? "active" : ""}
          onClick={() => canSwitch(locked, active, t.id) && onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
    {locked && <p id="tabs-lock-note" className="tabs-lock-note" role="status">{t("Stop recording to switch tabs.")}</p>}
    </>
  );
}
