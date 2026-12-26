import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { SiteShell } from "@/components/layout/site-shell";
import { Toaster } from "@/components/ui/toaster";
import { SignOutButton } from "@/features/identity/components/sign-out-button";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  // Only chooses what the header shows. Rights are always checked by the database.
  const signedIn = (await cookies()).getAll().some(({ name }) => name.includes("-auth-token"));
  return (
    <SiteShell account={signedIn ? <SignOutButton /> : undefined}>
      {children}
      <Toaster />
    </SiteShell>
  );
}
