import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import { BUCKET } from "./file-uploads.ts";
import type { ActionConfig } from "./pipeline.ts";

const LINK_SECONDS = 300;
const input = z.union([z.strictObject({ assetId: z.uuid() }), z.strictObject({ versionId: z.uuid() })], "Send an assetId or a versionId.");

/** A short-lived link to one private file. The database decides who may have it. */
export function getFile(admin: SupabaseClient): ActionConfig<typeof input> {
  return {
    action: "get-file", input, access: { kind: "optional" }, ipLimit: { max: 600, windowSeconds: 3600 },
    async service({ input, userId }) {
      const key = await callDatabase(admin, "file_to_open", {
        p_user: userId, p_asset: "assetId" in input ? input.assetId : null, p_version: "versionId" in input ? input.versionId : null,
      }) as string;
      const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(key, LINK_SECONDS);
      if (error) throw new Error(`File link not made (${error.message})`);
      return { url: data.signedUrl, expiresAt: new Date(Date.now() + LINK_SECONDS * 1000).toISOString() };
    },
  };
}
