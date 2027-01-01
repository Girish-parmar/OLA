"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { StaffList, when } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { useCreatorHome, useStudents } from "../hooks/use-creator";
import { STUDENTS_PAGE } from "../schemas/creator";

export function Students() {
  const [course, setCourse] = useState("");
  const [page, setPage] = useState(1);
  const courses = useCreatorHome().data?.courses ?? [];
  const students = useStudents(course, page);
  const pages = Math.ceil((students.data?.total ?? 0) / STUDENTS_PAGE);
  // The list shows one page, so it must not add "there are more" itself.
  const query = { ...students, data: students.data && { ...students.data, total: students.data.rows.length } } as typeof students;
  return (
    <>
      <div className="max-w-sm">
        <Select label={t("students.course")} value={course} onChange={(event) => { setCourse(event.target.value); setPage(1); }}>
          <option value="">{t("students.all")}</option>
          {courses.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </Select>
      </div>
      <StaffList query={query} empty={t("students.empty")}>
        {({ name, course: title, joinedAt, lastAt, percent, ended }) => (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="min-w-0 font-semibold wrap-anywhere">{name}</h2>
              {ended && <Badge>{t("students.ended")}</Badge>}
            </div>
            <p className="wrap-anywhere">{title} · {t("learn.percent", { percent })}</p>
            <p className="text-sm text-muted">{t("students.joined", { when: when(joinedAt) })} · {lastAt ? t("students.last", { when: when(lastAt) }) : t("students.never")}</p>
          </>
        )}
      </StaffList>
      {pages > 1 && (
        <nav aria-label={t("ui.pagination")} className="flex flex-wrap items-center justify-between gap-4">
          <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>{t("ui.previous")}</Button>
          <p className="text-muted">{t("ui.pageOf", { page, pages })}</p>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t("ui.next")}</Button>
        </nav>
      )}
    </>
  );
}
