import type { DrillState, DrillStep } from "../lessons/drillRunner";
import { t } from "../i18n";
import "./DrillPanel.css";

export function DrillPanel(props: {
  steps: DrillStep[];
  rounds: number;
  state: DrillState;
  calibrated: boolean;
  onRestart: () => void;
}) {
  const { steps, rounds, state, calibrated, onRestart } = props;
  const cur = steps[state.step];
  const pct = Math.min(100, Math.round((state.heldMs / cur.holdMs) * 100));
  return (
    <div className="drill">
      {state.done ? (
        <>
          <p className="drill-done" role="status">{t("Nicely done. Rest your voice for a moment.")}</p>
          <button type="button" className="lesson-btn" onClick={onRestart}>{t("Restart")}</button>
        </>
      ) : (
        <>
          <p className="drill-instr" role="status" aria-live="polite">{cur.instruction}</p>
          <div className="drill-meta">
            {steps.length > 1 && (
              <ol className="drill-steps" aria-label={t("Steps")}>
                {steps.map((_, i) => (
                  <li key={i} className={i === state.step ? "on" : ""} aria-current={i === state.step ? "step" : undefined}>
                    {i + 1}
                  </li>
                ))}
              </ol>
            )}
            <span>{t("Round {n} of {total}", { n: state.round + 1, total: rounds })}</span>
          </div>
          <div className="drill-bar" role="progressbar" aria-label={t("Hold progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <i style={{ width: `${pct}%` }} />
          </div>
        </>
      )}
      {!calibrated && steps.some((s) => s.xBand) && (
        <p className="cap">{t("The dark and bright positions are rough until you calibrate.")}</p>
      )}
    </div>
  );
}
