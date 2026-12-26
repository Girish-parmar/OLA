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

/** A made-up course with one video lesson. `remove` deletes it again. */
export async function videoLesson(creator: string, options: { published?: boolean; preview?: boolean } = {}) {
  const slug = `video-test-${randomUUID().slice(0, 8)}`;
  async function add(table: string, row: Record<string, unknown>): Promise<string> {
    const { data, error } = await admin.from(table).insert(row).select("id").single();
    if (error) throw new Error(`${table}: ${error.message}`);
    return data.id as string;
  }
  const course = await add("courses", { creator_id: creator, slug });
  const version = await add("course_versions", { course_id: course, version_no: 1, title: "Video test course" });
  const section = await add("sections", { version_id: version, position: 1, title: "Start" });
  const lesson = await add("lessons", { section_id: section, position: 1, title: "Welcome", type: "video", is_preview: options.preview ?? false });
  if (options.published) {
    for (const status of ["submitted", "approved", "published"]) {
      const changed = await admin.from("course_versions").update({ status }).eq("id", version);
      if (changed.error) throw new Error(changed.error.message);
    }
    const changed = await admin.from("courses").update({ status: "published", published_version_id: version }).eq("id", course);
    if (changed.error) throw new Error(changed.error.message);
  }
  // Courses cannot be deleted by the server role, so an old one is only hidden.
  return { slug, lessonId: lesson, remove: () => admin.from("courses").update({ deleted_at: new Date().toISOString() }).eq("id", course) };
}
