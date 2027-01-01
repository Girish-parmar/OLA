import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { SiteShell } from "@/components/layout/site-shell";
import { Toaster } from "@/components/ui/toaster";
import { PolicyNotice } from "@/features/legal/components/policy-notice";
import { policiesToAccept } from "@/features/legal/services/policies";

export default async function BuyingLayout({ children }: { children: ReactNode }) {
  const signedIn = (await cookies()).getAll().some(({ name }) => name.includes("-auth-token"));
  // Nobody can buy before accepting, so the notice shows here too.
  const waiting = signedIn && (await headers()).get("x-site-closed") !== "yes" ? await policiesToAccept() : [];
  return (
    <SiteShell minimal>
      {waiting.length > 0 && <PolicyNotice policies={waiting} />}
      <div className="mx-auto w-full max-w-xl">{children}</div>
      <Toaster />
    </SiteShell>
  );
}
