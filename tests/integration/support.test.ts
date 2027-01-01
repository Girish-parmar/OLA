import { randomUUID } from "node:crypto";
import { Upload } from "tus-js-client";
import { afterAll, describe, expect, it } from "vitest";
import { getFile } from "../../supabase/functions/_shared/file-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { createTicket, replyTicket, setTicketState } from "../../supabase/functions/_shared/ticket-actions.ts";
import { completeUpload, createUpload } from "../../supabase/functions/_shared/video-actions.ts";
import { pdf } from "../file-samples";
import { admin, person, signedInUser, testPorts, visitor, visitorKeys } from "./local";

const handlers = {
  create: createHandler(createTicket(admin), testPorts()), reply: createHandler(replyTicket(admin), testPorts()), state: createHandler(setTicketState(admin), testPorts()),
  upload: createHandler(createUpload(admin, null), testPorts()), complete: createHandler(completeUpload(admin, null, async () => true), testPorts()), file: createHandler(getFile(admin), testPorts()),
};
async function call(action: keyof typeof handlers, token: string | null, input: object, handle = handlers[action]) {
  const response = await handle(new Request("http://local.test", { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ v: 1, ...input }) }));
  const body = await response.json() as { data: Record<string, string>; error: { code: string } | null };
  return { code: body.error?.code ?? null, data: body.data };
}
const clean: (() => PromiseLike<unknown>)[] = [];
afterAll(async () => { for (const step of clean) await step(); });
const message = { category: "access", body: "I cannot open my second lesson." };

async function add(token: string, bytes: Uint8Array, name: string) {
  const target = (await call("upload", token, { kind: "ticket", name, size: bytes.length })).data;
  await new Promise<void>((resolve, reject) => {
    new Upload(Buffer.from(bytes), {
      endpoint: `${visitorKeys.url}/storage/v1/upload/resumable/sign`, headers: { "x-signature": target.token!, apikey: visitorKeys.key },
      metadata: { bucketName: target.bucket!, objectName: target.objectName!, contentType: "application/octet-stream" },
      chunkSize: 6 * 1024 * 1024, uploadDataDuringCreation: true, retryDelays: [], storeFingerprintForResuming: false, onError: reject, onSuccess: () => resolve(),
    }).start();
  });
  return { id: target.assetId!, done: await call("complete", token, { assetId: target.assetId }) };
}

describe("support tickets", () => {
  it("a person and the staff talk; nobody else sees it, and notes stay with the staff", async () => {
    const [user, other, staff] = await Promise.all([signedInUser(), signedInUser(), person("admin")]);
    clean.push(staff.removeRole);
    expect((await call("create", user.token, { body: message.body })).code).toBe("VALIDATION_FAILED"); // no category
    expect((await call("create", user.token, { ...message, files: Array.from({ length: 6 }, () => randomUUID()) })).code).toBe("VALIDATION_FAILED");
    expect((await call("create", user.token, { ...message, files: [randomUUID()] })).code).toBe("VALIDATION_FAILED");
    expect((await user.client.from("tickets").select("id")).data).toEqual([]); // nothing half made

    const { data: { id } } = await call("create", user.token, message);
    expect((await call("reply", null, { id, body: "Hello" })).code).toBe("UNAUTHENTICATED");
    expect((await call("reply", other.token, { id, body: "Hello" })).code).toBe("NOT_FOUND");
    expect((await call("state", user.token, { id, state: "acknowledged" })).code).toBe("FORBIDDEN");
    expect((await call("reply", staff.token, { id, body: "Two accounts, maybe?", internal: true })).code).toBeNull();
    expect((await call("reply", staff.token, { id, body: "Please try again now." })).data.status).toBe("acknowledged");

    const read = (client: typeof user.client) => client.from("ticket_messages").select("body, from_staff, is_internal").eq("ticket_id", id!).order("created_at");
    expect((await read(user.client)).data).toEqual([{ body: message.body, from_staff: false, is_internal: false }, { body: "Please try again now.", from_staff: true, is_internal: false }]);
    expect((await read(staff.client)).data).toHaveLength(3);
    expect((await read(other.client)).data).toEqual([]);
    expect((await read(visitor())).error?.code).toBe("42501");

    // Two staff members press the same button.
    const both = await Promise.all([1, 2].map(() => call("state", staff.token, { id, state: "assigned" })));
    expect(both.map(({ code }) => code).sort()).toEqual(["INVALID_STATE", null]);
  });

  it("a visitor gives an address, and has a limit of 5 an hour; a signed-in person has 10", async () => {
    const from = { name: "Made Up", email: "Made.Up@Example.test" };
    expect((await call("create", null, message)).code).toBe("VALIDATION_FAILED");
    expect((await call("create", null, { ...message, ...from, files: [randomUUID()] })).code).toBe("VALIDATION_FAILED");
    const ports = testPorts();
    const address = randomUUID();
    const limited = createHandler(createTicket(admin), { ...ports, hitRateLimit: (bucket, max, seconds) => admin.rpc("hit_rate_limit", { p_bucket: `${address}:${bucket}`, p_limit: max, p_window_seconds: seconds })
      .then(({ data }) => ({ allowed: data[0].allowed as boolean, retryAfterSeconds: 1 })) as Promise<{ allowed: boolean; retryAfterSeconds: number }> });
    const [user, staff] = await Promise.all([signedInUser(), person("admin")]);
    clean.push(staff.removeRole);
    const answers = async (token: string | null, times: number, extra: object) => {
      const codes = [];
      for (let n = 0; n < times; n += 1) codes.push((await call("create", token, { ...message, ...extra }, limited)).code);
      return codes;
    };
    expect(await answers(null, 6, from)).toEqual([null, null, null, null, null, "RATE_LIMITED"]);
    expect(await answers(user.token, 11, {})).toEqual([...Array.from({ length: 10 }, () => null), "RATE_LIMITED"]); // people who share the address are not held back
    const saved = await staff.client.from("tickets").select("user_id, contact_email").eq("contact_email", "made.up@example.test").limit(1).single();
    expect(saved.data).toEqual({ user_id: null, contact_email: "made.up@example.test" });
  });

  it("files are checked by content and open only for the writer and the staff", async () => {
    const [user, other, staff] = await Promise.all([signedInUser(), signedInUser(), person("admin")]);
    clean.push(staff.removeRole);
    expect((await call("upload", null, { kind: "ticket", name: "a.pdf", size: 10 })).code).toBe("UNAUTHENTICATED");
    expect((await call("upload", user.token, { kind: "ticket", name: "a.exe", size: 10 })).code).toBe("VALIDATION_FAILED");
    expect((await call("upload", user.token, { kind: "ticket", name: "a.pdf", size: 10_485_761 })).code).toBe("VALIDATION_FAILED");
    expect((await add(user.token, new TextEncoder().encode("<html>not a pdf</html>"), "fake.pdf")).done.code).toBe("VALIDATION_FAILED");

    const receipt = await add(user.token, pdf(), "receipt.pdf");
    expect(receipt.done.data).toEqual({ status: "clean" });
    expect((await call("create", other.token, { ...message, files: [receipt.id] })).code).toBe("VALIDATION_FAILED");
    expect((await call("create", user.token, { ...message, files: [receipt.id] })).code).toBeNull();
    expect((await user.client.from("ticket_files").select("name, scan_status")).data).toEqual([{ name: "receipt.pdf", scan_status: "clean" }]);
    expect((await user.client.from("ticket_files").select("storage_key")).error?.code).toBe("42501");
    for (const one of [user, staff]) {
      const link = await call("file", one.token, { assetId: receipt.id });
      expect(new Uint8Array(await (await fetch(link.data.url!)).arrayBuffer())).toEqual(pdf());
    }
    expect((await call("file", other.token, { assetId: receipt.id })).code).toBe("FORBIDDEN");
    expect((await call("file", null, { assetId: receipt.id })).code).toBe("FORBIDDEN");
  });
});
