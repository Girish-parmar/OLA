import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { SiteShell } from "@/components/layout/site-shell";
import { Toaster } from "@/components/ui/toaster";
import { PolicyNotice } from "@/features/legal/components/policy-notice";
import { policiesToAccept } from "@/features/legal/services/policies";
import { MessagesLink } from "@/features/notifications/components/messages-link";
import { AccountLinks } from "@/features/identity/components/sign-out-button";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  // Only chooses what the header shows. Rights are always checked by the database.
  const signedIn = (await cookies()).getAll().some(({ name }) => name.includes("-auth-token"));
  // Accepting is not possible while the site is closed, so nobody is asked then.
  const waiting = signedIn && (await headers()).get("x-site-closed") !== "yes" ? await policiesToAccept() : [];
  return (
    <SiteShell account={signedIn ? <AccountLinks messages={<MessagesLink />} /> : undefined}>
      {waiting.length > 0 && <PolicyNotice policies={waiting} />}
      {children}
      <Toaster />
    </SiteShell>
  );
}
