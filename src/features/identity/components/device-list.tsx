"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { useRevokeSessions } from "../hooks/use-identity";
import type { Device } from "../schemas/identity";

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export function DeviceList({ devices }: { devices: Device[] }) {
  const revoke = useRevokeSessions();
  const router = useRouter();
  const signOut = (target: { deviceId: string } | { all: true }) =>
    revoke.mutate(target, {
      onSuccess: () => {
        if ("all" in target) router.replace("/");
        else toast.success(t("identity.devices.done"));
        router.refresh();
      },
      onError: (error) => { toast.error(error.message); router.refresh(); },
    });
  return (
    <div className="grid gap-4">
      <ul className="grid gap-2">
        {devices.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface p-4">
            <span className="grid">
              <strong>{item.label}</strong>
              <span className="text-sm text-muted">{item.current ? t("identity.devices.current") : t("identity.devices.lastUsed", { time: when.format(new Date(item.last_seen_at)) })}</span>
            </span>
            {!item.current && (
              <Button variant="secondary" disabled={revoke.isPending} aria-label={t("identity.devices.signOutNamed", { name: item.label })} onClick={() => signOut({ deviceId: item.id })}>
                {t("identity.devices.signOut")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button variant="danger" className="justify-self-start" disabled={revoke.isPending} onClick={() => signOut({ all: true })}>{t("identity.devices.all")}</Button>
    </div>
  );
}
