import { serverDatabase } from "@/lib/supabase-server";
import { type Device, deviceSchema } from "../schemas/identity";

/** The signed-in person's devices, or null when nobody is signed in. */
export async function listMyDevices(): Promise<Device[] | null> {
  const database = await serverDatabase();
  const { data: user } = await database.auth.getUser();
  if (!user.user) return null;
  const { data, error } = await database.rpc("my_devices");
  if (error) throw new Error(`Device list failed (${error.code})`);
  return deviceSchema.array().parse(data);
}
