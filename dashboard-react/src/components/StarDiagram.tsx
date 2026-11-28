import type { Recording, ReferenceVoice } from "../types";
import { useThemeColors } from "../theme/ThemeProvider";
import { zoneColor } from "../zones";
import { availableRuns, recordingValues, starAxes, type StarValues } from "../lib/starAxes";
import { t } from "../i18n";
import "./StarDiagram.css";

const W = 380, H = 330, CX = 190, CY = 160, R = 100, LABEL_R = 116;
const ang = (i: number, n: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
const pt = (i: number, n: number, r: number): [number, number] => [CX + r * Math.cos(ang(i, n)), CY + r * Math.sin(ang(i, n))];
const pct = (v: number) => Math.round(v * 100);

export function StarDiagram({ rec, values, refs }: { rec?: Recording; values?: StarValues; refs: ReferenceVoice[] }) {
  const c = useThemeColors();
  const v = values ?? (rec ? recordingValues(rec) : null);
  if (!v) return null;
  const axes = starAxes(v, refs);
  const n = axes.length;
  const women = zoneColor("fem", c), men = zoneColor("masc", c);
  // missing take values sit at the centre (hollow marker), flagged in the label and the summary
  const take = axes.map((a, i) => pt(i, n, R * (a.value ?? 0)));
  const poly = (ps: [number, number][]) => ps.map((p) => p.join(",")).join(" ");
  // reference lines connect only consecutive available axes; a gap leaves the outline open
  const refRuns = (k: "women" | "men") => availableRuns(axes.map((a) => a[k]));
  const refPts = (k: "women" | "men", run: number[]) => poly(run.map((i) => pt(i, n, R * axes[i][k]!)));
  const hasRef = (k: "women" | "men") => axes.some((a) => a[k] != null);
  const missing = axes.filter((a) => a.value == null);

  const summary =
    t("Star diagram of 7 voice measures, 0 to 100, where 100 is the typically feminine or healthy end.") + " " +
    axes.map((a) => `${a.label}: ${a.value == null ? t("no data") : pct(a.value)}`).join(", ") + ".";

  return (
    <figure className="star" style={{ margin: "0 auto" }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        {[0, 0.5, 1].map((f) => (
          <polygon key={f} points={poly(axes.map((_, i) => pt(i, n, R * f)))} fill="none" stroke={c.line} strokeWidth={f === 1 ? 1.5 : 1} />
        ))}
        {axes.map((_, i) => (
          <line key={i} x1={CX} y1={CY} x2={pt(i, n, R)[0]} y2={pt(i, n, R)[1]} stroke={c.lineSoft} />
        ))}
        {[0, 0.5, 1].map((f) => (
          <text key={f} x={CX + 3} y={CY - R * f - 2} fontSize={9} fill={c.inkFaint}>{f}</text>
        ))}
        {(["women", "men"] as const).flatMap((k) => {
          const { runs, closed } = refRuns(k);
          const props = { fill: "none", stroke: k === "women" ? women : men, strokeWidth: 2, strokeDasharray: "5 4", strokeLinejoin: "round" as const };
          return runs.map((run, j) =>
            closed ? <polygon key={k + j} points={refPts(k, run)} {...props} /> : <polyline key={k + j} points={refPts(k, run)} {...props} />,
          );
        })}
        <polygon className="star-take" points={poly(take)} fill={c.accent} fillOpacity={0.3} stroke={c.accentEmphasis} strokeWidth={2.5} strokeLinejoin="round" />
        {axes.map((a, i) => (
          <circle key={a.id} cx={take[i][0]} cy={take[i][1]} r={3} fill={a.value == null ? c.card : c.accentEmphasis} stroke={c.accentEmphasis} />
        ))}
        {axes.map((a, i) => {
          const [x, y] = pt(i, n, LABEL_R);
          const cos = Math.cos(ang(i, n));
          const anchor = Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
          const dy = Math.sin(ang(i, n)) > 0.5 ? 10 : Math.sin(ang(i, n)) < -0.5 ? -2 : 4;
          return (
            <text key={a.id} x={x} y={y + dy} textAnchor={anchor} fontSize={11} fill={c.ink}>
              {a.label}
              {a.value == null && <tspan fill={c.inkSoft}> ({t("no data")})</tspan>}
            </text>
          );
        })}
        <text x={CX} y={CY - R - 30} textAnchor="middle" fontSize={9} fill={c.inkSoft} aria-hidden="true">
          {t("typically masculine end")} → {t("typically feminine end")}
        </text>
      </svg>
      <ul className="star-legend">
        <li><i style={{ borderColor: c.accentEmphasis }} />{t("this take")}</li>
        {hasRef("women") && <li><i className="dash" style={{ borderColor: women }} />{t("women's voices (mean)")}</li>}
        {hasRef("men") && <li><i className="dash" style={{ borderColor: men }} />{t("men's voices (mean)")}</li>}
      </ul>
      {missing.length > 0 && (
        <figcaption className="star-cap">{t("No data for: {names}", { names: missing.map((a) => a.label).join(", ") })}</figcaption>
      )}
      <figcaption className="star-cap">
        {t("A compass, not a verdict; reference polygons are approximate (21 sample voices)")}
      </figcaption>
    </figure>
  );
}
