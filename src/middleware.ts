import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Next.js middleware requires this signature
export async function middleware(_request: NextRequest) {
  // Auth is handled client-side by the dashboard layout.
  // Supabase JS stores the session in localStorage, which middleware can't access.
  // The dashboard layout checks for a session and redirects to /auth if none exists.
  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*'],
};
