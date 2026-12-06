import 'server-only';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'diki-session';
export const STATE_COOKIE = 'diki-oauth-state';
export const LEGACY_COOKIES = ['user-token'];
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7;
const STATE_MAX_AGE_SEC = 60 * 10;
const MIN_SECRET_LENGTH = 32;

export type AuthProvider = 'github' | 'google';
export type AuthMode = 'login' | 'signup' | 'link';

export interface SessionPayload {
  uid: string;
  provider: AuthProvider;
  iat: number;
  exp: number;
}

export function getSessionSecret(env: Record<string, string | undefined> = process.env): string | null {
  const secret = env.AUTH_SESSION_SECRET;
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('base64url');

const sameText = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

export function createSessionToken(uid: string, provider: AuthProvider, secret: string, now = Date.now()): string {
  const payload: SessionPayload = { uid, provider, iat: now, exp: now + (SESSION_MAX_AGE_SEC * 1000) };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${ body }.${ sign(body, secret) }`;
}

// 서명이 맞고 만료되지 않은 세션만 돌려준다
export function verifySessionToken(token: string | undefined, secret: string, now = Date.now()): SessionPayload | null {
  if (!token) return null;
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra !== undefined || !sameText(signature, sign(body, secret))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<SessionPayload>;
    if (typeof payload.uid !== 'string' || !payload.uid) return null;
    if (payload.provider !== 'github' && payload.provider !== 'google') return null;
    if (typeof payload.exp !== 'number' || now >= payload.exp) return null;
    return payload as SessionPayload;
  } catch {
    return null;
  }
}

export function sessionCookieOptions(secure: boolean) {
  return { httpOnly: true, secure, sameSite: 'lax' as const, path: '/', maxAge: SESSION_MAX_AGE_SEC };
}

// 로그인 뒤 돌아갈 주소는 이 사이트 안의 경로만 허용한다
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || /^\/[/\\]/.test(value) || /[\u0000-\u001f]/.test(value)) return '/';
  return value;
}

export interface OAuthFlow {
  mode: AuthMode;
  verifier: string;
  next: string;
}

// OAuth state: 매번 새 난수를 만들고 가입·로그인 구분, PKCE 값, 돌아갈 주소를 함께 쿠키에 담는다
export function createOAuthState(mode: AuthMode, next = '/'): { state: string; verifier: string; cookieValue: string } {
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  return { state, verifier, cookieValue: [state, mode, verifier, Buffer.from(safeNext(next)).toString('base64url')].join('.') };
}

export function verifyOAuthState(param: string | null, cookieValue: string | undefined): OAuthFlow | null {
  if (!param || !cookieValue) return null;
  const [state, mode, verifier = '', next = ''] = cookieValue.split('.');
  if (!state || !sameText(param, state) || (mode !== 'signup' && mode !== 'login' && mode !== 'link')) return null;
  return { mode, verifier, next: safeNext(Buffer.from(next, 'base64url').toString('utf8')) };
}

export const challengeOf = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

export function stateCookieOptions(secure: boolean) {
  return { httpOnly: true, secure, sameSite: 'lax' as const, path: '/api/auth', maxAge: STATE_MAX_AGE_SEC };
}
