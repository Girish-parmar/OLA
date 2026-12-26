import Link from "next/link";
import { t } from "@/lib/i18n";

export default function NotFound() {
  return (
    <main>
      <h1>{t("error.notFound.title")}</h1>
      <Link href="/">{t("error.notFound.home")}</Link>
    </main>
  );
}
