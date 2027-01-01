import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { getViewer } from "@/features/access/services/viewer";
import { DeviceList } from "@/features/identity/components/device-list";
import { listMyDevices } from "@/features/identity/services/devices";
import { PrivacySettings } from "@/features/legal/components/privacy-settings";
import { MessageSettings } from "@/features/notifications/components/message-settings";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("identity.settings"), robots: { index: false } };

export default async function SettingsPage() {
  const [devices, viewer] = await Promise.all([listMyDevices(), getViewer()]);
  if (!devices) return <StateMessage level="h1" title={t("access.signedOut.title")} body={t("access.signedOut.body")} action={<Button asChild><Link href="/sign-in">{t("nav.signIn")}</Link></Button>} />;
  return (
    <div className="mx-auto grid w-full max-w-md gap-6">
      <h1 className="text-3xl font-extrabold">{t("identity.settings")}</h1>
      <p><Link href="/two-step" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("identity.devices.twoStep")}</Link></p>
      {viewer?.rights.has("course.create") && <p><Link href="/creator/courses" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("authoring.title")}</Link></p>}
      {viewer?.rights.has("course.approve") && <p><Link href="/admin/courses" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("review.title")}</Link></p>}
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">{t("identity.devices.title")}</h2>
        <p className="text-muted">{t("identity.devices.body")}</p>
        <DeviceList devices={devices} />
      </section>
      <MessageSettings />
      <PrivacySettings />
    </div>
  );
}
