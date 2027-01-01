import { randomUUID } from "node:crypto";
import type { VideoHost } from "../../supabase/functions/_shared/video.ts";
import { admin } from "./local";

/** Stands in for Bunny. No request leaves this machine. */
export function fakeHost() {
  const host = {
    made: [] as string[],
    next: { status: "processing", durationS: null } as Awaited<ReturnType<VideoHost["state"]>>,
    async create() { const id = randomUUID(); host.made.push(id); return id; },
    async state() { return host.next; },
    async uploadTarget(videoId: string) { return { endpoint: "https://video.example.test/tus", headers: { VideoId: videoId } }; },
    bytes: null as number | null,
    async delivered() { return host.bytes; },
    async playbackUrl(videoId: string, expires: number) { return `https://player.mediadelivery.net/embed/1/${videoId}?token=test&expires=${expires}`; },
  };
  return host satisfies VideoHost & Record<string, unknown>;
}

const SEED_ADMIN = "00000000-0000-4000-8000-000000000002";
async function write(query: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await query;
  if (error) throw new Error(error.message);
}
/** Approves a submitted version as the sample admin, signing every content check. */
export const approve = (version: string) => write(admin.rpc("decide_course", {
  p_user: SEED_ADMIN, p_version: version, p_decision: "approved", p_checklist: { quality: true, copyright: true, pricing: true },
  p_checks: { topic: true, ai_label: true, claims: true, recognition: true, testimonials: true }, p_comments: [], p_ip: null, p_request_id: null,
}));

/** A made-up course with one video lesson, and a reading lesson if asked for. `remove` deletes it again. */
export async function videoLesson(creator: string, options: { published?: boolean; preview?: boolean; article?: boolean } = {}) {
  const slug = `video-test-${randomUUID().slice(0, 8)}`;
  async function add(table: string, row: Record<string, unknown>): Promise<string> {
    const { data, error } = await admin.from(table).insert(row).select("id").single();
    if (error) throw new Error(`${table}: ${error.message}`);
    return data.id as string;
  }
  const run = async (name: string, input: object) => {
    const { data, error } = await admin.rpc(name, { ...input, p_ip: null, p_request_id: null });
    if (error) throw new Error(`${name}: ${error.message}`);
    return data;
  };
  let course: string;
  let lesson: string;
  if (options.published) {
    // Through the real review steps, because nothing else can make a course public. An article
    // needs no upload to be submitted; afterwards it becomes the video lesson the test wants.
    const category = (await admin.from("categories").select("id").limit(1).single()).data!.id as string;
    const made = await run("save_course_draft", { p_user: creator, p_course: null, p_data: {
      title: "Video test course", categoryId: category, level: "all_levels", language: "en", outcomes: [], prerequisites: [], pricePaise: 0, validityDays: null,
      sections: [{ title: "Start", lessons: [{ title: "Welcome", type: "article", isPreview: options.preview ?? false, required: true, body: "Text" }, ...(options.article ? [{ title: "Reading", type: "article", isPreview: false, required: true, body: "Two fonts are enough." }] : [])] }],
    } }) as { courseId: string; versionId: string; sections: { lessons: { id: string }[] }[] };
    course = made.courseId;
    lesson = made.sections[0]!.lessons[0]!.id;
    await write(admin.from("courses").update({ slug }).eq("id", course));
    await write(admin.from("course_versions").update({ thumbnail_key: `test/${randomUUID()}.png` }).eq("id", made.versionId));
    await run("submit_course", { p_user: creator, p_version: made.versionId, p_topic: null, p_uses_ai: false, p_price_data_until: null });
    await approve(made.versionId);
    await run("publish_course", { p_user: SEED_ADMIN, p_version: made.versionId });
    await write(admin.from("lessons").update({ type: "video" }).eq("id", lesson));
  } else {
    course = await add("courses", { creator_id: creator, slug });
    const version = await add("course_versions", { course_id: course, version_no: 1, title: "Video test course" });
    const section = await add("sections", { version_id: version, position: 1, title: "Start" });
    lesson = await add("lessons", { section_id: section, position: 1, title: "Welcome", type: "video", is_preview: options.preview ?? false });
  }
  // Courses cannot be deleted by the server role, so an old one is only hidden.
  return { slug, courseId: course, lessonId: lesson, remove: () => admin.from("courses").update({ deleted_at: new Date().toISOString() }).eq("id", course) };
}
