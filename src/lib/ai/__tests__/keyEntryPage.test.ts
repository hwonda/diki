import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyPageHeaders, renderKeyEntryPage, safeReturnPath } from '../keyEntryPage';

test('돌아갈 경로는 같은 사이트 상대 경로만 허용한다', () => {
  assert.equal(safeReturnPath('/interview/ds/ml-fundamentals/machine-learning'), '/interview/ds/ml-fundamentals/machine-learning');
  for (const bad of ['//evil.example', 'https://evil.example', '/\\evil.example', 'javascript:alert(1)', '/a?b=1', '/a#x', '', null, 'x'.repeat(201)]) {
    assert.equal(safeReturnPath(bad), '/interview', String(bad));
  }
});

test('입력값은 이스케이프하고 nonce 복사 스크립트만 제공한다', () => {
  const html = renderKeyEntryPage({ returnTo: '/interview', csrf: '"><script>alert(1)</script>', nonce: 'n0nce', error: 'invalid_key' });
  assert.ok(html.includes('<script nonce="n0nce">'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&quot;&gt;&lt;script&gt;'));
  assert.ok(html.includes('type="password" name="apiKey"'));
  assert.ok(html.includes('action="/api/ai/keys/form"'));
  assert.ok(html.includes('API 키 또는 setup token이 올바르지 않아요'));
});

test('키 입력 화면에는 Claude 만 있고 다른 회사 선택이 없다', () => {
  const html = renderKeyEntryPage({ returnTo: '/interview', csrf: 'c', nonce: 'n' });
  assert.ok(html.includes('Claude 연결'));
  assert.ok(!/GPT|Gemini|<select/.test(html));
});

test('키 입력칸에 글자 수 제한이 없다', () => {
  const html = renderKeyEntryPage({ returnTo: '/interview', csrf: 'c', nonce: 'n' });
  assert.ok(!/minlength|maxlength/.test(html));
});

test('연결 완료 페이지: API 키만 저장소에 넣고 스크립트 탈출을 막는다', () => {
  const stored = renderKeyEntryPage({ returnTo: '/interview', csrf: '', nonce: 'n', connected: true, storedKey: { sealed: 'a</script><b', masked: 'm', model: 'm', addedAt: 1, expiresAt: 2 } });
  assert.ok(stored.includes('localStorage.setItem'));
  assert.ok(!stored.includes('a</script>'));
  assert.ok(stored.includes('location.replace("/interview?ai=saved")'));

  const token = renderKeyEntryPage({ returnTo: '/interview', csrf: '', nonce: 'n', connected: true, embedded: true });
  assert.ok(token.includes('const storedKey = null'));
  assert.ok(token.includes('localStorage.removeItem'));
  assert.ok(token.includes('diki:claude-connected'));
});

test('보안 헤더: 스크립트 금지·프레임 금지·캐시 금지', () => {
  const headers = keyPageHeaders('abc');
  assert.match(headers['Content-Security-Policy'], /default-src 'none'/);
  assert.match(headers['Content-Security-Policy'], /frame-ancestors 'none'/);
  assert.match(headers['Content-Security-Policy'], /form-action 'self'/);
  assert.match(headers['Content-Security-Policy'], /script-src 'nonce-abc'/);
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.match(headers['Cache-Control'], /no-store/);
  assert.equal(headers['Referrer-Policy'], 'same-origin');
});

test('setup token 발급 안내와 연결 방식 선택을 제공한다', () => {
  const html = renderKeyEntryPage({ returnTo: '/interview', csrf: 'c', nonce: 'n' });
  assert.ok(html.includes('claude setup-token'));
  assert.ok(html.includes('name="authType"'));
  assert.ok(html.includes('value="setup-token"'));
  assert.ok(html.includes('value="api-key"'));
});

test('모달과 테마는 폼에 유지하고 입력 화면에서는 nonce 스크립트만 허용한다', () => {
  const html = renderKeyEntryPage({ returnTo: '/interview', csrf: 'c', nonce: 'n', embedded: true, theme: 'dark' });
  assert.ok(html.includes('class="dark embedded"'));
  assert.ok(html.includes('name="embedded" value="1"'));
  assert.ok(html.includes('name="theme" value="dark"'));
  assert.ok(html.includes('<script nonce="n">'));
});

test('성공 모달만 nonce 스크립트로 완료를 알리고 인증 입력값을 렌더링하지 않는다', () => {
  const html = renderKeyEntryPage({ returnTo: '/interview', csrf: '', nonce: 'completion', embedded: true, connected: true });
  assert.ok(html.includes('Claude가 연결됐어요'));
  assert.ok(html.includes('window.parent.postMessage({type:\'diki:claude-connected\'}, window.location.origin);'));
  assert.ok(!html.includes('name="apiKey"'));
  assert.match(keyPageHeaders('completion', true)['Content-Security-Policy'], /script-src 'nonce-completion'/);
});

test('내부 모달만 같은 출처 프레임을 허용한다', () => {
  const headers = keyPageHeaders('n', true);
  assert.match(headers['Content-Security-Policy'], /frame-ancestors 'self'/);
  assert.equal(headers['X-Frame-Options'], 'SAMEORIGIN');
  assert.match(headers['Content-Security-Policy'], /script-src 'nonce-n'/);
});
