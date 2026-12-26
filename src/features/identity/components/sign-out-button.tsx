"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { useSignOut } from "../hooks/use-identity";

export function SignOutButton() {
  const signOut = useSignOut();
  const router = useRouter();
  return (
    <button
      type="button" disabled={signOut.isPending}
      className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
      onClick={() => signOut.mutate(undefined, { onSuccess: () => { router.replace("/"); router.refresh(); }, onError: (error) => { toast.error(error.message); } })}
    >
      {t("identity.signOut")}
    </button>
  );
}
