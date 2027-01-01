import { CreatorAddress } from "@/features/identity/components/creator-address";
import { NameForm } from "@/features/identity/components/name-form";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/creator/profile");

export default function CreatorProfilePage() {
  return (
    <Guard path="/creator/profile">
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("creatorProfile.title")}</h1>
        <NameForm hint={t("creatorProfile.nameHint")} />
        <CreatorAddress />
      </div>
    </Guard>
  );
}
