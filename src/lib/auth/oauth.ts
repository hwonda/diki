import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { linkIdentity, signIn, signUp, toUserInfo, type Identity } from './account';
import { getCurrentUser } from './currentUser';
import {
  challengeOf,
  createOAuthState,
  createSessionToken,
  getSessionSecret,
  LEGACY_COOKIES,
  safeNext,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SEC,
  sessionCookieOptions,
  STATE_COOKIE,
  stateCookieOptions,
  verifyOAuthState,
  type AuthProvider,
} from './session';

interface Provider {
  authorizeUrl: string;
  scope: string;
  pkce: boolean;
  clientId: ()=> string | undefined;
  clientSecret: ()=> string | undefined;
  identify: (code: string, redirectUri: string, verifier: string)=> Promise<Identity | string>;
}

const json = async (url: string, init?: RequestInit) => (await fetch(url, { ...init, cache: 'no-store' })).json();

const PROVIDERS: Record<AuthProvider, Provider> = {
  github: {
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    scope: 'read:user user:email',
    pkce: false,
    clientId: () => process.env.GITHUB_CLIENT_ID,
    clientSecret: () => process.env.GITHUB_CLIENT_SECRET,
    async identify(code) {
      const token = await json('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ client_id: this.clientId(), client_secret: this.clientSecret(), code }),
      });
      if (!token.access_token) return 'auth_failed';
      const headers = { Authorization: `token ${ token.access_token }` };
      const [user, emails] = await Promise.all([json('https://api.github.com/user', { headers }), json('https://api.github.com/user/emails', { headers })]);
      if (!user.id || !user.login) return 'auth_failed';
      const list: { email: string; primary: boolean; verified?: boolean }[] = Array.isArray(emails) ? emails : [];
      const main = list.find((item) => item.primary) ?? list[0];
      if (!main?.email) return 'no_email';
      return { id: String(user.id), login: user.login, email: main.email, emailVerified: main.verified === true, name: user.name || user.login, thumbnail: user.avatar_url };
    },
  },
  google: {
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    scope: 'openid email profile',
    pkce: true,
    clientId: () => process.env.GOOGLE_CLIENT_ID,
    clientSecret: () => process.env.GOOGLE_CLIENT_SECRET,
    async identify(code, redirectUri, verifier) {
      const token = await json('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.clientId() ?? '',
          client_secret: this.clientSecret() ?? '',
          code,
          code_verifier: verifier,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      if (!token.access_token) return 'auth_failed';
      const user = await json('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${ token.access_token }` } });
      if (!user.sub) return 'auth_failed';
      if (!user.email || user.email_verified !== true) return 'no_email';
      return { id: String(user.sub), email: user.email, emailVerified: true, name: user.name || user.email.split('@')[0], thumbnail: user.picture || '/thumbnail.png' };
    },
  },
};

const ERROR_PAGES: Record<string, string> = { user_not_found: '/signup', user_already_exists: '/login', email_exists: '/login' };
const baseUrl = () => process.env.NEXT_PUBLIC_BASE_URL || '';
const secure = () => process.env.NODE_ENV === 'production';
const isProvider = (name: string): name is AuthProvider => Object.hasOwn(PROVIDERS, name);
const pathOf = (next: string | null) => safeNext(next).split('?')[0];
const callbackUrl = (name: AuthProvider) => `${ baseUrl() }/api/auth/${ name }/callback`;

function fail(error: string, page: string, next: string) {
  const query = new URLSearchParams({ error, ...(next !== '/' && { next }) });
  const response = NextResponse.redirect(new URL(`${ ERROR_PAGES[error] ?? page }?${ query.toString() }`, baseUrl()));
  response.cookies.delete({ name: STATE_COOKIE, path: '/api/auth' });
  return response;
}

// 로그인 수단의 동의 화면으로 보낸다
export function beginOAuth(request: NextRequest, name: string) {
  if (!isProvider(name)) return NextResponse.json({ message: 'Not found' }, { status: 404 });
  const provider = PROVIDERS[name];
  const params = request.nextUrl.searchParams;
  const mode = params.get('link') === 'true' ? 'link' : params.get('signup') === 'true' ? 'signup' : 'login';
  const { state, verifier, cookieValue } = createOAuthState(mode, params.get('next') ?? '/');
  const clientId = provider.clientId();
  if (!clientId || !provider.clientSecret()) return fail('auth_unavailable', mode === 'link' ? pathOf(params.get('next')) : `/${ mode }`, '/');
  const query = new URLSearchParams({
    client_id: clientId,
    scope: provider.scope,
    state,
    ...(provider.pkce && { response_type: 'code', redirect_uri: callbackUrl(name), code_challenge: challengeOf(verifier), code_challenge_method: 'S256' }),
  });
  const response = NextResponse.redirect(`${ provider.authorizeUrl }?${ query.toString() }`);
  response.cookies.set(STATE_COOKIE, cookieValue, stateCookieOptions(secure()));
  return response;
}

// 동의 화면에서 돌아온 요청을 확인하고 세션을 발급한다
export async function finishOAuth(request: NextRequest, name: string) {
  const params = request.nextUrl.searchParams;
  const flow = verifyOAuthState(params.get('state'), request.cookies.get(STATE_COOKIE)?.value);
  // 이 브라우저에서 시작하지 않은 응답은 받지 않는다 (로그인 CSRF 방지)
  if (!isProvider(name) || !flow) return fail('invalid_state', '/login', '/');
  // 연결 중 생긴 오류는 연결을 시작한 화면에서 보여 준다
  const linking = flow.mode === 'link';
  const page = linking ? pathOf(flow.next) : `/${ flow.mode }`;
  const back = linking ? '/' : flow.next;
  const secret = getSessionSecret();
  if (!secret || !PROVIDERS[name].clientSecret()) return fail('auth_unavailable', page, back);
  const code = params.get('code');
  if (!code) return fail(params.get('error') === 'access_denied' ? 'cancelled' : 'code_missing', page, back);
  try {
    const identity = await PROVIDERS[name].identify(code, callbackUrl(name), flow.verifier);
    if (typeof identity === 'string') return fail(identity, page, back);
    if (linking) {
      const user = await getCurrentUser();
      const problem = user ? await linkIdentity(name, identity, user.uid) : 'login_required';
      if (problem) return fail(problem, user ? page : '/login', back);
      const done = NextResponse.redirect(new URL(flow.next, baseUrl()));
      done.cookies.delete({ name: STATE_COOKIE, path: '/api/auth' });
      return done;
    }
    const account = await (flow.mode === 'signup' ? signUp : signIn)(name, identity);
    if (typeof account === 'string') return fail(account, page, flow.next);
    const response = NextResponse.redirect(new URL(flow.next, baseUrl()));
    response.cookies.set(SESSION_COOKIE, createSessionToken(account.uid, name, secret), sessionCookieOptions(secure()));
    response.cookies.set('user-info', JSON.stringify(toUserInfo(account.data)), { path: '/', maxAge: SESSION_MAX_AGE_SEC, secure: secure(), sameSite: 'lax' });
    [...LEGACY_COOKIES].forEach((cookie) => response.cookies.delete(cookie));
    response.cookies.delete({ name: STATE_COOKIE, path: '/api/auth' });
    return response;
  } catch (error) {
    console.error(`${ name } OAuth error:`, error);
    return fail('auth_failed', page, back);
  }
}
