"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { card } from "@/components/ui/staff-list";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useMyCourses } from "../hooks/use-my-learning";
import { type MyCourse, splitCourses } from "../schemas/my-learning";
import { ProgressBar } from "./progress-bar";

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const link = "inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4";

function CourseCard({ course, level: Heading, main }: { course: MyCourse; level: "h2" | "h3"; main?: boolean }) {
  const { access, lesson, percent } = course;
  const label = t(percent === 100 ? "learner.again" : course.started ? "learner.continue" : "learner.start");
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading className="min-w-0 text-lg font-semibold wrap-anywhere">{course.title}</Heading>
        {access !== "open" && <Badge tone="warning">{t(`learner.${access}`)}</Badge>}
      </div>
      {access === "open" ? <ProgressBar percent={percent} label={`${t("learn.progress")}: ${course.title}`} /> : <p className="text-muted">{t(`learner.${access}Body`)}</p>}
      {access === "open" && percent < 100 && lesson && <p className="text-sm wrap-anywhere">{t("learner.nextLesson", { lesson: lesson.title })}</p>}
      {access === "open" && course.endsAt && <p className="text-sm text-muted">{t("learner.until", { date: day.format(new Date(course.endsAt)) })}</p>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {access === "open" && lesson && <Button asChild variant={main ? "primary" : "secondary"}><Link href={`/learn/${course.slug}/${lesson.id}`} aria-label={`${label}: ${course.title}`}>{label}</Link></Button>}
        {access === "ended" && <Link href={`/courses/${course.slug}`} aria-label={`${t("learner.coursePage")}: ${course.title}`} className={link}>{t("learner.coursePage")}</Link>}
        {course.certificate && <Link href={`/learn/certificates/${course.certificate}`} aria-label={`${t("certificate.open")}: ${course.title}`} className={link}>{t("certificate.open")}</Link>}
      </div>
    </>
  );
}

/** Loading, error and "nothing yet" for both pages. */
function Courses({ children }: { children: (courses: MyCourse[]) => ReactNode }) {
  const query = useMyCourses();
  if (query.isError) return <StateMessage title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />;
  if (!query.data) return <p role="status">{t("ui.loading")}</p>;
  if (!query.data.length) return <StateMessage title={t("learner.none")} body={t("learner.noneBody")} action={<Button asChild><Link href="/courses">{t("cart.browse")}</Link></Button>} />;
  return children(query.data);
}

export function MyCourses() {
  return <Courses>{(courses) => <ul className="grid grid-cols-1 gap-3">{courses.map((course) => <li key={course.id} className={card}><CourseCard course={course} level="h2" /></li>)}</ul>}</Courses>;
}

export function LearnerHome() {
  return (
    <Courses>
      {(courses) => {
        const { first, others } = splitCourses(courses);
        return (
          <>
            {first && (
              <section aria-labelledby="go-on" className="grid grid-cols-1 gap-3">
                <h2 id="go-on" className="text-xl font-bold">{t("learner.goOn")}</h2>
                <div className={card}><CourseCard course={first} level="h3" main /></div>
              </section>
            )}
            {others.length > 0 && (
              <section aria-labelledby="others" className="grid grid-cols-1 gap-3">
                <h2 id="others" className="text-xl font-bold">{t("learner.others")}</h2>
                <ul className="grid grid-cols-1 gap-3">{others.map((course) => <li key={course.id} className={card}><CourseCard course={course} level="h3" /></li>)}</ul>
              </section>
            )}
            <p><Link href="/learn/courses" className={link}>{t("learner.allCourses")}</Link></p>
          </>
        );
      }}
    </Courses>
  );
}
