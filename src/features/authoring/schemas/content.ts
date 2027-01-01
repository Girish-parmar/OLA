import type { Database } from "@/lib/database.types";

export const TOPICS = ["none", "finance", "health", "law"] as const;
export type Topic = (typeof TOPICS)[number];
export type Rule = Database["public"]["Enums"]["content_rule"];
export type ContentCheck = { rule: Rule; result: Database["public"]["Enums"]["content_result"]; reviewer: string | null };

/** What the creator answers when sending a course. Empty means not answered yet. */
export type Answers = { topic: Topic | ""; usesAi: "yes" | "no" | ""; prices: "yes" | "no" | ""; priceDataUntil: string; rights: boolean; claims: boolean };
export const NO_ANSWERS: Answers = { topic: "", usesAi: "", prices: "", priceDataUntil: "", rights: false, claims: false };
export type Declarations = { topic: Topic; usesAi: boolean; priceDataUntil: string | null; copyrightDeclared: true; claimsDeclared: true };

/** Null until every question has an answer. The server decides whether the answers are allowed. */
export function toDeclarations({ topic, usesAi, prices, priceDataUntil, rights, claims }: Answers): Declarations | null {
  if (!topic || !usesAi || !rights || !claims) return null;
  const finance = topic === "finance";
  if (finance && (!prices || (prices === "yes" && !priceDataUntil))) return null;
  return { topic, usesAi: usesAi === "yes", priceDataUntil: finance && prices === "yes" ? priceDataUntil : null, copyrightDeclared: true, claimsDeclared: true };
}

const CLAIMS = /\bguarante\w*|\b100\s?%|\brisk[- ]free\b|\bassured\b|\bsure[- ]?shot\b|\bdouble your\b|\b(?:buy|sell) (?:now|calls?)\b|\bstop[- ]?loss\b|\btarget price\b|\blast chance\b|\bonly today\b|\btoday only\b|\blimited (?:time|seats)\b|\bseats left\b|\btestimonials?\b|\b(?:government|govt|ugc|aicte|sebi|university)[- ](?:approved|recogni[sz]ed|registered|certified)\b/gi;
const TOPIC_WORDS = /\b(?:stocks?|share market|trading|invest(?:ing|ments?)?|mutual funds?|crypto\w*|diabetes|weight loss|medicines?|treatments?|cures?|lawyers?|legal advice|taxes)\b/gi;

/** Words a reviewer should look at twice, each once, with where it was found. It only helps; it decides nothing. */
export function wordsToCheck(texts: { place: string; text: string | null }[], topic: Topic): { word: string; place: string }[] {
  const found = new Map<string, { word: string; place: string }>();
  for (const { place, text } of texts) {
    const matches = [...(text ?? "").matchAll(CLAIMS), ...(topic === "none" ? (text ?? "").matchAll(TOPIC_WORDS) : [])];
    for (const [word] of matches) found.set(`${word.toLowerCase()} ${place}`, { word: word.toLowerCase(), place });
  }
  return [...found.values()];
}
