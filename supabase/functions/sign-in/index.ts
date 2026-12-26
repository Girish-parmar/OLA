import { createClient } from "@supabase/supabase-js";
import { signIn } from "../_shared/identity-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) =>
  signIn(admin, () =>
    createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } })));
