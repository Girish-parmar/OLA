import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Examples } from "./examples";

export const metadata: Metadata = { title: "Design system", robots: { index: false } };

/** For reviewers and tests only. Answers 404 unless DESIGN_PREVIEW=1 is set on the server. */
export default async function DesignSystemPage() {
  await connection();
  if (process.env.DESIGN_PREVIEW !== "1") notFound();
  return <Examples />;
}
