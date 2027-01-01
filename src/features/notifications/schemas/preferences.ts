import type { Database } from "@/lib/database.types";

export type Channel = Database["public"]["Enums"]["notification_channel"];
export type Category = "courses";
/** Security always sends, and marketing follows consent, so neither is here. Later tasks add theirs. */
export const CATEGORIES: readonly Category[] = ["courses"];
export const CHANNELS: readonly Channel[] = ["in_app", "email"];
export type Preference = { category: Category; channel: Channel; enabled: boolean };

/** What is saved holds only choices made. Everything else is on. */
export const isOn = (saved: Preference[], category: Category, channel: Channel) =>
  saved.find((item) => item.category === category && item.channel === channel)?.enabled ?? true;
