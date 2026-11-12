import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { parseSealSecrets, seal } from '../seal';
import { decodeKeyState, encodeKeyState, keyCookieOptions, KEY_COOKIE_MAX_AGE_SEC, normalizeApiKey, sealBrowserKey, toPublicState, unsealBrowserKey, type KeyState } from '../keyStore';

const secrets = parseSealSecrets(`k1:${ randomBytes(32).toString('base64') }`);
const now = 1_700_000_000_000;
const anthropicKey = 'sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ012345';
const state: KeyState = {
  keys: { anthropic: { key: anthropicKey, model: 'claude-opus-5-5', addedAt: now } },
  active: 'anthropic',
};

test('쿠키 상태를 봉인했다 풀면 같고, 3일 뒤에는 비어 있다', () => {
  const token = encodeKeyState(state, secrets, now);
  const decoded = decodeKeyState(token, secrets, now + 1000);
  assert.deepEqual(decoded.state, state);
  assert.equal(decoded.expiresAt, now + (KEY_COOKIE_MAX_AGE_SEC * 1000));
  assert.deepEqual(decodeKeyState(token, secrets, now + (KEY_COOKIE_MAX_AGE_SEC * 1000) + 1).state, { keys: {}, active: null });
});

test('공개 상태에는 키 원문이 없고 가린 값만 있다', () => {
  const pub = toPublicState(state, null);
  assert.ok(!JSON.stringify(pub).includes(anthropicKey));
  assert.equal(pub.providers[0].masked, 'sk-a…2345');
  assert.equal(pub.active, 'anthropic');
});

test('알 수 없는 회사·형식이 틀린 항목은 버리고, 없는 회사는 active 가 되지 않는다', () => {
  const token = encodeKeyState({
    keys: { anthropic: state.keys.anthropic, evil: { key: 'x', model: 'y', addedAt: 1 } } as unknown as KeyState['keys'],
    active: 'openai',
  }, secrets, now);
  const decoded = decodeKeyState(token, secrets, now);
  assert.deepEqual(Object.keys(decoded.state.keys), ['anthropic']);
  assert.equal(decoded.state.active, null);
});

test('키 입력 검사: 짧은 값은 허용하고 빈 값·공백·제어문자·너무 긴 값은 거부', () => {
  assert.equal(normalizeApiKey(`  ${ anthropicKey }  `), anthropicKey);
  assert.equal(normalizeApiKey('sk-short'), 'sk-short');
  assert.equal(normalizeApiKey('   '), null);
  assert.equal(normalizeApiKey('a'.repeat(512)), 'a'.repeat(512));
  assert.equal(normalizeApiKey('sk-ant-api03-ABCDEF GHIJKLMNOPQRSTUVWX'), null);
  assert.equal(normalizeApiKey('sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUV\nX'), null);
  assert.equal(normalizeApiKey('a'.repeat(513)), null);
  assert.equal(normalizeApiKey(123), null);
});

test('쿠키 옵션: httpOnly·SameSite=Strict·경로 제한', () => {
  const options = keyCookieOptions(true);
  assert.equal(options.httpOnly, true);
  assert.equal(options.secure, true);
  assert.equal(options.sameSite, 'strict');
  assert.equal(options.path, '/api/ai');
});

test('사용자 setup token은 암호화 왕복 후 유지되고 공개 응답에서는 가려진다', () => {
  const personal: KeyState = {
    active: 'anthropic',
    keys: { anthropic: { key: anthropicKey, authType: 'setup-token', model: 'claude-opus-5-5', addedAt: now } },
  };
  const encoded = encodeKeyState(personal, secrets, now);
  assert.ok(!encoded.includes(anthropicKey));
  const decoded = decodeKeyState(encoded, secrets, now).state;
  assert.deepEqual(decoded, personal);
  const publicState = toPublicState(decoded, null);
  assert.equal(publicState.providers[0].authType, 'setup-token');
  assert.ok(!JSON.stringify(publicState).includes(anthropicKey));
});

test('기존 30일 쿠키도 발급 후 3일까지만 허용한다', () => {
  const oldExpiry = now + (30 * 24 * 60 * 60 * 1000);
  const token = seal({ ...state, exp: oldExpiry }, secrets, 'ai-keys', oldExpiry);
  assert.equal(KEY_COOKIE_MAX_AGE_SEC, 259200);
  assert.equal(decodeKeyState(token, secrets, now).expiresAt, now + (259200 * 1000));
  assert.deepEqual(decodeKeyState(token, secrets, now + (259200 * 1000)).state, { keys: {}, active: null });
});

test('브라우저 저장값: 원문 키가 없고 서버에서만 풀리며 3일 뒤 만료된다', () => {
  const stored = sealBrowserKey(anthropicKey, 'claude-opus-5-5', secrets, now);
  assert.ok(!JSON.stringify(stored).includes(anthropicKey));
  assert.ok(!Buffer.from(stored.sealed.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('latin1').includes(anthropicKey));
  assert.deepEqual(unsealBrowserKey(stored.sealed, secrets, now + 1000), { key: anthropicKey, model: 'claude-opus-5-5' });
  assert.equal(unsealBrowserKey(stored.sealed, secrets, stored.expiresAt), null);
  assert.equal(stored.expiresAt, now + (KEY_COOKIE_MAX_AGE_SEC * 1000));
});

test('브라우저 저장값: 변조·다른 비밀값·쿠키 값은 풀리지 않는다', () => {
  const stored = sealBrowserKey(anthropicKey, 'claude-opus-5-5', secrets, now);
  const flipped = `${ stored.sealed.slice(0, -2) }${ stored.sealed.endsWith('AA') ? 'BB' : 'AA' }`;
  assert.equal(unsealBrowserKey(flipped, secrets, now), null);
  assert.equal(unsealBrowserKey(stored.sealed, parseSealSecrets(`k1:${ randomBytes(32).toString('base64') }`), now), null);
  assert.equal(unsealBrowserKey(encodeKeyState(state, secrets, now), secrets, now), null);
  assert.equal(unsealBrowserKey('not-a-token', secrets, now), null);
});
