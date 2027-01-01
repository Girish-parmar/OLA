"use client";

import { CourseReview } from "@/features/authoring/components/course-review";
import { Player } from "@/features/learning/components/player";

/** Joins two modules: authoring shows the course and learning plays its videos. */
export function Review(props: { versionId: string; canPublish: boolean }) {
  return <CourseReview {...props} player={(lesson) => <Player lessonId={lesson.id} title={lesson.title} />} />;
}
