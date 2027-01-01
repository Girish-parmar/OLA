import { PeopleRoles } from "@/features/access/components/people-roles";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/super/roles");

export default function RolesPage() {
  return <Guard path="/super/roles"><div className="grid gap-6"><h1 className="text-3xl font-extrabold">{t("access.people")}</h1><PeopleRoles /></div></Guard>;
}
