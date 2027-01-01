"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { t } from "@/lib/i18n";
import { useUnread } from "../hooks/use-messages";

/** A bell on narrow screens, where five words do not fit. */
export function MessagesLink() {
  const { data: count = 0 } = useUnread();
  return (
    <Link href="/learn/notifications" className="inline-flex min-h-11 min-w-6 items-center gap-1 font-semibold underline-offset-4 hover:underline">
      <Bell aria-hidden="true" className="size-5 md:hidden" />
      <span className="sr-only md:not-sr-only">{t("messages.title")}</span>
      {count > 0 && <span className="rounded-full bg-primary px-1.5 text-sm text-on-primary"><span aria-hidden="true">{count > 9 ? "9+" : count}</span><span className="sr-only">{t("messages.unread", { count })}</span></span>}
    </Link>
  );
}
