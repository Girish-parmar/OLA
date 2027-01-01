import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Examples } from "./examples";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/design-system");

/** For reviewers and tests only. Answers 404 unless DESIGN_PREVIEW=1 is set on the server. */
export default async function DesignSystemPage() {
  await connection();
  if (process.env.DESIGN_PREVIEW !== "1") notFound();
  return <Examples />;
}
