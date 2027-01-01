"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StaffList } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { withNext } from "@/lib/routes";
import { useSetWish, useWish, useWishes } from "../hooks/use-my-learning";

const failed = (error: Error) => { toast.error(error.message); };

export function Wishlist() {
  const change = useSetWish();
  return (
    <StaffList query={useWishes()} empty={t("wishlist.empty")}>
      {({ courseId, course }) => (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {course ? <h2><Link href={`/courses/${course.slug}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 wrap-anywhere">{course.title}</Link></h2> : <h2 className="font-semibold">{t("wishlist.gone")}</h2>}
            {course && <p>{course.pricePaise ? formatPaise(course.pricePaise) : t("checkout.free")}</p>}
          </div>
          <Button variant="secondary" disabled={change.isPending} aria-label={`${t("wishlist.remove")}: ${course?.title ?? t("wishlist.gone")}`} onClick={() => change.mutate({ courseId, on: false }, { onError: failed })}>{t("wishlist.remove")}</Button>
        </div>
      )}
    </StaffList>
  );
}

/** On the course page. A visitor is asked to sign in, and comes back to the course. */
export function WishButton({ slug }: { slug: string }) {
  const wish = useWish(slug);
  const change = useSetWish();
  const router = useRouter();
  const on = wish.data?.on === true;
  const press = () => {
    if (wish.data) change.mutate({ courseId: wish.data.courseId, on: !on }, { onError: failed });
    else router.push(withNext("/sign-in", `/courses/${slug}`));
  };
  return <Button variant="secondary" className="justify-self-start" disabled={wish.isPending || wish.isError || change.isPending} onClick={press}><Heart aria-hidden className={`size-5 ${on ? "fill-current" : ""}`} />{t(on ? "wishlist.saved" : "wishlist.save")}</Button>;
}
