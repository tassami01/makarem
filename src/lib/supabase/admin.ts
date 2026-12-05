import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

/**
 * Server-only client using the SECRET key. Bypasses RLS: used only by the
 * WhatsApp notification sender. Returns null when the key is not configured.
 */
export function createServiceClient() {
  const key = serverEnv.supabaseSecretKey();
  if (!key || !publicEnv.supabaseUrl) return null;
  return createClient(publicEnv.supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
