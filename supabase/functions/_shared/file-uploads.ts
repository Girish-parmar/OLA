import type { SupabaseClient } from "@supabase/supabase-js";
import { callDatabase } from "./database.ts";
import { AppError } from "./errors.ts";
import { fileType, imageSize } from "./file-checks.ts";

export const BUCKET = "course-files";
const THUMBNAIL = { width: 1280, height: 720 };
const ALLOWED = { document: ["pdf"], slides: ["pdf", "pptx"], thumbnail: ["jpeg", "png"], ticket: ["pdf", "jpeg", "png"] } as const;
type Kind = keyof typeof ALLOWED;

/** The malware scanner: true when the file is clean. Until one is chosen, files stay "pending" and cannot be published. */
export type Scanner = (bytes: Uint8Array) => Promise<boolean>;

/** A one-time link to put exactly one new file into private storage. It allows a resumable upload. */
export async function startFileUpload(admin: SupabaseClient, userId: string | null, kind: Exclude<Kind, "ticket">, target: string, size: number) {
  return uploadTo(admin, await callDatabase(admin, "prepare_upload", { p_user: userId, p_kind: kind, p_target: target, p_size: size }));
}

/** For a support message that is still being written. Only its writer can add the file to it. */
export async function startTicketFile(admin: SupabaseClient, userId: string | null, name: string, size: number) {
  return uploadTo(admin, await callDatabase(admin, "prepare_ticket_file", { p_user: userId, p_name: name, p_size: size }));
}

async function uploadTo(admin: SupabaseClient, prepared: unknown) {
  const ticket = prepared as { assetId: string; key: string };
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(ticket.key);
  if (error) throw new Error(`Upload link not made (${error.message})`);
  return { assetId: ticket.assetId, bucket: BUCKET, objectName: ticket.key, token: data.token };
}

/** Why the file cannot be used, or null. The bytes decide, never the name or the browser's type. */
function problem(kind: Kind, bytes: Uint8Array, size: number): string | null {
  if (bytes.length !== size) return "The file did not arrive whole. Upload it again.";
  const type = fileType(bytes);
  if (!type || !(ALLOWED[kind] as readonly string[]).includes(type)) return "This file is not the kind it says it is.";
  if (kind !== "thumbnail") return null;
  const image = imageSize(bytes);
  return image?.width === THUMBNAIL.width && image.height === THUMBNAIL.height ? null : "The thumbnail must be 1280 by 720 pixels.";
}

/** Checks an uploaded file and attaches it. Null when the id is not a file upload of this person. */
export async function finishFileUpload(
  admin: SupabaseClient, scanner: Scanner | null, { userId, assetId, ip, requestId }: { userId: string | null; assetId: string; ip: string | null; requestId: string },
): Promise<{ status: "ready" | "clean" | "pending" | "infected" | "failed" } | null> {
  const ticket = await callDatabase(admin, "upload_ticket", { p_user: userId, p_id: assetId }) as
    { kind: Kind; key: string; size: number } | null;
  if (!ticket) return null;
  const files = admin.storage.from(BUCKET);
  const { data, error } = await files.download(ticket.key);
  if (error) throw new AppError("VALIDATION_FAILED", "The file has not arrived yet.");
  const bytes = new Uint8Array(await data.arrayBuffer());

  const wrong = problem(ticket.kind, bytes, ticket.size);
  if (wrong) {
    await files.remove([ticket.key]);
    await callDatabase(admin, "drop_upload", { p_user: userId, p_id: assetId });
    throw new AppError("VALIDATION_FAILED", wrong);
  }

  let scan: "clean" | "pending" | "infected" | "failed" = "pending";
  if (ticket.kind !== "thumbnail" && scanner) {
    try {
      scan = await scanner(bytes) ? "clean" : "infected";
    } catch {
      scan = "failed";
    }
  }
  await callDatabase(admin, "finish_upload", { p_user: userId, p_id: assetId, p_scan: scan, p_ip: ip, p_request_id: requestId });
  if (scan === "infected") await files.remove([ticket.key]);
  return { status: ticket.kind === "thumbnail" ? "ready" : scan };
}
