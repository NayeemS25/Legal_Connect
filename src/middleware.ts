import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const DASHBOARDS: Record<string, string> = {
  client: '/client',
  lawyer: '/lawyer',
  researcher: '/researcher',
};

// Redirects visitors to the right place. The database enforces its own rules
// too, so this is about navigation and not the only line of defence.
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies, headers) => {
          cookies.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  const { data: { user } } = await supabase.auth.getUser();

  // A redirect must carry any refreshed session cookies with it.
  const redirectTo = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    redirect.headers.set('Cache-Control', 'private, no-store');
    return redirect;
  };

  const { pathname } = request.nextUrl;
  const isAuthPage = pathname === '/login' || pathname === '/signup';

  if (!user) return isAuthPage ? response : redirectTo('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  const home = DASHBOARDS[profile?.role ?? 'client'] ?? DASHBOARDS.client;

  const inOwnArea = pathname === home || pathname.startsWith(`${home}/`);
  return inOwnArea ? response : redirectTo(home);
}

export const config = {
  matcher: ['/client/:path*', '/lawyer/:path*', '/researcher/:path*', '/login', '/signup'],
};
