"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { useCart } from "../hooks/use-cart";
import { MAX_CART } from "../schemas/commerce";

export function BuyButton({ slug, free, open }: { slug: string; free: boolean; open: boolean }) {
  const { slugs, add } = useCart();
  const router = useRouter();
  const label = t(free ? "course.enrolFree" : "course.buy");
  if (!open) return <Button disabled aria-describedby="enrolment-note">{label}</Button>;
  if (slugs.includes(slug)) return <Button asChild><Link href="/cart">{t("cart.open")}</Link></Button>;
  return <Button aria-describedby="enrolment-note" onClick={() => { if (add(slug)) router.push("/cart"); else toast.error(t("cart.full", { max: MAX_CART })); }}>{label}</Button>;
}
