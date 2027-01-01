"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { t, type TextKey } from "@/lib/i18n";
import type { TextForm as Values } from "../schemas/learning";

type Props = { schema: z.ZodType<Values, Values>; label: string; button: string; pending: boolean; error: Error | null; onSend: (body: string, clear: () => void) => void };
/** One text and one button: notes, questions and answers. */
export function TextForm({ schema, label, button, pending, error, onSend }: Props) {
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { body: "" } });
  return (
    <form noValidate onSubmit={handleSubmit(({ body }) => onSend(body, () => reset()))} className="grid justify-items-start gap-2 *:first:w-full">
      <Textarea rows={3} required maxLength={2000} label={label} error={errors.body?.message ? t(errors.body.message as TextKey) : undefined} {...register("body")} />
      {error && <p role="alert" className="text-danger">{error.message}</p>}
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? t("ui.saving") : button}</Button>
    </form>
  );
}
