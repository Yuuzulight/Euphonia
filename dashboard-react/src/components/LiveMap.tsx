import { resonanceLabel } from "../live/readout";
import { useEffect, useRef, useState } from "react";
import { clipBand, RANGE_HZ, type LiveRange } from "../live/livePitch";
import { canvasLabelsFit, clampDot, gridLines, spreadLabels, zoneBands, inGoal, mapPoint, overCap, regionRects, trailStyle, type MapGoal } from "../live/mapGeometry";
import { useThemeColors } from "../theme/ThemeProvider";
import { zoneColor, type Zone } from "../zones";
import { t } from "../i18n";

const W = 800; // matches the ~820 px column so the canvas is not upscaled
const H = 360;
const PAD_L0 = 64; // room for Hz ticks at 1x text size
const PAD_B0 = 24; // room for the X words
const TAIL_LEN = 38; // about 1.9 s at 20 updates per second
const DOT_R = 18;
const LABEL_MS = 1500; // screen-reader text refresh, far below the 20 Hz data rate
const TICKS: Record<LiveRange, number[]> = { speech: [100, 200, 400], singing: [110, 220, 440, 880] };

export interface LiveMapProps {
  hz: number | null;
  x: number | null;
  range: LiveRange;
  goal?: MapGoal;
  xOnly?: boolean;
  reducedMotion: boolean;
  regions?: boolean;
  pitchZones?: Zone[];
}

// typical-voice bands are approximate population ranges, never a verdict on the speaker
const BAND_LABEL: Record<string, () => string> = {
  masc: () => t("typically masculine (approx.)"),
  neutral: () => t("in between"),
  fem: () => t("typically feminine (approx.)"),
};
const LEGEND: Record<string, () => string> = {
  fem: () => t("Pink: typically feminine"),
  neutral: () => t("Yellow: in between"),
  masc: () => t("Blue: typically masculine (approximate)"),
};
const BAND_ALPHA = 0.2;

// same colour fully transparent, so a gradient fades without a grey fringe
export function fade(c: string): string {
  c = c.trim();
  if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + [...c.slice(1)].map((d) => d + d).join("");
  if (/^#[0-9a-f]{6}$/i.test(c)) return `${c}00`;
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c);
  return m ? `rgba(${m[1]}, ${m[2]}, ${m[3]}, 0)` : "transparent";
}

function describe(hz: number | null, x: number | null, xOnly: boolean): string {
  if (x === null) return t("no voice detected");
  const res = resonanceLabel(x);
  if (xOnly || hz === null) return t("resonance {res}", { res });
  return t("pitch about {hz} Hz, resonance {res}", { hz: Math.round(hz / 10) * 10, res });
}

export function LiveMap({ hz, x, range, goal, xOnly = false, reducedMotion, regions = false, pitchZones }: LiveMapProps) {
  const colors = useThemeColors();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tail = useRef<{ hz: number; x: number }[]>([]);
  const latest = useRef({ hz, x });
  latest.current = { hz, x };
  const [label, setLabel] = useState("");
  const [wide, setWide] = useState(true);

  // below ~520 css px the band labels and region text are shown as a legend under the map instead
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWide(canvasLabelsFit(canvas.clientWidth)));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const id = setInterval(() => setLabel(describe(latest.current.hz, latest.current.x, xOnly)), LABEL_MS);
    return () => clearInterval(id);
  }, [xOnly]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    // grow the text when the canvas is shown smaller than its bitmap so it stays legible on phones
    const k = Math.min(1.8, Math.max(1, W / (canvas.clientWidth || W)));
    const PAD_L = PAD_L0 * k;
    const pw = W - PAD_L;
    const ph = H - PAD_B0 * k;
    const rng = RANGE_HZ[range];
    const at = (f: number, rx: number) => {
      const p = mapPoint(f, rx, rng, pw, ph);
      return { px: PAD_L + p.px, py: xOnly ? ph / 2 : p.py };
    };

    // tail history: only while a point is shown, and never under reduced motion
    if (x === null || (hz === null && !xOnly) || reducedMotion) tail.current = [];
    else tail.current = [...tail.current, { hz: hz ?? rng[0], x }].slice(-TAIL_LEN);

    // backing store at device resolution; drawing stays in logical W x H units
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const fs = 14 * k;
    g.font = `${fs}px sans-serif`;
    // 12 css px = the canvas corner radius, so rounded corners never cut a word
    const INSET = 12 * (W / (canvas.clientWidth || W));
    // draw text left-aligned at the wanted left edge (or right edge), clamped fully inside the canvas
    const label = (text: string, edge: number, align: "left" | "right", y: number, halo = false) => {
      const w = g.measureText(text).width;
      const left = Math.min(Math.max(align === "left" ? edge : edge - w, INSET), W - INSET - w);
      g.textAlign = "left";
      if (halo) g.strokeText(text, left, y);
      g.fillText(text, left, y);
    };

    // ambient gradients: blue (dark, low) lower-left, pink (bright, high) upper-right
    const glow = (cx: number, cy: number, color: string) => {
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, pw * 0.6);
      gr.addColorStop(0, color);
      gr.addColorStop(1, fade(color));
      g.globalAlpha = 0.28;
      g.fillStyle = gr;
      g.fillRect(PAD_L, 0, pw, ph);
      g.globalAlpha = 1;
    };
    glow(PAD_L, ph, colors.zoneMasc);
    glow(W, 0, colors.zoneFem);

    // soft typical-voice pitch bands behind the grid, labels at the right edge
    if (pitchZones && !xOnly) {
      const bands = zoneBands(pitchZones, rng, ph);
      for (const b of bands) {
        const c = zoneColor(pitchZones[b.i].color, colors);
        const gr = g.createLinearGradient(0, b.y0, 0, b.y1);
        const hh = b.y1 - b.y0 || 1;
        gr.addColorStop(0, b.fadeTop ? fade(c) : c);
        gr.addColorStop(Math.min(0.5, b.fadeTop / hh), c);
        gr.addColorStop(Math.max(0.5, 1 - b.fadeBottom / hh), c);
        gr.addColorStop(1, b.fadeBottom ? fade(c) : c);
        g.globalAlpha = BAND_ALPHA;
        g.fillStyle = gr;
        g.fillRect(PAD_L, b.y0, pw, b.y1 - b.y0);
      }
      g.globalAlpha = 1;
      g.fillStyle = colors.ink;
      g.font = `${fs * 0.8}px sans-serif`;
      g.lineJoin = "round";
      g.lineWidth = 3;
      g.strokeStyle = colors.card; // faint outline keeps the text readable over the pink band in dark themes
      g.textBaseline = "bottom";
      const lh = fs * 0.8;
      // spreadLabels wants top-to-bottom order; zones run low to high
      const ys = spreadLabels(bands.map((b) => b.cy).reverse(), lh, ph, 4).reverse();
      if (wide) {
        bands.forEach((b, i) => {
          const text = (BAND_LABEL[pitchZones[b.i].name] ?? (() => pitchZones[b.i].name))();
          label(text, W - INSET, "right", ys[i], true);
        });
      }
      g.lineWidth = 1;
      g.font = `${fs}px sans-serif`;
      g.globalAlpha = 1;
    }

    // faint 10x8 grid, then centred axes with arrow heads
    const grid = gridLines(pw, ph, 10, 8);
    g.strokeStyle = colors.inkSoft;
    g.globalAlpha = 0.12;
    g.lineWidth = 1;
    g.beginPath();
    grid.vertical.forEach((v) => (g.moveTo(PAD_L + v, 0), g.lineTo(PAD_L + v, ph)));
    if (!xOnly) grid.horizontal.forEach((v) => (g.moveTo(PAD_L, v), g.lineTo(W, v)));
    g.stroke();
    const cx = PAD_L + pw / 2;
    const cyAx = ph / 2;
    const ah = 7 * k;
    g.globalAlpha = 0.45;
    g.beginPath();
    g.moveTo(PAD_L, cyAx);
    g.lineTo(W - 2, cyAx);
    g.moveTo(W - 2 - ah, cyAx - ah / 2);
    g.lineTo(W - 2, cyAx);
    g.lineTo(W - 2 - ah, cyAx + ah / 2);
    if (!xOnly) {
      g.moveTo(cx, ph);
      g.lineTo(cx, 2);
      g.moveTo(cx - ah / 2, 2 + ah);
      g.lineTo(cx, 2);
      g.lineTo(cx + ah / 2, 2 + ah);
    }
    g.stroke();
    g.globalAlpha = 1;

    // gentle dashed coaching regions (calibrated or simulated only)
    if (regions && !xOnly) {
      const rr = regionRects(pw, ph);
      const small = fs * 0.85;
      g.font = `${small}px sans-serif`;
      g.setLineDash([6, 5]);
      g.lineWidth = 1.5;
      for (const [r, text, color] of [
        [rr.upperLeft, t("High pitch, dark sound"), colors.zoneMasc],
        [rr.lowerRight, t("Low pitch, very bright sound"), colors.zoneFem],
      ] as const) {
        const lines = text.split(", ");
        // lower-right text sits at the bottom of its box, clear of the right-hand band labels
        const ty = r === rr.lowerRight ? r.y + r.h - 8 - lines.length * small * 1.25 : r.y + 8;
        g.strokeStyle = color;
        g.fillStyle = color;
        g.globalAlpha = 0.1;
        g.beginPath();
        g.roundRect(PAD_L + r.x, r.y, r.w, r.h, 14);
        g.fill();
        g.globalAlpha = 0.7;
        g.stroke();
        g.globalAlpha = 0.9;
        g.fillStyle = colors.inkSoft;
        g.textBaseline = "top";
        if (wide) lines.forEach((ln, i, a) => {
          g.fillText(i < a.length - 1 ? `${ln},` : ln, PAD_L + r.x + 10, ty + i * small * 1.25);
        });
      }
      g.setLineDash([]);
      g.lineWidth = 1;
      g.globalAlpha = 1;
      g.font = `${fs}px sans-serif`;
    }

    // goal zone with a visible name
    if (goal) {
      const xb = goal.xBand ?? [0, 1];
      const pb = !xOnly && goal.pitchBand ? clipBand(goal.pitchBand[0], goal.pitchBand[1], rng[0], rng[1]) : null;
      const top = pb ? mapPoint(pb[1], 0, rng, pw, ph).py : 0;
      const bot = pb ? mapPoint(pb[0], 0, rng, pw, ph).py : ph;
      const gx = PAD_L + xb[0] * pw;
      g.globalAlpha = 0.3;
      g.fillStyle = colors.zoneFem;
      g.fillRect(gx, top, (xb[1] - xb[0]) * pw, bot - top);
      // outline so the goal stays distinct from the (also pink) typical-voice bands
      g.globalAlpha = 0.9;
      g.strokeStyle = colors.accent;
      g.lineWidth = 2;
      g.strokeRect(gx + 1, top + 1, (xb[1] - xb[0]) * pw - 2, bot - top - 2);
      g.lineWidth = 1;
      g.globalAlpha = 1;
      g.fillStyle = colors.ink; // ink, not the pale zone colour, so the label stays readable
      g.textBaseline = "top";
      label(t("goal"), gx + 8, "left", top + 6);
      if (!xOnly && goal.capHz !== undefined) {
        const cy = mapPoint(goal.capHz, 0, rng, pw, ph).py;
        g.strokeStyle = colors.accent;
        g.setLineDash([6, 4]);
        g.beginPath();
        g.moveTo(PAD_L, cy);
        g.lineTo(W, cy);
        g.stroke();
        g.setLineDash([]);
        // right-aligned so it cannot collide with the "goal" label at the left
        g.textBaseline = "bottom";
        label(t("upper limit"), W - INSET, "right", cy - 3);
      }
    }

    // axes words (Hz ticks are secondary)
    const ink = colors.inkSoft;
    g.fillStyle = ink;
    g.textBaseline = "bottom";
    label(t("darker"), PAD_L + 6, "left", H - 6);
    label(t("brighter"), W - INSET, "right", H - 6);
    if (!xOnly) {
      g.textBaseline = "top";
      label(t("higher"), INSET, "left", 6);
      g.textBaseline = "bottom";
      label(t("lower"), INSET, "left", ph - 6);
      g.textBaseline = "middle";
      g.globalAlpha = 0.7;
      for (const t of TICKS[range]) {
        if (t <= rng[0] || t >= rng[1]) continue;
        const ty = mapPoint(t, 0, rng, pw, ph).py;
        const text = `${t} Hz`;
        // ticks are secondary: drop one that would not fit or would touch "higher"/"lower"
        if (g.measureText(text).width > PAD_L - 4 - INSET || ty < 6 + fs * 1.5 || ty > ph - 6 - fs * 1.5) continue;
        label(text, PAD_L - 4, "right", ty);
      }
      g.globalAlpha = 1;
    }

    // fading tail, then the dot
    g.fillStyle = colors.accent;
    tail.current.forEach((p, i, arr) => {
      const { px, py } = at(p.hz, p.x);
      const st = trailStyle(i, arr.length);
      g.globalAlpha = st.alpha;
      g.beginPath();
      g.arc(px, py, st.radius, 0, Math.PI * 2);
      g.fill();
    });
    if (x !== null && (hz !== null || xOnly)) {
      const raw = at(hz ?? rng[0], x);
      const c = clampDot(raw.px - PAD_L, raw.py, DOT_R, pw, ph);
      const px = c.px + PAD_L;
      const py = c.py;
      const ok = inGoal(hz, x, goal) && !overCap(hz, goal);
      g.globalAlpha = ok ? 1 : 0.5;
      const halo = g.createRadialGradient(px, py, DOT_R * 0.5, px, py, DOT_R * 2);
      halo.addColorStop(0, colors.accent);
      halo.addColorStop(1, fade(colors.accent));
      g.globalAlpha *= 0.45;
      g.fillStyle = halo;
      g.beginPath();
      g.arc(px, py, DOT_R * 2, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = ok ? 1 : 0.5;
      g.fillStyle = colors.card; // theme card colour: contrasts with the accent ring in light and dark
      g.beginPath();
      g.arc(px, py, DOT_R, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = colors.accent;
      g.lineWidth = 4;
      g.stroke();
      g.lineWidth = 1;
      g.fillStyle = colors.accent;
      if (c.clampedX !== 0) {
        // edge marker: a small triangle on the wall the voice has gone past
        const ex = c.clampedX === 1 ? W - 2 : PAD_L + 2;
        const d = c.clampedX === 1 ? -10 : 10;
        g.globalAlpha = 1;
        g.beginPath();
        g.moveTo(ex, py - 8);
        g.lineTo(ex + d, py);
        g.lineTo(ex, py + 8);
        g.closePath();
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }, [hz, x, range, goal, xOnly, reducedMotion, regions, pitchZones, colors, wide]);

  return (
    <>
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      role="img"
      aria-label={t("Live voice map: {description}", { description: label || describe(null, null, xOnly) })}
      style={{ width: "100%", height: "auto", aspectRatio: `${W} / ${H}`, background: "var(--card)", borderRadius: 12 }}
    />
    {!wide && pitchZones && !xOnly && (
      <p className="cap map-legend">
        {(["fem", "neutral", "masc"] as const).map((k) => (
          <span key={k}>
            <i style={{ background: `var(--zone-${k})` }} />
            {LEGEND[k]()}
          </span>
        ))}
        {regions && (
          <>
            <span><i className="dashed" style={{ background: "var(--zone-masc)" }} />{t("Dashed box, upper left: high pitch, dark sound")}</span>
            <span><i className="dashed" style={{ background: "var(--zone-fem)" }} />{t("Dashed box, lower right: low pitch, very bright sound")}</span>
          </>
        )}
      </p>
    )}
    </>
  );
}
