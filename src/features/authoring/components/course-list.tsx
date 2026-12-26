"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useCreateCourse, useMyCourses } from "../hooks/use-courses";

export function CourseList() {
  const courses = useMyCourses();
  const create = useCreateCourse();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function start(event: FormEvent) {
    event.preventDefault();
    if (title.trim().length < 2) return setError(t("builder.problem.title"));
    setBusy(true);
    try {
      const id = await create({ title, subtitle: "", description: "", categoryId: "", level: "all_levels", language: "en", outcomes: "", prerequisites: "", price: "", validity: "", sections: [] });
      router.push(`/creator/courses/${id}`);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      <form onSubmit={(event) => void start(event)} className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1"><Input label={t("builder.new")} value={title} maxLength={120} error={error || undefined} onChange={(event) => { setTitle(event.target.value); setError(""); }} /></div>
        <Button type="submit" disabled={busy}>{t("builder.create")}</Button>
      </form>
      {courses.isError && <StateMessage title={t("authoring.failed")} body={t("error.server.body")} action={<Button onClick={() => void courses.refetch()}>{t("error.server.action")}</Button>} />}
      {!courses.data && !courses.isError && <p role="status">{t("ui.loading")}</p>}
      {courses.data && !courses.data.length && <StateMessage title={t("authoring.empty.title")} body={t("authoring.empty.body")} />}
      {courses.data && courses.data.length > 0 && (
        <ul className="grid gap-3">
          {courses.data.map((course) => (
            <li key={course.id} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface p-4">
              <Link href={`/creator/courses/${course.id}`} className="inline-flex min-h-11 min-w-0 items-center font-bold text-primary underline underline-offset-4 wrap-anywhere">{course.title}</Link>
              <Badge>{t(`builder.status.${course.status}`)}</Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
