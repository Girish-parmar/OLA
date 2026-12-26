import Link from "next/link";
import { t } from "@/lib/i18n";
import { Button } from "./button";

export function Pagination({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={t("ui.pagination")} className="flex flex-wrap items-center justify-between gap-4">
      {page > 1 ? <Button asChild variant="secondary"><Link rel="prev" href={hrefFor(page - 1)}>{t("ui.previous")}</Link></Button> : <span />}
      <p className="text-muted">{t("ui.pageOf", { page, pages })}</p>
      {page < pages ? <Button asChild variant="secondary"><Link rel="next" href={hrefFor(page + 1)}>{t("ui.next")}</Link></Button> : <span />}
    </nav>
  );
}
