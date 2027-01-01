import Link from "next/link";
import { Button } from "@/components/ui/button";
import { MyTickets } from "@/features/support/components/my-tickets";
import { getSupportDetails } from "@/features/support/services/details";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../guard";

export const metadata = pageMetadata("/learn/support");

export default function SupportPage() {
  return <Guard path="/learn/support"><Support /></Guard>;
}

async function Support() {
  const { reopenDays } = await getSupportDetails();
  return (
    <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6">
      <h1 className="text-3xl font-extrabold">{t("support.title")}</h1>
      <p>{t("support.intro")}</p>
      <Button asChild className="justify-self-start"><Link href="/contact">{t("support.new")}</Link></Button>
      <MyTickets reopenDays={reopenDays} />
    </div>
  );
}
