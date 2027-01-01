import { SignInForm } from "@/features/identity/components/forms";
import { pageMetadata } from "@/lib/page-metadata";
import { safeNext } from "@/lib/routes";

export const metadata = pageMetadata("/sign-in");

export default async function Page({ searchParams }: PageProps<"/sign-in">) {
  return <SignInForm next={safeNext((await searchParams).next)} />;
}
