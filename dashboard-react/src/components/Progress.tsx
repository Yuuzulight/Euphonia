import { useCallback, useEffect, useState } from "react";
import type { Session } from "../vg-bridge";
import { LineChart } from "./LineChart";
import { deleteOutcomeMessage, formatDate, headline, progressSeries, type Kind } from "../lib/progress";
import { t } from "../i18n";
import { LESSONS, loadDone } from "../lessons/lessons";

const dash = (v: number | null | undefined, f: (n: number) => string) =>
  v == null || !Number.isFinite(v) ? "—" : f(v);

function numbers(s: Session): string {
  if (s.kind === "sing") {
    const rate = s.voiced && s.hits != null ? Math.round((s.hits / s.voiced) * 100) : null;
    return t("landed {hits} of {voiced} sung notes ({rate})", { hits: dash(s.hits, String), voiced: dash(s.voiced, String), rate: dash(rate, (n) => `${n}%`) });
  }
  return t("shape differed by {amount}", { amount: dash(s.shape_error_semitones, (n) => t("{n} semitones", { n: n.toFixed(1) })) });
}

const TITLES: Record<Kind, string> = { sing: t("Singing: notes landed (%)"), match: t("Phrase matching: shape difference (semitones)") };

export function Progress({ refreshKey }: { refreshKey: number }) {
  const vc = window.euphonia.vc;
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null); // kept apart so load() cannot clear it
  const [confirming, setConfirming] = useState(false);
  const locale = typeof navigator === "undefined" ? undefined : navigator.language;

  const load = useCallback(() => {
    vc?.listSessions()
      .then((s) => {
        setSessions(s);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [vc]);
  useEffect(load, [load, refreshKey]);

  useEffect(() => {
    if (!confirming) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setConfirming(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirming]);

  if (!vc) return <p className="cap">{t("Your saved progress is in the desktop app only for now.")}</p>;

  async function act(kind: "one" | "all", fn: () => Promise<boolean | number>) {
    const listed = sessions?.length ?? 0;
    let msg: string | null;
    try {
      msg = deleteOutcomeMessage(kind, await fn(), listed);
    } catch (e) {
      msg = e instanceof Error ? e.message : String(e);
    }
    setActionError(msg);
    load();
  }

  const list = sessions ?? [];
  const lessonsDone = loadDone().size;
  return (
    <>
      <div className="lessons-chip">
        <span>{t("{done} of {total} lessons done", { done: lessonsDone, total: LESSONS.length })}</span>
        <progress value={lessonsDone} max={LESSONS.length} aria-label={t("Lessons progress")} />
      </div>
      <p className="cap">
        {t("Every scored take is saved here (numbers only, never audio). A trend is a compass, not a grade.")}
      </p>
      {error && <p className="cap" role="alert">{t("Couldn't load your progress: {error}", { error })}</p>}
      {actionError && <p className="cap" role="alert">{actionError}</p>}
      {sessions && list.length === 0 && !error && (
        <p className="cap">{t("No results yet — record a singing or phrase take and it will show up here.")}</p>
      )}
      <div className="chart-grid">
        {(["sing", "match"] as const).map((kind) => {
          const series = progressSeries(list, kind);
          if (series.length < 2) return null;
          return (
            <div className="chart-card" key={kind}>
              <h3>{TITLES[kind]}</h3>
              <p className="cap" role="status">{headline(list, kind)}</p>
              <LineChart
                points={series.map((p, i) => ({ label: i + 1, y: kind === "sing" ? Math.round(p.value * 100) : Math.round(p.value * 10) / 10 }))}
              />
              <p className="cap">
                {t("Take 1 = {first}; take {count} = {last}", { first: formatDate(series[0].date, locale), count: series.length, last: formatDate(series[series.length - 1].date, locale) })}
              </p>
            </div>
          );
        })}
      </div>
      {list.length > 0 && (
        <>
          <ul className="results-list">
            {list.map((s) => {
              const when = formatDate(s.date, locale);
              return (
                <li key={s.id} className="result-row">
                  <span className="cap">{when}</span>
                  <b>{s.kind === "sing" ? t("Singing") : t("Phrase")}</b>
                  <span>{s.label}</span>
                  <span className="cap">{numbers(s)}</span>
                  <button
                    className="text-btn"
                    aria-label={t("Delete result from {when}", { when })}
                    onClick={() => act("one", () => vc.deleteSession(s.id))}
                  >
                    {t("Delete")}
                  </button>
                </li>
              );
            })}
          </ul>
          {confirming ? (
            <div role="group" aria-label={t("Confirm clearing history")} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span>{t("Delete all {count} saved results? This can't be undone.", { count: list.length })}</span>
              <button
                className="text-btn"
                onClick={() => {
                  setConfirming(false);
                  act("all", () => vc.clearSessions());
                }}
              >
                {t("Yes, delete all")}
              </button>
              <button className="text-btn" autoFocus onClick={() => setConfirming(false)}>
                {t("Keep them")}
              </button>
            </div>
          ) : (
            <button className="text-btn" onClick={() => setConfirming(true)}>
              {t("Clear all history")}
            </button>
          )}
        </>
      )}
    </>
  );
}
