import 'server-only';

export const CSRF_COOKIE_NAME = 'diki_ai_csrf';
export const KEY_FORM_PATH = '/api/ai/keys/form';
export const KEY_PAGE_PATH = '/ai/keys';
const DEFAULT_RETURN = '/interview';
const CLAUDE_KEY_PAGE = 'https://platform.claude.com/settings/keys';
const API_KEY_STORAGE = 'diki-ai-api-key';

const ERROR_TEXT: Record<string, string> = {
  invalid_key: 'API 키 또는 setup token이 올바르지 않아요. 다시 확인해 주세요.',
  permission: '이 키로 사용할 수 있는 모델이 없거나 권한이 부족해요.',
  provider_rate_limited: 'Claude 사용 한도에 걸렸어요. 한도나 결제 상태를 확인해 주세요.',
  rate_limited: '요청이 많아요. 1분 뒤 다시 시도해 주세요.',
  bad_request: '입력값을 확인해 주세요.',
  expired: '페이지가 만료됐어요. 다시 입력해 주세요.',
  unavailable: '지금은 키를 등록할 수 없어요.',
  upstream: 'Claude와 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  timeout: 'Claude 응답이 너무 늦어요. 다시 시도해 주세요.',
};

// 같은 사이트의 상대 경로만 돌아갈 곳으로 허용한다 (//host, 역슬래시, 스킴 차단)
export function safeReturnPath(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length > 200) return DEFAULT_RETURN;
  if (!/^\/[A-Za-z0-9\-_/]*$/.test(raw) || raw.startsWith('//')) return DEFAULT_RETURN;
  return raw;
}

const escapeHtml = (text: string) => text
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

export function keyPageHeaders(nonce: string, embedded = false): Record<string, string> {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
    'Content-Security-Policy': [
      'default-src \'none\'',
      `style-src 'nonce-${ nonce }'`,
      `script-src 'nonce-${ nonce }'`,
      'img-src \'none\'',
      'form-action \'self\'',
      embedded ? 'frame-ancestors \'self\'' : 'frame-ancestors \'none\'',
      'base-uri \'none\'',
    ].join('; '),
    'X-Frame-Options': embedded ? 'SAMEORIGIN' : 'DENY',
    'X-Content-Type-Options': 'nosniff',
    // no-referrer 면 폼 전송의 Origin 이 null 이 되어 출처 검사에 막힌다. 외부로는 여전히 리퍼러를 보내지 않는다
    'Referrer-Policy': 'same-origin',
  };
}

interface KeyPageOptions {
  returnTo: string;
  csrf: string;
  nonce: string;
  error?: string | null;
  embedded?: boolean;
  theme?: 'light' | 'dark';
  connected?: boolean;
  storedKey?: { sealed: string; masked: string; model: string; addedAt: number; expiresAt: number } | null;
}

// 인라인 스크립트 안에 넣는 값이 script 태그를 닫지 못하게 한다
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

// 외부 스크립트·Next 번들 없이 순수 HTML 폼만 내보낸다. 입력한 키는 이 문서와 서버 사이에서만 오간다
export function renderKeyEntryPage({ returnTo, csrf, nonce, error, embedded = false, theme = 'light', connected = false, storedKey = null }: KeyPageOptions): string {
  const errorText = error ? ERROR_TEXT[error] ?? ERROR_TEXT.upstream : '';

  return `<!doctype html>
<html lang="ko" class="${ theme === 'dark' ? 'dark' : 'light' }${ embedded ? ' embedded' : '' }">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Claude 연결 · Diki</title>
<style nonce="${ nonce }">
  :root { color-scheme: light; --bg: #f8f8f8; --text: rgb(5, 5, 5); --sub: rgb(95, 95, 95); --border: #cccccc; --primary: #0099cc; --on-primary: #f8f8f8; --error: #e60000; --surface: rgb(245, 245, 245); --raised: rgb(230, 230, 230); --line: #efefef; --tint: rgba(0,153,204,.2); }
  .dark { color-scheme: dark; --bg: #121212; --text: rgb(251,251,251); --sub: rgb(165,165,165); --border: #666666; --primary: #33cfff; --on-primary: #121212; --error: #f87171; --surface: rgb(30,30,30); --raised: rgb(50,50,50); --line: #1f1f1f; --tint: rgba(51,207,255,.2); }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font-family: 'Pretendard', -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', sans-serif; }
  main { max-width: 520px; margin: 0 auto; padding: 28px 24px; }
  .eyebrow { color: var(--primary); font-size: 12px; font-weight: 700; letter-spacing: .04em; margin-bottom: 10px; }
  h1 { font-size: 24px; line-height: 1.4; letter-spacing: -.03em; margin: 0 0 8px; }
  p { color: var(--sub); font-size: 13px; line-height: 1.7; margin: 0; word-break: keep-all; }
  .guide { margin-top: 24px; padding: 20px; border-radius: 16px; background: var(--surface); }
  .guide strong { display: block; font-size: 14px; margin-bottom: 8px; }
  .command { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 12px 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--bg); color: var(--text); font-size: 13px; }
  .command code { user-select: all; }
  .copy-button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 76px; padding: 6px 8px; border-radius: 6px; background: transparent; color: var(--sub); font-size: 12px; }
  .copy-button:hover { color: var(--primary); background: var(--tint); }
  .copy-button svg { width: 16px; height: 16px; flex: none; }
  .issue-key { display: flex; align-items: center; justify-content: space-between; margin-top: 14px; padding: 12px 14px; border: 1px solid var(--primary); border-radius: 10px; background: var(--tint); font-size: 14px; font-weight: 600; text-decoration: none; }
  .issue-key:hover { background: var(--bg); }
  form { margin-top: 24px; display: grid; gap: 18px; }
  label { display: grid; gap: 8px; font-size: 13px; font-weight: 600; }
  input[type=password] { width: 100%; padding: 12px 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg); color: var(--text); font: inherit; font-size: 14px; }
  input::placeholder { color: var(--sub); font-weight: 400; }
  select:focus-visible, input:focus-visible, button:focus-visible, a:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
  button { padding: 14px; border: 0; border-radius: 12px; background: var(--primary); color: var(--on-primary); font-size: 14px; font-weight: 700; cursor: pointer; }
  button:hover { opacity: .9; }
  .error { color: var(--error); font-size: 13px; border: 1px solid currentColor; border-radius: 12px; padding: 12px; }
  .notes { margin-top: 20px; display: grid; gap: 6px; }
  .notes p { font-size: 12px; }
  a { color: var(--primary); text-underline-offset: 3px; }
  .links { margin-top: 24px; padding-top: 18px; border-top: 1px solid var(--line); display: flex; justify-content: space-between; gap: 16px; font-size: 13px; }
  .success { margin: 24px 0; padding: 24px; border-radius: 16px; background: var(--surface); }
  .embedded body { background: var(--surface); }
  .embedded main { padding: 4px 4px 12px; }
  .embedded .eyebrow, .embedded h1, .embedded .links { display: none; }
  .embedded .guide { background: var(--raised); margin-top: 0; padding: 16px; }
  .embedded form { gap: 14px; margin-top: 18px; }
  .embedded .command { margin: 8px 0; }
  .embedded .notes { margin-top: 14px; gap: 4px; }
  .auth-options { border: 0; padding: 4px; margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 4px; background: var(--bg); border-radius: 12px; }
  .auth-options legend { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .auth-options label { position: relative; display: block; cursor: pointer; }
  .auth-options input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .auth-options span { display: block; text-align: center; padding: 11px 8px; border-radius: 9px; color: var(--sub); font-size: 13px; font-weight: 600; }
  .auth-options input:checked + span { background: var(--tint); color: var(--primary); box-shadow: inset 0 0 0 1px var(--primary); }
  .auth-options input:focus-visible + span { outline: 2px solid var(--primary); outline-offset: 1px; }
  .guides { display: grid; }
  .guides .guide { grid-area: 1 / 1; }
  .api-guide { visibility: hidden; display: flex; flex-direction: column; gap: 8px; }
  .api-guide strong { margin-bottom: 0; }
  .api-guide .issue-key { margin-top: auto; padding: 16px; }
  main:has(input[value="api-key"]:checked) .token-guide { visibility: hidden; }
  main:has(input[value="api-key"]:checked) .api-guide { visibility: visible; }
  @media (max-width: 380px) { main { padding: 24px 18px; } .guide { padding: 16px; } }
</style>
</head>
<body>
<main>
  <p class="eyebrow">DIKI · AI 피드백</p>
  ${ connected ? `
  <h1>Claude가 연결됐어요</h1>
  <div class="success"><p>이제 면접 답변에 AI 피드백을 받을 수 있어요.<br>연결 상태를 반영하고 있어요.</p></div>
  <div class="links"><a href="${ escapeHtml(returnTo) }">면접으로 돌아가기</a></div>
  ` : `
  <h1>Claude 연결</h1>
  <p>내 Claude 계정으로 면접 답변을 다듬어 보세요.</p>
  <form method="post" action="${ KEY_FORM_PATH }" autocomplete="off">
    <input type="hidden" name="csrf" value="${ escapeHtml(csrf) }">
    <input type="hidden" name="embedded" value="${ embedded ? '1' : '0' }">
    <input type="hidden" name="theme" value="${ theme === 'dark' ? 'dark' : 'light' }">
    <input type="hidden" name="return" value="${ escapeHtml(returnTo) }">
    <fieldset class="auth-options"><legend>연결 방식</legend>
      <label><input type="radio" name="authType" value="setup-token" checked><span>Setup token</span></label>
      <label><input type="radio" name="authType" value="api-key"><span>API 키</span></label>
    </fieldset>
  <div class="guides">
  <div class="guide token-guide">
    <strong>Setup token 발급하기</strong>
    <p>Claude Code가 설치된 컴퓨터의 터미널에서 아래 명령어를 실행하세요.</p>
    <div class="command"><code>claude setup-token</code><button type="button" class="copy-button" id="copy-command" aria-label="claude setup-token 복사"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span aria-live="polite">복사</span></button></div>
    <p>발급된 토큰을 복사해 아래에 붙여넣으면 돼요.</p>
  </div>
  <div class="guide api-guide"><strong>API 키 연결하기</strong><p>Claude Console에서 발급한 API 키를 입력하세요. API 사용료는 별도로 청구돼요.</p><a class="issue-key" href="${ CLAUDE_KEY_PAGE }" target="_blank" rel="noopener noreferrer"><span>Claude Console에서 API 키 발급받기</span><span aria-hidden="true">↗</span></a></div>
  </div>
    <label>
      Setup token 또는 API 키
      <input type="password" name="apiKey" placeholder="발급한 토큰 또는 API 키를 붙여넣으세요" required autocomplete="off" autocapitalize="off" spellcheck="false" data-1p-ignore data-lpignore="true">
    </label>
    ${ errorText ? `<p class="error" role="alert">${ escapeHtml(errorText) }</p>` : '' }
    <button type="submit">연결 확인 후 저장</button>
  </form>
  <div class="notes">
    <p>연결 확인에는 잠시 시간이 걸리며, 본인 계정의 사용량에 포함돼요.</p>
    <p>인증 정보는 암호화해 이 브라우저에 3일 보관하고, Diki DB에는 저장하지 않아요.</p>
    <p>사용 한도를 낮게 정한 전용 키를 권장해요. 공용 PC에서는 사용 후 연결을 해제해 주세요.</p>
    <p>답변은 Anthropic으로 전송되고, 본인 계정의 사용 한도 또는 API 요금이 적용돼요.</p>
  </div>
  <div class="links">
    <a href="${ escapeHtml(returnTo) }">${ embedded ? '면접 화면으로' : '돌아가기' }</a>
    <a href="${ CLAUDE_KEY_PAGE }" target="_blank" rel="noopener noreferrer">API 키 발급받기</a>
  </div>
  ` }
</main>
${ !connected ? `<script nonce="${ nonce }">
const copyButton = document.getElementById('copy-command');
let copyReset;
copyButton.addEventListener('click', async () => {
  const label = copyButton.querySelector('span');
  try {
    await navigator.clipboard.writeText('claude setup-token');
    label.textContent = '복사됨';
    copyButton.setAttribute('aria-label', '명령어 복사됨');
  } catch {
    label.textContent = '복사 실패';
    copyButton.setAttribute('aria-label', '복사 실패. 명령어를 직접 선택해 복사해 주세요.');
  }
  clearTimeout(copyReset);
  copyReset = setTimeout(() => {
    label.textContent = '복사';
    copyButton.setAttribute('aria-label', 'claude setup-token 복사');
  }, 2000);
});
</script>` : '' }
${ connected ? `<script nonce="${ nonce }">
try {
  const storedKey = ${ scriptJson(storedKey) };
  if (storedKey) window.localStorage.setItem(${ scriptJson(API_KEY_STORAGE) }, JSON.stringify(storedKey));
  else window.localStorage.removeItem(${ scriptJson(API_KEY_STORAGE) });
  ${ embedded ? 'window.parent.postMessage({type:\'diki:claude-connected\'}, window.location.origin);' : `window.location.replace(${ scriptJson(`${ returnTo }?ai=saved`) });` }
} catch {
  document.querySelector('.success p').textContent = '브라우저 저장소에 저장하지 못했어요. 저장소 설정을 확인한 뒤 다시 시도해 주세요.';
}
</script>` : '' }
</body>
</html>`;
}
