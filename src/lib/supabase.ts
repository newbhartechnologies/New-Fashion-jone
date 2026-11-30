import { createClient } from '@supabase/supabase-js';

export function getDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || url.includes('your-project')) {
    if (process.env.NODE_ENV !== 'production' && process.env.SALON_LOCAL_DATA_FILE) return null;
    throw new Error('Salon database is unavailable');
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
