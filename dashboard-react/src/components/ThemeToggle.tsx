import { FiMoon, FiSun } from "react-icons/fi";
import { useTheme } from "../theme/ThemeProvider";
import { isDarkTheme } from "../theme/themes";
import { t } from "../i18n";

// Flips between the user's chosen light and dark favorites. It never cycles
// all eight — that's what the picker in Settings is for.
export function ThemeToggle() {
  const { resolved, toggle } = useTheme();
  const dark = isDarkTheme(resolved);
  const label = dark ? t("switch to light theme") : t("switch to dark theme");
  return (
    <button className="theme-toggle" onClick={toggle} title={label} aria-label={label}>
      {dark ? <FiSun /> : <FiMoon />}
    </button>
  );
}
