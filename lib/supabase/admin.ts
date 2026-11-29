import { createClient, SupabaseClient } from "@supabase/supabase-js";

let adminClient: SupabaseClient | null = null;

/**
 * Server-only Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Strictly used inside server-side API routes (/api/v1/*) after authenticating x-api-key.
 * NEVER exposed to client bundles.
 */
export function getAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

  if (!url || !serviceKey || url.includes("your-project-id") || serviceKey.includes("your-service-role")) {
    return null;
  }

  if (!adminClient) {
    try {
      adminClient = createClient(url, serviceKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
    } catch (e) {
      console.warn("Failed to initialize Supabase admin client:", e);
      return null;
    }
  }

  return adminClient;
}

export const supabaseAdmin = getAdminClient();
