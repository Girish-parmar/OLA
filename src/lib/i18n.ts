import en from "@/locales/en/common.json";
import hi from "@/locales/hi/common.json";

export type Locale = "en" | "hi";
export type TextKey = keyof typeof en;

const texts: Record<Locale, Partial<Record<TextKey, string>>> = { en, hi };

/** Falls back to English until a translation exists. */
export function t(key: TextKey, locale: Locale = "en"): string {
  return texts[locale][key] ?? en[key];
}
