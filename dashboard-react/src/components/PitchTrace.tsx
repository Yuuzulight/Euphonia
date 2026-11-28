import { useEffect, useRef } from "react";
import { clipBand, RANGE_HZ, type LiveRange } from "../live/livePitch";
import { clampLabelY, mapPoint, tracePoints, type MapGoal } from "../live/mapGeometry";
import { useThemeColors } from "../theme/ThemeProvider";
import { t } from "../i18n";

const W = 800;
const H = 240;
const PAD_B0 = 24; // room for the time words
const REDUCED_REDRAW_MS = 500; // reduced motion: refresh about twice a second

/** Pitch over the last ~10 s on the same log Hz axis as the map. `buffer` is mutated in place by the caller. */
export function PitchTrace(props: {
  buffer: Float32Array;
  range: LiveRange;
  goal?: MapGoal;
  listening: boolean;
  reducedMotion: boolean;
}) {
  const { buffer, range, goal, listening, reducedMotion } = props;
  const colors = useThemeColors();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const goalKey = JSON.stringify(goal); // goal objects are rebuilt every render
  const last = useRef({ at: 0, range, goalKey, colors, listening });

  // No deps: the parent re-renders at the analysis rate, and the buffer changes in place.
  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const prev = last.current;
    const now = performance.now();
    const changed = prev.range !== range || prev.goalKey !== goalKey || prev.colors !== colors || prev.listening !== listening;
    if (reducedMotion && listening && !changed && now - prev.at < REDUCED_REDRAW_MS) return;
    last.current = { at: now, range, goalKey, colors, listening };

    const k = Math.min(1.8, Math.max(1, W / (canvas.clientWidth || W)));
    const ph = H - PAD_B0 * k;
    const rng = RANGE_HZ[range];
    const INSET = 12 * (W / (canvas.clientWidth || W)); // the canvas corner radius, so words are never cut
    g.clearRect(0, 0, W, H);
    g.font = `${14 * k}px sans-serif`;
    const word = (text: string, edge: number, align: "left" | "right", y: number, lineY?: number) => {
      const w = g.measureText(text).width;
      const h = 14 * k;
      const top = g.textBaseline === "top";
      const b = clampLabelY(top ? y + h : y, h, H, INSET, lineY);
      g.textAlign = "left";
      g.fillText(text, Math.min(Math.max(align === "left" ? edge : edge - w, INSET), W - INSET - w), top ? b - h : b);
    };

    const pb = goal?.pitchBand ? clipBand(goal.pitchBand[0], goal.pitchBand[1], rng[0], rng[1]) : null;
    if (pb) {
      const top = mapPoint(pb[1], 0, rng, W, ph).py;
      const bot = mapPoint(pb[0], 0, rng, W, ph).py;
      g.globalAlpha = 0.25;
      g.fillStyle = colors.zoneFem;
      g.fillRect(0, top, W, bot - top);
      g.globalAlpha = 1;
      g.fillStyle = colors.ink;
      g.textBaseline = "bottom";
      word(t("goal pitch"), W - INSET, "right", bot - 4);
    }
    if (goal?.capHz !== undefined && goal.capHz > rng[0] && goal.capHz < rng[1]) {
      const cy = mapPoint(goal.capHz, 0, rng, W, ph).py;
      g.strokeStyle = colors.accent;
      g.setLineDash([6, 4]);
      g.beginPath();
      g.moveTo(0, cy);
      g.lineTo(W, cy);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = colors.ink;
      g.textBaseline = "bottom";
      word(t("upper limit"), W - INSET, "right", cy - 3, cy);
    }

    g.fillStyle = colors.inkSoft;
    g.textBaseline = "top";
    word(t("higher"), INSET, "left", 6);
    g.textBaseline = "bottom";
    word(t("lower"), INSET, "left", ph - 6);
    word(t("10 s ago"), INSET, "left", H - 6);
    word(t("now"), W - INSET, "right", H - 6);

    g.strokeStyle = colors.accent;
    g.lineWidth = 3;
    g.lineCap = "round";
    g.beginPath();
    let pen = false;
    for (const p of tracePoints(buffer, rng, W, ph)) {
      if (!p) pen = false;
      else if (pen) g.lineTo(p.x, p.y);
      else {
        g.moveTo(p.x, p.y);
        pen = true;
      }
    }
    g.stroke();
  });

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      role="img"
      aria-label={t("Pitch over the last ten seconds")}
      style={{ width: "100%", height: "auto", aspectRatio: `${W} / ${H}`, background: "var(--card)", borderRadius: 12 }}
    />
  );
}
