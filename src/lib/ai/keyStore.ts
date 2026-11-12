import 'server-only';
import { isAiProviderId, maskApiKey, type AiProviderId } from '@diki/core';
import { seal, unseal, type SealSecret } from './seal';

export const KEY_COOKIE_NAME = 'diki_ai_keys';
export const KEY_COOKIE_PATH = '/api/ai';
export const KEY_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 3;
const COOKIE_AAD = 'ai-keys';
const BROWSER_KEY_AAD = 'ai-browser-key';
const MAX_KEY_CHARS = 512;

export interface StoredProviderKey {
  authType?: 'setup-token';
  key: string;
  model: string;
  addedAt: number;
}

export interface KeyState {
  keys: Partial<Record<AiProviderId, StoredProviderKey>>;
  active: AiProviderId | null;
}

export interface PublicKeyState {
  providers: { id: AiProviderId; masked: string; model: string; addedAt: number; authType?: 'setup-token' }[];
  active: AiProviderId | null;
  expiresAt: number | null;
}

export const EMPTY_KEY_STATE: KeyState = { keys: {}, active: null };

// 키는 출력 가능한 ASCII만 허용한다. 공백·줄바꿈이 섞인 붙여넣기와 쿠키에 담을 수 없는 길이는 거부한다
export function normalizeApiKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim();
  if (!key || key.length > MAX_KEY_CHARS || !/^[\x21-\x7e]+$/.test(key)) return null;
  return key;
}

function isStoredKey(value: unknown): value is StoredProviderKey {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.key === 'string' && typeof v.model === 'string' && typeof v.addedAt === 'number' && (v.authType === undefined || v.authType === 'setup-token');
}

export function decodeKeyState(token: string | undefined, secrets: SealSecret[], now: number): { state: KeyState; expiresAt: number | null } {
  const data = unseal<{ keys?: unknown; active?: unknown; exp?: unknown; issuedAt?: unknown }>(token, secrets, COOKIE_AAD, now);
  if (!data || !data.keys || typeof data.keys !== 'object') return { state: EMPTY_KEY_STATE, expiresAt: null };
  const issuedAt = typeof data.issuedAt === 'number' ? data.issuedAt : Number(data.exp) - (30 * 24 * 60 * 60 * 1000);
  const expiresAt = Math.min(Number(data.exp), issuedAt + (KEY_COOKIE_MAX_AGE_SEC * 1000));
  if (!Number.isFinite(expiresAt) || now >= expiresAt) return { state: EMPTY_KEY_STATE, expiresAt: null };
  const keys: KeyState['keys'] = {};
  for (const [id, value] of Object.entries(data.keys as Record<string, unknown>)) {
    if (isAiProviderId(id) && isStoredKey(value) && (value.authType !== 'setup-token' || id === 'anthropic')) keys[id] = value;
  }
  const active = isAiProviderId(data.active) && keys[data.active] ? data.active : null;
  return { state: { keys, active }, expiresAt };
}

// 봉인 안에도 만료 시각을 넣어, 쿠키 Max-Age 를 조작해도 서버가 만료를 강제한다
export function encodeKeyState(state: KeyState, secrets: SealSecret[], now: number): string {
  const exp = now + (KEY_COOKIE_MAX_AGE_SEC * 1000);
  return seal({ keys: state.keys, active: state.active, issuedAt: now, exp }, secrets, COOKIE_AAD, exp);
}

export interface BrowserStoredKey {
  sealed: string;
  masked: string;
  model: string;
  addedAt: number;
  expiresAt: number;
}

// 브라우저 저장소에는 봉인한 값만 둔다. 스크립트가 읽어도 서버 비밀값 없이는 원문 키를 알 수 없다
export function sealBrowserKey(key: string, model: string, secrets: SealSecret[], now: number): BrowserStoredKey {
  const expiresAt = now + (KEY_COOKIE_MAX_AGE_SEC * 1000);
  return {
    sealed: seal({ key, model, exp: expiresAt }, secrets, BROWSER_KEY_AAD, expiresAt),
    masked: maskApiKey(key),
    model,
    addedAt: now,
    expiresAt,
  };
}

export function unsealBrowserKey(token: string, secrets: SealSecret[], now: number): { key: string; model: string } | null {
  const data = unseal<{ key?: unknown; model?: unknown; exp?: unknown }>(token, secrets, BROWSER_KEY_AAD, now);
  if (!data || typeof data.key !== 'string' || typeof data.model !== 'string' || typeof data.exp !== 'number' || now >= data.exp) return null;
  return { key: data.key, model: data.model };
}

export function toPublicState(state: KeyState, expiresAt: number | null): PublicKeyState {
  const providers = (Object.entries(state.keys) as [AiProviderId, StoredProviderKey][])
    .map(([id, value]) => ({ id, masked: maskApiKey(value.key), model: value.model, addedAt: value.addedAt, ...(value.authType ? { authType: value.authType } : {}) }));
  return { providers, active: state.active, expiresAt };
}

export function keyCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: 'strict' as const,
    path: KEY_COOKIE_PATH,
    maxAge: KEY_COOKIE_MAX_AGE_SEC,
  };
}
