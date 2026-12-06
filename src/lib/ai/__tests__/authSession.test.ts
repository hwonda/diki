import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createOAuthState,
  createSessionToken,
  getSessionSecret,
  safeNext,
  verifyOAuthState,
  verifySessionToken,
  SESSION_MAX_AGE_SEC,
} from '../../auth/session';

const secret = 'a'.repeat(40);
const now = 1_700_000_000_000;

test('비밀값은 32자 이상이어야 한다', () => {
  assert.equal(getSessionSecret({ AUTH_SESSION_SECRET: 'short' }), null);
  assert.equal(getSessionSecret({}), null);
  assert.equal(getSessionSecret({ AUTH_SESSION_SECRET: secret }), secret);
});

test('세션: 서명한 값은 풀리고 만료되면 거부된다', () => {
  const token = createSessionToken('hwonda', 'github', secret, now);
  assert.deepEqual(verifySessionToken(token, secret, now + 1000), { uid: 'hwonda', provider: 'github', iat: now, exp: now + (SESSION_MAX_AGE_SEC * 1000) });
  assert.equal(verifySessionToken(token, secret, now + (SESSION_MAX_AGE_SEC * 1000)), null);
});

test('세션: 내용을 바꾸거나 다른 비밀값이면 거부된다', () => {
  const token = createSessionToken('hwonda', 'github', secret, now);
  const [, signature] = token.split('.');
  const forged = `${ Buffer.from(JSON.stringify({ uid: 'someone-else', provider: 'github', iat: now, exp: now + 999_999 })).toString('base64url') }.${ signature }`;
  assert.equal(verifySessionToken(forged, secret, now), null);
  assert.equal(verifySessionToken(token, 'b'.repeat(40), now), null);
  assert.equal(verifySessionToken(`${ token }.x`, secret, now), null);
  assert.equal(verifySessionToken('garbage', secret, now), null);
  assert.equal(verifySessionToken(undefined, secret, now), null);
});

test('OAuth state: 매번 다르고, 쿠키와 같을 때만 가입·로그인 구분과 돌아갈 주소를 돌려준다', () => {
  const a = createOAuthState('signup', '/learn?stage=basic');
  const b = createOAuthState('signup');
  assert.notEqual(a.state, b.state);
  assert.deepEqual(verifyOAuthState(a.state, a.cookieValue), { mode: 'signup', verifier: a.verifier, next: '/learn?stage=basic' });
  assert.equal(verifyOAuthState(b.state, b.cookieValue)?.next, '/');
  assert.equal(verifyOAuthState(createOAuthState('login').state, a.cookieValue), null);
  assert.equal(verifyOAuthState('login', 'login'), null);
  assert.equal(verifyOAuthState(a.state, undefined), null);
  assert.equal(verifyOAuthState(null, a.cookieValue), null);
});

test('돌아갈 주소: 사이트 밖으로 나가는 값은 홈으로 바꾼다', () => {
  assert.equal(safeNext('/learn/beginner/p1/a?x=1'), '/learn/beginner/p1/a?x=1');
  ['https://evil.example', '//evil.example', '/\\evil.example', 'learn', '', null, '/a\nb'].forEach((value) => assert.equal(safeNext(value), '/'));
  assert.equal(createOAuthState('login', '//evil.example').cookieValue.split('.')[3], Buffer.from('/').toString('base64url'));
});
