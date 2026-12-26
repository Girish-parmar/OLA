import { t } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import type { CourseCard, LANGUAGES } from "../schemas/catalogue";

export const priceLabel = (paise: number) => (paise === 0 ? t("catalogue.price.free") : formatPaise(paise));
export const levelLabel = (level: CourseCard["level"]) => t(`catalogue.level.${level}`);
export const accessLabel = (days: number | null) => (days === null ? t("course.access.lifetime") : t("course.access.days", { days }));

export function languageLabel(language: string): string {
  const known = (code: string): code is (typeof LANGUAGES)[number] => code === "en" || code === "hi";
  return known(language) ? t(`catalogue.language.${language}`) : (new Intl.DisplayNames("en", { type: "language" }).of(language) ?? language);
}
