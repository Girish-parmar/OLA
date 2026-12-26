import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { completeUpload, createUpload, getPlayback, getVideoUsage } from "../../supabase/functions/_shared/video-actions.ts";
import { admin, person, signedInUser, testPorts, visitorKeys } from "./local";
import { fakeHost, videoLesson } from "./video-fixtures";

const host = fakeHost();
const handlers = {
  create: createHandler(createUpload(admin, host), testPorts()),
  complete: createHandler(completeUpload(admin, host), testPorts()),
  play: createHandler(getPlayback(admin, host), testPorts()),
  off: createHandler(getPlayback(admin, null), testPorts()),
  usage: createHandler(getVideoUsage(admin, host), testPorts()),
  noKeys: createHandler(getVideoUsage(admin, null), testPorts()),
};
async function call(action: keyof typeof handlers, token: string, input: object) {
  const response = await handlers[action](new Request("http://local.test", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ v: 1, ...input }) }));
  const body = await response.json() as { data: Record<string, unknown> | null; error: { code: string } | null };
  return { status: response.status, code: body.error?.code ?? null, data: body.data };
}
const clean: (() => PromiseLike<unknown>)[] = [];
afterAll(async () => { for (const step of clean.reverse()) await step(); });

describe("video", () => {
  it("a creator adds a video to their draft, and only the right people can play it", async () => {
    const creator = await person("creator");
    const other = await person("creator");
    const learner = await signedInUser();
    const draft = await videoLesson(creator.id);
    clean.push(creator.removeRole, other.removeRole, draft.remove);
    const file = { lessonId: draft.lessonId, kind: "video", name: "intro.MP4", size: 1000 };

    expect((await call("create", other.token, file)).code).toBe("NOT_FOUND");
    expect((await call("create", learner.token, file)).code).toBe("NOT_FOUND");
    expect((await call("create", creator.token, { ...file, name: "intro.exe" })).code).toBe("VALIDATION_FAILED");
    expect((await call("create", creator.token, { ...file, size: 5_368_709_121 })).code).toBe("VALIDATION_FAILED");
    expect(host.made).toHaveLength(0); // nothing is made at the host for a refused request

    const upload = await call("create", creator.token, file);
    expect(upload.status).toBe(200);
    expect(upload.data).toMatchObject({ endpoint: "https://video.example.test/tus" });
    // The same file again carries on; a different one starts a new video.
    expect((await call("create", creator.token, file)).data!.assetId).toBe(upload.data!.assetId);
    expect(host.made).toHaveLength(1);
    expect((await creator.client.rpc("my_video_lessons")).data).toMatchObject([{ lesson_id: draft.lessonId, status: "uploading" }]);
    expect((await other.client.rpc("my_video_lessons")).data).toEqual([]);
    expect((await learner.client.rpc("my_video_lessons")).data).toEqual([]);
    expect((await call("play", creator.token, { lessonId: draft.lessonId })).code).toBe("NOT_FOUND"); // not ready

    expect((await call("complete", other.token, { assetId: upload.data!.assetId })).code).toBe("NOT_FOUND");
    host.next = { status: "ready", durationS: 61 };
    expect((await call("complete", creator.token, { assetId: upload.data!.assetId })).data).toEqual({ status: "ready", durationS: 61 });

    const before = Math.floor(Date.now() / 1000);
    const link = await call("play", creator.token, { lessonId: draft.lessonId });
    expect(link.status).toBe(200);
    const expires = Number(new URL(String(link.data!.url)).searchParams.get("expires"));
    expect(expires - before).toBeGreaterThanOrEqual(299);
    expect(expires - before).toBeLessThanOrEqual(302);
    for (const token of [learner.token, other.token, visitorKeys.key]) {
      expect((await call("play", token, { lessonId: draft.lessonId })).code).toBe("FORBIDDEN");
    }
    const audit = await admin.from("audit_logs").select("action").eq("entity_id", String(upload.data!.assetId));
    expect(audit.data).toEqual([{ action: "video.added" }]);
  });

  it("anyone plays a free preview; a suspended person does not; a published lesson is not replaced", async () => {
    const creator = await person("creator");
    const draft = await videoLesson(creator.id, { published: true, preview: true });
    clean.push(creator.removeRole, draft.remove);
    await admin.from("video_assets").insert({ lesson_id: draft.lessonId, provider_id: randomUUID(), status: "ready", size_bytes: 10, created_by: creator.id });
    const learner = await signedInUser();

    expect((await call("play", visitorKeys.key, { lessonId: draft.lessonId })).status).toBe(200);
    expect((await call("play", learner.token, { lessonId: draft.lessonId })).status).toBe(200);
    await admin.from("profiles").update({ state: "active" }).eq("user_id", learner.id);
    await admin.from("profiles").update({ state: "suspended" }).eq("user_id", learner.id);
    expect((await call("play", learner.token, { lessonId: draft.lessonId })).code).toBe("FORBIDDEN");
    expect((await call("create", creator.token, { lessonId: draft.lessonId, kind: "video", name: "a.mp4", size: 1 })).code).toBe("INVALID_STATE");
    expect((await call("off", visitorKeys.key, { lessonId: draft.lessonId })).code).toBe("FEATURE_DISABLED");
  });
});

describe("video usage", () => {
  it("is for people who may see settings, and warns at the limit", async () => {
    const boss = await person("super_admin");
    const creator = await person("creator");
    clean.push(boss.removeRole, creator.removeRole);
    for (const token of [creator.token, visitorKeys.key]) {
      expect(["FORBIDDEN", "UNAUTHENTICATED"]).toContain((await call("usage", token, {})).code);
    }

    host.bytes = 1_000_000_000_000; // 1,000 GB
    const before = (await call("usage", boss.token, {})).data!;
    const stored = (before.storedBytes as number) / 1e9;
    expect(before).toMatchObject({ delivery: "ok", deliveredBytes: 1e12, warningCents: 6600, over: false, estimateCents: Math.round(stored + 3000) });
    host.bytes = 3_000_000_000_000;
    expect((await call("usage", boss.token, {})).data).toMatchObject({ over: true });

    host.bytes = null;
    expect((await call("usage", boss.token, {})).data).toMatchObject({ delivery: "not_set_up", deliveredBytes: null });
    expect((await call("noKeys", boss.token, {})).data).toMatchObject({ delivery: "not_set_up" });
    host.delivered = async () => { throw new Error("down"); };
    expect((await call("usage", boss.token, {})).data).toMatchObject({ delivery: "failed", deliveredBytes: null });
  });
});
