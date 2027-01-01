import { randomUUID } from "node:crypto";
import { admin } from "./local";
import { acceptPolicies } from "./payment-fixtures";
import { videoLesson } from "./video-fixtures";

/** A free, public course with a video of `length` seconds and a reading lesson. */
export async function smallCourse(creator: string, length = 60) {
  const course = await videoLesson(creator, { published: true, article: true });
  const { error } = await admin.from("video_assets").insert({ lesson_id: course.lessonId, provider_id: randomUUID(), status: "ready", size_bytes: 10, duration_s: length, created_by: creator });
  if (error) throw new Error(error.message);
  return course;
}
export async function enrol(user: string, courseId: string) {
  await acceptPolicies(user);
  const { error } = await admin.rpc("create_order", { p_user: user, p_courses: [courseId], p_seen_total: 0, p_billing: null, p_ip: null, p_request_id: null });
  if (error) throw new Error(error.message);
}
