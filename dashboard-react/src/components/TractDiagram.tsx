import { useId } from "react";
import { t } from "../i18n";
import "./TractDiagram.css";

// Side views facing right. Static sketch, not driven by measurements.
const HEAD = "M70 205 L70 152 C38 142 28 100 40 62 C52 22 102 10 136 30 C150 40 155 58 158 74 L168 96 L158 101 L160 112 L156 125 L158 140 C150 160 130 166 118 162 L118 205";

interface Sketch {
  tube: string;
  larynx: [number, number];
  tongue: [number, number, number, number];
  lips: React.ReactNode;
}

const DARK: Sketch = {
  tube: "M92 172 L92 112 C92 108 96 107 100 107 L150 107",
  larynx: [92, 172],
  tongue: [106, 121, 17, 7],
  lips: <ellipse cx="156" cy="107" rx="7" ry="7" />,
};
const BRIGHT: Sketch = {
  tube: "M92 150 L92 112 C92 108 96 107 100 107 L142 107",
  larynx: [92, 150],
  tongue: [126, 116, 16, 6],
  lips: <ellipse cx="146" cy="107" rx="3" ry="10" />,
};

function Head({ s, cls }: { s: Sketch; cls: string }) {
  return (
    <svg viewBox="0 0 200 215" className={`tract-svg ${cls}`} aria-hidden="true" focusable="false">
      <path d={HEAD} className="tract-head" />
      <path d={s.tube} className="tract-tube-edge" />
      <path d={s.tube} className="tract-tube" />
      <ellipse cx={s.tongue[0]} cy={s.tongue[1]} rx={s.tongue[2]} ry={s.tongue[3]} className="tract-tongue" />
      <g className="tract-lips">{s.lips}</g>
      <circle cx={s.larynx[0]} cy={s.larynx[1]} r="6" className="tract-larynx" />
    </svg>
  );
}

export function TractDiagram({ only }: { only?: "dark" | "bright" } = {}) {
  const descId = useId();
  const dark = t("Dark: long vocal tract, larynx low, lips rounded");
  const bright = t("Bright: short vocal tract, larynx a little higher, tongue forward, lips spread");
  return (
    <figure
      className="tract"
      role="img"
      aria-label={t("Side-view sketches of the head and vocal tract for a dark and a bright sound")}
      aria-describedby={descId}
    >
      <p id={descId} className="tract-sr">
        {t("Two head profiles with the vocal tract highlighted as a tube from the larynx to the lips. In the dark sound the tube is longer. In the bright sound it is shorter.")} {dark} {bright}
      </p>
      <div className="tract-row" aria-hidden="true">
        {only !== "bright" && (
          <div className="tract-col tract-dark">
            <Head s={DARK} cls="tract-dark" />
            <p>{dark}</p>
          </div>
        )}
        {!only && (
          <svg viewBox="0 0 40 24" className="tract-arrow" focusable="false">
            <path d="M3 12 H33 M26 5 L35 12 L26 19" />
          </svg>
        )}
        {only !== "dark" && (
          <div className="tract-col tract-bright">
            <Head s={BRIGHT} cls="tract-bright" />
            <p>{bright}</p>
          </div>
        )}
      </div>
      <ul className="tract-legend">
        <li>{t("The coloured tube is your throat and mouth. A longer, wider tube sounds darker; a shorter, narrower one sounds brighter.")}</li>
        <li>{t("The circle is the larynx (voice box). Your vocal folds sit inside it and set the pitch, the note you sing.")}</li>
        <li>{t("Pitch and dark/bright are separate dials. Keep the same note and change only the shape of the tube.")}</li>
      </ul>
      <figcaption aria-hidden="true">{t("An illustration, not a measurement.")}</figcaption>
    </figure>
  );
}
