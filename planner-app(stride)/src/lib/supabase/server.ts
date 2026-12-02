import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Creates a server-side Supabase admin client using the service role key.
 * Used in API routes (/api/daily-brief, /api/voice) to authenticate per-user API keys
 * against `profiles` and query/mutate that user's planner records.
 */
export function createAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables."
    );
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Extracts a Bearer token from an incoming Request's Authorization header
 * and resolves the matching user_id from `public.profiles`.
 */
export async function authenticateApiKey(
  request: Request
): Promise<{ userId: string; email: string | null } | null> {
  const authHeader = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const apiKey = match?.[1]?.trim();

  if (!apiKey) return null;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id, email")
    .eq("api_key", apiKey)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    userId: data.id as string,
    email: (data.email as string | null) ?? null,
  };
}
