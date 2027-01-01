import { z } from "zod";

export const POLICY_KINDS = ["terms", "privacy", "cookies", "refund", "creator_agreement", "copyright", "community"] as const;
export type PolicyKind = (typeof POLICY_KINDS)[number];
export type Policy = { id: string; kind: PolicyKind; version: number; effective_at: string; body: string; must_accept: boolean };

export const REPORT_CATEGORIES = ["intimate_imagery", "copyright", "impersonation", "unlawful_content", "court_order"] as const;
export const reportSchema = z.object({
  category: z.enum(REPORT_CATEGORIES, "legal.error.kind"),
  url: z.string().trim().max(2000, "report.error.url").pipe(z.url({ protocol: /^https?$/, error: "report.error.url" })),
  details: z.string().trim().min(20, "report.error.details").max(5000, "report.error.details"),
  name: z.string().trim().min(2, "report.error.name").max(120, "report.error.name"),
  email: z.string().trim().max(254, "report.error.email").pipe(z.email("report.error.email")),
});
export type ReportForm = z.input<typeof reportSchema>;
export const reportAnswerSchema = z.object({ reference: z.string(), dueAt: z.string() });

export const REQUEST_KINDS = ["access", "correct", "erase", "nominate"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export const needsDetails = (kind: string) => kind === "correct" || kind === "nominate";
export const requestSchema = z.object({ kind: z.enum(REQUEST_KINDS, "legal.error.kind"), details: z.string().trim().max(2000, "legal.error.details") })
  .refine(({ kind, details }) => details.length >= 10 || (details === "" && !needsDetails(kind)), { path: ["details"], message: "legal.error.details" });
export type RequestForm = z.input<typeof requestSchema>;
export type DataRequest = { id: string; kind: RequestKind; status: "received" | "in_progress" | "completed" | "rejected"; due_at: string };

export const CONSENT_PURPOSES = ["marketing_email"] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

/** Splits plain policy text into headings ("## ") and paragraphs. It is never treated as HTML. */
export function textBlocks(body: string): { heading: boolean; text: string }[] {
  return body.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean)
    .map((block) => (block.startsWith("## ") ? { heading: true, text: block.slice(3) } : { heading: false, text: block }));
}
