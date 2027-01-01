import access from "@/locales/en/access.json";
import catalogue from "@/locales/en/catalogue.json";
import identity from "@/locales/en/identity.json";
import common from "@/locales/en/common.json";
import usage from "@/locales/en/usage.json";
import authoring from "@/locales/en/authoring.json";
import legal from "@/locales/en/legal.json";
import notifications from "@/locales/en/notifications.json";
import support from "@/locales/en/support.json";
import certificates from "@/locales/en/certificates.json";
import commerce from "@/locales/en/commerce.json";
import learn from "@/locales/en/learn.json";
import creator from "@/locales/en/creator.json";
import learner from "@/locales/en/learner.json";
import traffic from "@/locales/en/traffic.json";
import learning from "@/locales/en/learning.json";
import pages from "@/locales/en/pages.json";
import hi from "@/locales/hi/common.json";

const en = { ...common, ...catalogue, ...pages, ...access, ...identity, ...learning, ...authoring, ...usage, ...legal, ...notifications, ...support, ...traffic, ...certificates, ...commerce, ...learn, ...learner, ...creator };

export type Locale = "en" | "hi";
export type TextKey = keyof typeof en;

const texts: Record<Locale, Partial<Record<TextKey, string>>> = { en, hi };

/** Fills {name} placeholders. Falls back to English until a translation exists. */
export function t(key: TextKey, values: Record<string, string | number> = {}, locale: Locale = "en"): string {
  const text = texts[locale][key] ?? en[key];
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));
}
