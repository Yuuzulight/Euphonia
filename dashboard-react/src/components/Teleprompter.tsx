import { useEffect, useRef, useState } from "react";
import { PHRASES } from "../phrases";
import { scrollOffsetPx } from "../lib/scroll";
import { t } from "../i18n";

const WPM_KEY = "vc:teleprompterWpm";
const STEP_PX = 40; // reduced-motion: jump in line-sized steps instead of gliding

function loadWpm(): number {
  try {
    const n = Number(localStorage.getItem(WPM_KEY));
    if (n >= 60 && n <= 200) return n;
  } catch {
    /* storage unavailable: use the default */
  }
  return 120;
}

// Shows a phrase and scrolls it at a steady pace while `running` (recording).
export function Teleprompter({ running }: { running: boolean }) {
  const [phraseId, setPhraseId] = useState(PHRASES[0].id);
  const [wpm, setWpm] = useState(loadWpm);
  const viewportRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const phrase = PHRASES.find((p) => p.id === phraseId) ?? PHRASES[0];
  const wordCount = phrase.text.trim().split(/\s+/).length;

  const setOffset = (px: number) => {
    if (textRef.current) textRef.current.style.transform = `translateY(${-px}px)`;
  };

  // back to the top when the phrase changes
  useEffect(() => setOffset(0), [phraseId]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const text = textRef.current;
    if (!running || !viewport || !text) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setOffset(0); // a new recording starts at the top; stopping leaves the position
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const px = scrollOffsetPx(now - start, wpm, wordCount, text.offsetHeight, viewport.clientHeight);
      setOffset(reduced ? Math.floor(px / STEP_PX) * STEP_PX : px);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, wpm, wordCount]);

  function changeWpm(v: number) {
    setWpm(v);
    try {
      localStorage.setItem(WPM_KEY, String(v));
    } catch {
      /* not persisted: still works for this session */
    }
  }

  return (
    <div className="teleprompter">
      <div className="teleprompter-controls">
        <label>
          {t("phrase")}
          <select value={phraseId} disabled={running} onChange={(e) => setPhraseId(e.target.value)}>
            {PHRASES.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </label>
        <label>
          {t("pace: {wpm} words/min", { wpm })}
          <input
            type="range"
            min={60}
            max={200}
            step={5}
            value={wpm}
            disabled={running}
            onChange={(e) => changeWpm(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="teleprompter-viewport" ref={viewportRef}>
        <div className="teleprompter-text" ref={textRef}>{phrase.text}</div>
      </div>
    </div>
  );
}
