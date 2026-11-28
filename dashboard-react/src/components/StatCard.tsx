import type { ReactNode } from "react";
import { FiMaximize2 } from "react-icons/fi";
import { type Zone, zoneOf, zoneColor, zoneName, fmt } from "../zones";
import { ZoneBar } from "./ZoneBar";
import type { MetricKey } from "../metrics";
import { useThemeColors } from "../theme/ThemeProvider";
import { t } from "../i18n";

interface Props {
  title: string;
  value: number | null | undefined;
  unit?: string;
  zones?: Zone[];
  lo?: number;
  hi?: number;
  sub?: ReactNode;
  // when set (only on bar cards), the card is clickable and opens the
  // reference modal for this metric.
  metricKey?: MetricKey;
  onExpand?: (key: MetricKey, rect: DOMRect) => void;
}

export function StatCard({
  title,
  value,
  unit = "",
  zones,
  lo,
  hi,
  sub,
  metricKey,
  onExpand,
}: Props) {
  const colors = useThemeColors();
  const z = zones ? zoneOf(zones, value) : null;
  const clickable = !!(metricKey && onExpand);
  const open = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!clickable) return;
    onExpand!(metricKey!, e.currentTarget.getBoundingClientRect());
  };
  return (
    <div
      className={`stat${clickable ? " is-clickable" : ""}`}
      onClick={open}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onExpand!(
                  metricKey!,
                  e.currentTarget.getBoundingClientRect(),
                );
              }
            }
          : undefined
      }
      aria-label={
        clickable ? t("Open {title} reference scale", { title }) : undefined
      }
      title={clickable ? t("tap to see how you compare to real voices 🔍") : undefined}
    >
      {clickable && (
        <span className="stat-expand" aria-hidden="true">
          <FiMaximize2 />
        </span>
      )}
      <div className="label">
        <span>{title}</span>
        {z && (
          <span className="pill" style={{ background: zoneColor(z.color, colors), color: colors.onZone }}>
            {zoneName(z)}
          </span>
        )}
      </div>
      <div className="value">
        {fmt(value)}
        <small> {unit}</small>
      </div>
      {zones && lo !== undefined && hi !== undefined && (
        <ZoneBar zones={zones} value={value} lo={lo} hi={hi} />
      )}
      <div className="sub">{sub}</div>
      {clickable && <span className="stat-tap">{t("tap to compare")}</span>}
    </div>
  );
}
