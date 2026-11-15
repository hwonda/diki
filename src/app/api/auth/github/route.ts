import { NextRequest, NextResponse } from 'next/server';
import { createOAuthState, STATE_COOKIE, stateCookieOptions } from '@/lib/auth/session';

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get('signup') === 'true' ? 'signup' : 'login';
  const { state, cookieValue } = createOAuthState(mode);
  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID ?? '',
    scope: 'read:user user:email',
    state,
  });
  const response = NextResponse.redirect(`https://github.com/login/oauth/authorize?${ params.toString() }`);
  response.cookies.set(STATE_COOKIE, cookieValue, stateCookieOptions(request.nextUrl.protocol === 'https:'));
  return response;
}
