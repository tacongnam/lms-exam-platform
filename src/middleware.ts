import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';

const PUBLIC_PATHS = new Set(['/login', '/register', '/auth/callback', '/api/health']);

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  // Bỏ qua prefetch của Next.js để tránh gọi auth lặp lại khi chuyển trang
  if (request.headers.get('next-router-prefetch') === '1') {
    return response;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Dùng getSession() trong middleware để kiểm tra cookie nhanh, không gây trễ mạng mỗi lần chuyển trang.
  // Các Server Components & API routes nhạy cảm vẫn dùng getUser() để xác thực với Supabase Auth.
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const { pathname } = request.nextUrl;

  if (!session && !PUBLIC_PATHS.has(pathname) && !pathname.startsWith('/_next')) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('redirectTo', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
