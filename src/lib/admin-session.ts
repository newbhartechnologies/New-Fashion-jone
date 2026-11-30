import { createClient } from '@supabase/supabase-js';

export const ADMIN_COOKIE = 'fz_admin_session';

export function isAdminEmail(email?: string) {
  const allowed = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return Boolean(allowed && email?.toLowerCase() === allowed);
}

export function createAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) : null;
}

export async function getAdminUser(token?: string) {
  if (!token) return null;
  const client = createAuthClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser(token);
    return !error && isAdminEmail(data.user?.email) ? data.user : null;
  } catch {
    return null;
  }
}
