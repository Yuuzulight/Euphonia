import { useEffect, useState } from "react";
import { drillGoal, drillSteps } from "../lessons/drillGoals";
import { LESSONS, loadDone, nextLesson, saveDone, type Lesson } from "../lessons/lessons";
import { shouldRest } from "../lib/restTimer";
import { TractDiagram } from "./TractDiagram";
import { LiveScreen } from "./LiveScreen";
import { t } from "../i18n";

const LEVELS = [t("Foundations"), t("Intermediate"), t("Advanced"), t("Mastery")];
const DIFFICULTY = { easy: t("easy"), medium: t("medium"), hard: t("hard") };

function PracticeTimer() {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (startedAt === null) return;
    const id = setInterval(() => setElapsed(Date.now() - startedAt), 500);
    return () => clearInterval(id);
  }, [startedAt]);

  const secs = Math.floor(elapsed / 1000);
  const clock = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  return (
    <div className="lesson-timer">
      <button className="lesson-btn" onClick={() => (startedAt === null ? setStartedAt(Date.now() - elapsed) : setStartedAt(null))}>
        {startedAt === null ? t("Start timer") : t("Stop timer")}
      </button>
      <button
        className="lesson-btn"
        onClick={() => {
          setStartedAt(null);
          setElapsed(0);
        }}
      >
        {t("Reset")}
      </button>
      <span className="lesson-clock" role="timer" aria-label={t("practice time")}>
        {clock}
      </span>
      <div aria-live="polite">
        {shouldRest(elapsed) && <p className="cap">{t("Time for a break: sip some water and rest your voice.")}</p>}
      </div>
    </div>
  );
}

function LessonCard(props: {
  lesson: Lesson;
  open: boolean;
  done: boolean;
  onToggleOpen: () => void;
  onToggleDone: () => void;
}) {
  const { lesson: l, open, done, onToggleOpen, onToggleDone } = props;
  const drill = l.drill ? drillGoal(l.drill) : null;
  const guided = l.drill ? drillSteps(l.drill) : null;
  return (
    <div className={`lesson-card${done ? " is-done" : ""}`}>
      <div className="lesson-head">
        <input type="checkbox" checked={done} onChange={onToggleDone} aria-label={t('Mark "{title}" as done', { title: l.title })} />
        <button
          id={`lesson-toggle-${l.id}`}
          className="lesson-toggle"
          aria-expanded={open}
          aria-controls={open ? `lesson-${l.id}` : undefined}
          onClick={onToggleOpen}
        >
          {l.title}
        </button>
        <span className={`badge badge--${l.difficulty}`}>{DIFFICULTY[l.difficulty]}</span>
        <span className="tag">{l.drill ? t("Live drill") : t("Self-study")}</span>
      </div>
      {open && (
        <div id={`lesson-${l.id}`} className="lesson-body">
          <h3>{t("Try it")}</h3>
          {drill ? (
            <LiveScreen goal={drill.goal} xOnly={drill.xOnly} hideIntro steps={guided?.steps} rounds={guided?.rounds} />
          ) : (
            <p className="cap">{t("This one is for self-study: the app can't measure it, so go by ear and by feel.")}</p>
          )}
          {l.safety && <p className="lesson-safety" role="note">{l.safety}</p>}
          <details className="lesson-fold" open={!drill}>
            <summary>{t("Hear it")}</summary>
            <p>{l.summary}</p>
            <ul>
              {l.links.map((k) => (
                <li key={k.url}>
                  <a href={k.url} target="_blank" rel="noreferrer">
                    {k.label}
                  </a>
                </li>
              ))}
            </ul>
            {(l.id === 2 || l.id === 4) && (
              <details className="why">
                <summary>{t("Why does the sound change?")}</summary>
                <TractDiagram />
              </details>
            )}
          </details>
          <details className="lesson-fold">
            <summary>{t("Use it")}</summary>
            <p>{l.routine}</p>
          </details>
          <details className="lesson-fold">
            <summary>{t("Practice timer")}</summary>
            <PracticeTimer />
          </details>
        </div>
      )}
    </div>
  );
}

export function LessonsView({ openId }: { openId?: number }) {
  const [done, setDone] = useState<Set<number>>(loadDone);
  const [open, setOpen] = useState<number | null>(openId ?? null);
  const [level, setLevel] = useState(0); // 0 = all levels

  function toggleDone(id: number) {
    const next = new Set(done);
    if (!next.delete(id)) next.add(id);
    setDone(next);
    saveDone(next);
  }

  const [focusId, setFocusId] = useState<number | null>(null);
  useEffect(() => {
    if (focusId === null) return;
    const target = document.getElementById(`lesson-toggle-${focusId}`);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center" });
    setFocusId(null);
  }, [focusId]);

  const next = done.size < LESSONS.length ? nextLesson(done) : null;
  return (
    <div className="lessons">
      {next && (
        <section className="next-up live-card" aria-labelledby="next-up-title">
          <span className="live-card-title">
            {t("Next up")} · {t("Level {n}", { n: next.level })} · {next.drill ? t("Live drill") : t("Self-study")}
          </span>
          <h2 id="next-up-title" className="next-up-title">{next.title}</h2>
          <div className="picker">
            <button
              type="button"
              className="live-primary"
              onClick={() => {
                setLevel(0);
                setOpen(next.id);
                setFocusId(next.id);
              }}
            >
              {t("Start this lesson")}
            </button>
          </div>
        </section>
      )}
      <div className="lessons-summary">
        <span>{t("{done} of {total} lessons done", { done: done.size, total: LESSONS.length })}</span>
        <progress value={done.size} max={LESSONS.length} aria-label={t("Lessons progress")} />
      </div>
      <div className="chips" role="group" aria-label={t("Filter by level")}>
        {[0, 1, 2, 3, 4].map((n) => (
          <button key={n} className="chip" aria-pressed={level === n} onClick={() => setLevel(n)}>
            {n === 0 ? t("All levels") : t("Level {n}", { n })}
          </button>
        ))}
      </div>
      {LEVELS.map((name, i) => (level && level !== i + 1 ? null : <section key={name}>
          <h2 className="section-title">
            {t("Level {n} · {name}", { n: i + 1, name })}
          </h2>
          {LESSONS.filter((l) => l.level === i + 1).map((l) => (
            <LessonCard
              key={l.id}
              lesson={l}
              open={open === l.id}
              done={done.has(l.id)}
              onToggleOpen={() => setOpen(open === l.id ? null : l.id)}
              onToggleDone={() => toggleDone(l.id)}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
