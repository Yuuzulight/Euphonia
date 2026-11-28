import { t } from "../i18n";
// The eight theme ids, split by family. "auto" mode swaps between the user's
// chosen favorite in each family, which is why the split lives here rather
// than being inferred from the css.
export type ThemeId =
  | "blossom"
  | "paper"
  | "light-mint"
  | "dusk-plum"
  | "dark-mint"
  | "midnight"
  | "cocoa"
  | "amber-night";

export const LIGHT_THEMES: ThemeId[] = ["blossom", "paper", "light-mint"];
export const DARK_THEMES: ThemeId[] = [
  "dusk-plum",
  "dark-mint",
  "midnight",
  "cocoa",
  "amber-night",
];

export const THEME_NAMES: Record<ThemeId, string> = {
  blossom: t("blossom"),
  paper: t("paper"),
  "light-mint": t("light mint"),
  "dusk-plum": t("dusk plum"),
  "dark-mint": t("dark mint"),
  midnight: t("midnight"),
  cocoa: t("cocoa"),
  "amber-night": t("amber night"),
};

export function isDarkTheme(id: ThemeId): boolean {
  return DARK_THEMES.includes(id);
}
