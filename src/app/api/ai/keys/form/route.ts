import { randomBytes, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import type { AiProviderId } from '@diki/core';
import { AiRequestError, assertFormOrigin, assertRateLimit, clientFingerprint, isSecureRequest } from '@/lib/ai/guard';
import { keyPageHeaders, renderKeyEntryPage, CSRF_COOKIE_NAME, KEY_FORM_PATH, KEY_PAGE_PATH, safeReturnPath } from '@/lib/ai/keyEntryPage';
import { KEY_COOKIE_NAME, normalizeApiKey, sealBrowserKey, type KeyState } from '@/lib/ai/keyStore';
import { PROVIDER_ADAPTERS } from '@/lib/ai/providers';
import { generateWithSetupToken, LOCAL_CLAUDE_MODEL } from '@/lib/ai/providers/localClaude';
import { selectModels } from '@/lib/ai/providers/catalog';
import { loadKeyState, requireSecrets, saveKeyState } from '@/lib/ai/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

const MAX_FORM_BYTES = 4096;
const PROVIDER = 'anthropic';

const sameToken = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
};

function redirect(request: NextRequest, path: string): NextResponse {
  const response = NextResponse.redirect(new URL(path, request.url), 303);
  response.headers.set('Cache-Control', 'no-store, max-age=0');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.cookies.set(CSRF_COOKIE_NAME, '', { httpOnly: true, secure: isSecureRequest(request), sameSite: 'strict', path: KEY_FORM_PATH, maxAge: 0 });
  return response;
}

// 연결 화면의 Origin·CSRF를 검사하고 인증 확인 후 봉인한다
export async function POST(request: NextRequest) {
  let returnTo = safeReturnPath(null);
  let embedded = false;
  let theme: 'light' | 'dark' = 'light';
  const errorPath = (code: string) => `${ KEY_PAGE_PATH }?return=${ encodeURIComponent(returnTo) }&embedded=${ embedded ? '1' : '0' }&theme=${ theme }&error=${ code }`;
  try {
    assertFormOrigin(request);
    assertRateLimit('keys-write', clientFingerprint(request), 10, 60_000);
    if (!(request.headers.get('content-type') ?? '').startsWith('application/x-www-form-urlencoded')) throw new AiRequestError('bad_request');
    const raw = await request.text();
    if (Buffer.byteLength(raw) > MAX_FORM_BYTES) throw new AiRequestError('bad_request');
    const form = new URLSearchParams(raw);
    returnTo = safeReturnPath(form.get('return'));
    embedded = form.get('embedded') === '1';
    theme = form.get('theme') === 'dark' ? 'dark' : 'light';

    if (!sameToken(form.get('csrf') ?? '', request.cookies.get(CSRF_COOKIE_NAME)?.value ?? '')) {
      return redirect(request, errorPath('expired'));
    }
    const secrets = requireSecrets();
    const apiKey = normalizeApiKey(form.get('apiKey'));
    if (!apiKey) throw new AiRequestError('bad_request');

    const authType = form.get('authType') ?? 'api-key';
    if (authType !== 'api-key' && authType !== 'setup-token') throw new AiRequestError('bad_request');
    let models: string[];
    if (authType === 'setup-token') {
      await generateWithSetupToken(apiKey, {
        system: 'Return a JSON object with ok set to true.',
        user: 'Check connection.',
        schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false },
      });
      models = [LOCAL_CLAUDE_MODEL];
    } else {
      models = selectModels(PROVIDER, await PROVIDER_ADAPTERS[PROVIDER].listModels(apiKey));
    }
    if (!models.length) throw new AiRequestError('permission');

    // API 키는 봉인한 값만 응답 페이지가 브라우저 저장소에 넣는다. Setup token은 봉인 쿠키에 둔다
    const storedKey = authType === 'api-key' ? sealBrowserKey(apiKey, models[0], secrets, Date.now()) : null;
    const nonce = randomBytes(16).toString('base64');
    const response = new NextResponse(
      renderKeyEntryPage({ returnTo, csrf: '', nonce, embedded, theme, connected: true, storedKey }),
      { headers: keyPageHeaders(nonce, embedded) },
    );
    response.cookies.set(CSRF_COOKIE_NAME, '', { httpOnly: true, secure: isSecureRequest(request), sameSite: 'strict', path: KEY_FORM_PATH, maxAge: 0 });

    if (authType === 'setup-token') {
      const { state } = loadKeyState(request, secrets);
      saveKeyState(response, request, {
        keys: { ...state.keys, [PROVIDER]: { key: apiKey, model: models[0], addedAt: Date.now(), authType: 'setup-token' } },
        active: PROVIDER,
      }, secrets);
    } else if (request.cookies.get(KEY_COOKIE_NAME)) {
      // 이전에 쿠키에 저장한 Claude 인증 정보를 지운다
      const { state } = loadKeyState(request, secrets);
      const keys = { ...state.keys };
      delete keys[PROVIDER];
      const next: KeyState = { keys, active: (Object.keys(keys) as AiProviderId[])[0] ?? null };
      saveKeyState(response, request, next, secrets);
    }
    return response;
  } catch (error) {
    const code = error instanceof AiRequestError ? error.code : 'upstream';
    if (!(error instanceof AiRequestError)) console.error('[ai] key form error:', error instanceof Error ? error.name : typeof error);
    if (code === 'forbidden') return new NextResponse(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    return redirect(request, errorPath(code));
  }
}
