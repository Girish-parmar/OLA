"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { useCartCourses } from "../hooks/use-cart";

export function Cart() {
  const { query, courses, slugs, remove, totalPaise } = useCartCourses();
  if (query.isError) return <StateMessage title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />;
  if (!courses) return <p role="status">{t("ui.loading")}</p>;
  const gone = slugs.filter((slug) => !courses.some((course) => course.slug === slug));
  if (!slugs.length) return <StateMessage title={t("cart.empty")} body={t("cart.emptyBody")} action={<Button asChild><Link href="/courses">{t("cart.browse")}</Link></Button>} />;
  return (
    <div className="grid grid-cols-1 gap-6">
      {gone.length > 0 && (
        <div role="alert" className="grid justify-items-start gap-2 rounded-card border border-line bg-surface p-4">
          <p>{t("cart.gone", { count: gone.length })}</p>
          <Button variant="secondary" onClick={() => remove(gone)}>{t("cart.removeGone")}</Button>
        </div>
      )}
      {courses.length > 0 && (
        <>
          <ul className="grid grid-cols-1 gap-3">
            {courses.map((course) => (
              <li key={course.slug} className="grid grid-cols-1 gap-1 rounded-card border border-line bg-surface p-4">
                <h2 className="font-semibold wrap-anywhere"><Link href={`/courses/${course.slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{course.title}</Link></h2>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-heading text-xl font-bold">{course.pricePaise ? formatPaise(course.pricePaise) : t("checkout.free")}</p>
                  <Button variant="quiet" aria-label={t("cart.removeName", { title: course.title })} onClick={() => remove([course.slug])}>{t("cart.remove")}</Button>
                </div>
              </li>
            ))}
          </ul>
          <Total paise={totalPaise} />
          {gone.length === 0 && <Button asChild><Link href="/checkout">{t("cart.checkout")}</Link></Button>}
        </>
      )}
    </div>
  );
}

export function Total({ paise }: { paise: number }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-4">
      <p className="font-semibold">{t("checkout.total")} {paise > 0 && <span className="font-normal text-muted">({t("course.gst")})</span>}</p>
      <p className="font-heading text-2xl font-extrabold">{paise ? formatPaise(paise) : t("checkout.free")}</p>
    </div>
  );
}
