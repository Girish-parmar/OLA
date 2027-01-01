import Link from "next/link";
import { getViewer } from "@/features/access/services/viewer";
import { DeviceList } from "@/features/identity/components/device-list";
import { listMyDevices } from "@/features/identity/services/devices";
import { PrivacySettings } from "@/features/legal/components/privacy-settings";
import { MessageSettings } from "@/features/notifications/components/message-settings";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../guard";

export const metadata = pageMetadata("/learn/settings");

export default function SettingsPage() {
  return <Guard path="/learn/settings"><Settings /></Guard>;
}

async function Settings() {
  const [devices, viewer] = await Promise.all([listMyDevices(), getViewer()]);
  if (!devices) return null;
  return (
    <div className="mx-auto grid w-full max-w-md gap-6">
      <h1 className="text-3xl font-extrabold">{t("identity.settings")}</h1>
      <p><Link href="/learn/orders" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("orders.title")}</Link></p>
      <p><Link href="/learn/certificates" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("certificate.mine")}</Link></p>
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
