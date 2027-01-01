import { TwoStep } from "@/features/identity/components/two-step";
import { pageMetadata } from "@/lib/page-metadata";
import { safeNext } from "@/lib/routes";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/two-step");

export default async function TwoStepPage({ searchParams }: PageProps<"/two-step">) {
  return <Guard path="/two-step"><TwoStep next={safeNext((await searchParams).next)} /></Guard>;
}
