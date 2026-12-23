import { createBrowserClient } from '@supabase/ssr';

// Keeps the session in cookies so the middleware can check it on the server.
export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);
