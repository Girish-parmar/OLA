import { randomUUID } from "node:crypto";
import { Upload } from "tus-js-client";
import { afterAll, describe, expect, it } from "vitest";
import { getFile } from "../../supabase/functions/_shared/file-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { completeUpload, createUpload } from "../../supabase/functions/_shared/video-actions.ts";
import type { Scanner } from "../../supabase/functions/_shared/file-uploads.ts";
import { jpeg, pdf, png, pptx } from "../file-samples";
import { admin, person, signedInUser, testPorts, visitor, visitorKeys } from "./local";

let answer: Awaited<ReturnType<Scanner>> | "down" = true;
const scanner: Scanner = async () => { if (answer === "down") throw new Error("down"); return answer; };
const handlers = {
  create: createHandler(createUpload(admin, null), testPorts()),
  complete: createHandler(completeUpload(admin, null, scanner), testPorts()),
  file: createHandler(getFile(admin), testPorts()),
  unscanned: createHandler(completeUpload(admin, null), testPorts()),
};
async function call(action: keyof typeof handlers, token: string, input: object) {
  const response = await handlers[action](new Request("http://local.test", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ v: 1, ...input }) }));
  const body = await response.json() as { data: Record<string, string> | null; error: { code: string; message: string } | null };
  return { code: body.error?.code ?? null, message: body.error?.message ?? "", data: body.data! };
}

/** The same resumable upload the browser will make, to the local storage service. */
function send(target: Record<string, string>, bytes: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    new Upload(Buffer.from(bytes), {
      endpoint: `${visitorKeys.url}/storage/v1/upload/resumable/sign`,
      headers: { "x-signature": target.token!, apikey: visitorKeys.key },
      metadata: { bucketName: target.bucket!, objectName: target.objectName!, contentType: "application/octet-stream" },
      chunkSize: 6 * 1024 * 1024, uploadDataDuringCreation: true, retryDelays: [], storeFingerprintForResuming: false,
      onError: reject, onSuccess: () => resolve(),
    }).start();
  });
}

const clean: (() => PromiseLike<unknown>)[] = [];
afterAll(async () => { for (const step of clean.reverse()) await step(); });

describe("thumbnail and document uploads", () => {
  it("are checked by content, scanned, private and only for one's own draft", async () => {
    const creator = await person("creator");
    const other = await person("creator");
    const add = async (table: string, row: object) => (await admin.from(table).insert(row).select("id").single()).data!.id as string;
    const course = await add("courses", { creator_id: creator.id, slug: `upload-test-${randomUUID().slice(0, 8)}` });
    const version = await add("course_versions", { course_id: course, version_no: 1, title: "Upload test course" });
    const section = await add("sections", { version_id: version, position: 1, title: "Start" });
    const notes = await add("lessons", { section_id: section, position: 1, title: "Notes", type: "pdf" });
    const slides = await add("lessons", { section_id: section, position: 2, title: "Slides", type: "slides" });
    clean.push(creator.removeRole, other.removeRole, () => admin.from("courses").update({ deleted_at: new Date().toISOString() }).eq("id", course));

    const file = (bytes: Uint8Array, extra: object) => ({ size: bytes.length, ...extra });
    const document = file(pdf(), { kind: "document", lessonId: notes, name: "notes.pdf" });
    expect((await call("create", other.token, document)).code).toBe("NOT_FOUND");
    expect((await call("create", creator.token, { ...document, name: "notes.exe" })).code).toBe("VALIDATION_FAILED");
    expect((await call("create", creator.token, { ...document, size: 52_428_801 })).code).toBe("VALIDATION_FAILED");
    expect((await call("create", creator.token, { ...document, lessonId: slides })).code).toBe("INVALID_STATE");

    async function upload(bytes: Uint8Array, extra: object, action: "complete" | "unscanned" = "complete") {
      const target = await call("create", creator.token, file(bytes, extra));
      expect(target.code).toBeNull();
      await send(target.data, bytes);
      return { target: target.data, done: await call(action, creator.token, { assetId: target.data.assetId }) };
    }
    const assets = async (lesson: string) => (await admin.from("lesson_assets").select("kind, scan_status").eq("lesson_id", lesson)).data;

    // A web page renamed to .pdf is refused and removed.
    const html = new TextEncoder().encode("<html>not a pdf</html>");
    const fake = await upload(html, { kind: "document", lessonId: notes, name: "notes.pdf" });
    expect(fake.done.code).toBe("VALIDATION_FAILED");
    expect((await admin.storage.from("course-files").download(fake.target.objectName!)).error).not.toBeNull();
    expect(await assets(notes)).toEqual([]);

    // With no scanner the file is kept but never marked safe.
    const first = await upload(pdf(), { kind: "document", lessonId: notes, name: "notes.pdf" }, "unscanned");
    expect(first.done.data).toEqual({ status: "pending" });
    expect(await assets(notes)).toEqual([{ kind: "document", scan_status: "pending" }]);
    // Private, and the link cannot be used to swap the checked file for another.
    expect((await visitor().storage.from("course-files").download(first.target.objectName!)).error).not.toBeNull();
    expect((await creator.client.storage.from("course-files").download(first.target.objectName!)).error).not.toBeNull();
    await expect(send(first.target, html)).rejects.toThrow();

    answer = true;
    expect((await upload(pdf(), { kind: "document", lessonId: notes, name: "notes.pdf" })).done.data).toEqual({ status: "clean" });
    expect(await assets(notes)).toEqual([{ kind: "document", scan_status: "clean" }]); // replaced, not added

    // Who may open the checked file: its creator and reviewers, and nobody else before the course is public.
    const notesId = (await admin.from("lesson_assets").select("id").eq("lesson_id", notes).single()).data!.id as string;
    const [reviewer, learner] = await Promise.all([person("admin"), signedInUser()]);
    clean.push(reviewer.removeRole);
    for (const { token } of [creator, reviewer]) {
      const opened = await call("file", token, { assetId: notesId });
      expect(new Uint8Array(await (await fetch(opened.data.url!)).arrayBuffer())).toEqual(pdf());
    }
    for (const token of [other.token, learner.token]) {
      expect((await call("file", token, { assetId: notesId })).code).toBe("FORBIDDEN");
      expect((await call("file", token, { versionId: version })).code).toBe("FORBIDDEN");
    }
    expect((await call("file", learner.token, { assetId: randomUUID() })).code).toBe("FORBIDDEN"); // the same as a file that exists
    expect((await call("file", creator.token, { versionId: version })).code).toBe("NOT_FOUND"); // no thumbnail yet
    expect((await call("file", creator.token, { versionId: version, assetId: notesId })).code).toBe("VALIDATION_FAILED");
    answer = false;
    const bad = await upload(pptx(), { kind: "slides", lessonId: slides, name: "talk.pptx" });
    expect(bad.done.data).toEqual({ status: "infected" });
    expect((await admin.storage.from("course-files").download(bad.target.objectName!)).error).not.toBeNull();
    answer = "down";
    expect((await upload(pdf(), { kind: "slides", lessonId: slides, name: "talk.pdf" })).done.data).toEqual({ status: "failed" });

    const thumbnail = { kind: "thumbnail", versionId: version, name: "cover.png" };
    expect((await upload(png(640, 360), thumbnail)).done.message).toContain("1280 by 720");
    const good = await upload(jpeg(1280, 720), { ...thumbnail, name: "cover.jpg" });
    expect(good.done.data).toEqual({ status: "ready" });
    const key = () => admin.from("course_versions").select("thumbnail_key").eq("course_id", course).order("version_no");
    expect((await key()).data).toEqual([{ thumbnail_key: good.target.objectName }]);

    // Submitted while a file is on its way: it is not attached.
    const late = await call("create", creator.token, file(png(1280, 720), thumbnail));
    await send(late.data, png(1280, 720));
    expect((await call("complete", other.token, { assetId: late.data.assetId })).code).toBe("NOT_FOUND"); // not their upload
    await admin.from("course_versions").update({ status: "submitted" }).eq("id", version);
    expect((await call("complete", creator.token, { assetId: late.data.assetId })).code).toBe("INVALID_STATE");
    expect((await key()).data).toEqual([{ thumbnail_key: good.target.objectName }]);

    // A new version keeps the thumbnail.
    await add("course_versions", { course_id: course, version_no: 2, title: "Upload test course" });
    expect((await key()).data!.map((row) => row.thumbnail_key)).toEqual([good.target.objectName, good.target.objectName]);
  });
});
