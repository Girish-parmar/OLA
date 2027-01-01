"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import { t, type TextKey } from "@/lib/i18n";
import { useSubmitReview } from "../hooks/use-learning";
import { type LearningState, reviewForm } from "../schemas/learning";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);

export function ReviewForm({ slug, state }: { slug: string; state: LearningState }) {
  const submit = useSubmitReview(slug);
  const { register, handleSubmit, formState: { errors } } = useForm<z.input<typeof reviewForm>, unknown, z.output<typeof reviewForm>>({
    resolver: zodResolver(reviewForm), defaultValues: { rating: String(state.review?.rating ?? ""), body: state.review?.body ?? "" },
  });
  return (
    <section className="grid grid-cols-1 gap-4 rounded-card border border-line bg-surface p-4">
      <h2 className="text-xl font-bold">{t(state.review ? "learn.review.change" : "learn.review.title")}</h2>
      {state.percent < 30 ? <p>{t("learn.review.early")}</p> : (
        <form noValidate onSubmit={handleSubmit(({ rating, body }) => submit.mutate({ courseId: state.courseId, rating, body: body || null }, { onSuccess: () => toast.success(t(state.review?.hidden ? "staff.saved" : "learn.review.saved")) }))} className="grid grid-cols-1 gap-4">
          <p className="text-sm text-muted">{t(state.review?.hidden ? "learn.review.hidden" : "learn.review.public")}</p>
          <Select required label={t("learn.review.rating")} error={message(errors.rating)} {...register("rating")}>
            <option value="">{t("learn.review.choose")}</option>
            {[5, 4, 3, 2, 1].map((stars) => <option key={stars} value={stars}>{t("learn.review.stars", { stars })}</option>)}
          </Select>
          <Textarea rows={4} maxLength={2000} label={t("learn.review.body")} error={message(errors.body)} {...register("body")} />
          {submit.error && <p role="alert" className="text-danger">{submit.error.message}</p>}
          <Button type="submit" disabled={submit.isPending}>{submit.isPending ? t("ui.saving") : t("learn.review.send")}</Button>
        </form>
      )}
    </section>
  );
}
