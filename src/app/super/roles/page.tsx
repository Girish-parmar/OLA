import type { Metadata } from "next";
import { PeopleRoles } from "@/features/access/components/people-roles";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("access.people") };

export default function RolesPage() {
  return <div className="grid gap-6"><h1 className="text-3xl font-extrabold">{t("access.people")}</h1><PeopleRoles /></div>;
}
