"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { card } from "@/components/ui/staff-list";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useCreatorHome } from "../hooks/use-creator";

const number = new Intl.NumberFormat("en-IN");
const percent = (value: number | null) => (value === null ? t("creatorHome.none") : `${value}%`);
const rating = (value: number | null) => (value === null ? t("creatorHome.none") : value.toFixed(1));

/** `questions` comes from the page, because the learning module owns them. */
export function CreatorHome({ questions }: { questions: ReactNode }) {
  const home = useCreatorHome();
  if (home.isError) return <StateMessage title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void home.refetch()}>{t("error.server.action")}</Button>} />;
  if (!home.data) return <p role="status">{t("ui.loading")}</p>;
  const { learners, completion, reviews, sentBack, courses } = home.data;
  if (!courses.length) return <StateMessage title={t("creatorHome.noCourses")} body={t("creatorHome.noCoursesBody")} action={<Button asChild><Link href="/creator/courses">{t("authoring.title")}</Link></Button>} />;
  return (
    <>
      {sentBack.length > 0 && (
        <section aria-labelledby="sent-back" className="grid grid-cols-1 gap-2 rounded-card border border-warning bg-surface p-4">
          <h2 id="sent-back" className="text-xl font-bold">{t("creatorHome.sentBack")}</h2>
          <p>{t("creatorHome.sentBackBody")}</p>
          <ul>{sentBack.map(({ id, title }) => <li key={id}><Link href={`/creator/courses/${id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 wrap-anywhere">{title}</Link></li>)}</ul>
        </section>
      )}
      <section aria-labelledby="numbers" className="grid grid-cols-1 gap-3">
        <h2 id="numbers" className="text-xl font-bold">{t("creatorHome.numbers")}</h2>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Figure name={t("creatorHome.learners")} value={number.format(learners)} />
          <Figure name={t("creatorHome.completion")} value={percent(completion)} />
          <Figure name={t("creatorHome.rating")} value={rating(home.data.rating)} note={reviews === 0 ? t("creatorHome.noReviews") : reviews === 1 ? t("creatorHome.review") : t("creatorHome.reviews", { count: reviews })} />
        </dl>
      </section>
      {questions}
      <section aria-labelledby="courses" className="grid grid-cols-1 gap-3">
        <h2 id="courses" className="text-xl font-bold">{t("creatorHome.courses")}</h2>
        <ul className="grid grid-cols-1 gap-3">
          {courses.map((course) => (
            <li key={course.id} className={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="min-w-0"><Link href={`/creator/courses/${course.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 wrap-anywhere">{course.title}</Link></h3>
                {!course.public && <Badge>{t("creatorHome.notPublic")}</Badge>}
              </div>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-3">
                <Fact name={t("creatorHome.learners")} value={number.format(course.learners)} />
                <Fact name={t("creatorHome.completion")} value={percent(course.completion)} />
                <Fact name={t("creatorHome.rating")} value={rating(course.rating)} />
              </dl>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

const Figure = ({ name, value, note }: { name: string; value: string; note?: string }) => (
  <div className={card}>
    <dt className="text-sm text-muted">{name}</dt>
    <dd><span className="font-heading text-3xl font-extrabold">{value}</span>{note && <span className="block text-sm text-muted">{note}</span>}</dd>
  </div>
);
const Fact = ({ name, value }: { name: string; value: string }) => <div className="flex justify-between gap-2 sm:grid sm:justify-start sm:gap-0"><dt className="text-sm text-muted">{name}</dt><dd className="font-semibold">{value}</dd></div>;
