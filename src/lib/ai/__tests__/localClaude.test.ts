import { mkdtemp, writeFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AiRequestError } from '../guard';
import { generateWithSetupToken, buildCliArgs, buildCliEnv, isLocalClaudeEnabled, parseCliOutput } from '../providers/localClaude';

test('운영 환경에서는 활성화 설정과 setup-token을 모두 요구한다', () => {
  assert.equal(isLocalClaudeEnabled({ NODE_ENV: 'production', AI_LOCAL_CLAUDE: '1', CLAUDE_CODE_OAUTH_TOKEN: 'token' }), true);
  assert.equal(isLocalClaudeEnabled({ NODE_ENV: 'production', CLAUDE_CODE_OAUTH_TOKEN: 'token' }), false);
  assert.equal(isLocalClaudeEnabled({ NODE_ENV: 'production', AI_LOCAL_CLAUDE: '1', CLAUDE_CODE_OAUTH_TOKEN: '  ' }), false);
  assert.equal(isLocalClaudeEnabled({ NODE_ENV: 'production', AI_LOCAL_CLAUDE: '1' }), false);
  assert.equal(isLocalClaudeEnabled({ NODE_ENV: 'development', AI_LOCAL_CLAUDE: '1' }), true);
  assert.equal(isLocalClaudeEnabled({ NODE_ENV: 'development' }), false);
});

test('자식 프로세스에 서버 비밀값과 ANTHROPIC 변수를 넘기지 않는다', () => {
  const env = buildCliEnv({
    PATH: '/bin',
    HOME: '/h',
    CLAUDE_CODE_OAUTH_TOKEN: 'token',
    FIREBASE_PRIVATE_KEY: 'secret',
    AI_KEY_SEAL_SECRETS: 'secret',
    ANTHROPIC_API_KEY: 'secret',
    ANTHROPIC_AUTH_TOKEN: 'secret',
  });
  assert.deepEqual(env, { PATH: '/bin', HOME: '/h', CLAUDE_CODE_OAUTH_TOKEN: 'token' });
});

test('도구·설정·세션 저장을 끄고 답변을 명령줄에 넣지 않는다', () => {
  const args = buildCliArgs({ system: '규칙', schema: { type: 'object' } });
  assert.equal(args[args.indexOf('--tools') + 1], '');
  assert.equal(args[args.indexOf('--setting-sources') + 1], '');
  for (const flag of ['-p', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence']) assert.ok(args.includes(flag), flag);
});

test('구조화 결과와 사용량을 꺼낸다', () => {
  const result = parseCliOutput(JSON.stringify({
    subtype: 'success',
    is_error: false,
    structured_output: { ok: 1 },
    usage: { input_tokens: 2, cache_creation_input_tokens: 3, cache_read_input_tokens: 4, output_tokens: 5 },
  }));
  assert.deepEqual(result, { data: { ok: 1 }, usage: { inputTokens: 9, outputTokens: 5 } });
});

test('실패 응답을 오류 코드로 바꾼다', () => {
  const codeOf = (output: unknown) => {
    try {
      parseCliOutput(typeof output === 'string' ? output : JSON.stringify(output));
    } catch (error) {
      return (error as AiRequestError).code;
    }
    return null;
  };
  assert.equal(codeOf({ is_error: true, subtype: 'success', api_error_status: 401 }), 'invalid_key');
  assert.equal(codeOf({ is_error: true, subtype: 'success', api_error_status: 429 }), 'provider_rate_limited');
  assert.equal(codeOf({ is_error: true, subtype: 'error_during_execution' }), 'upstream');
  assert.equal(codeOf({ subtype: 'success', stop_reason: 'refusal' }), 'refused');
  assert.equal(codeOf({ subtype: 'success', stop_reason: 'max_tokens' }), 'bad_output');
  assert.equal(codeOf('not json'), 'upstream');
});

test('동시 사용자 토큰과 CLI 설정을 격리하고 임시 디렉터리를 지운다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'diki-cli-test-'));
  const executable = join(root, 'claude');
  const previous = process.env.CLAUDE_CLI_PATH;
  await writeFile(executable, `#!/usr/bin/env node
process.stdin.resume();
process.stdin.on('end', () => process.stdout.write(JSON.stringify({
  subtype: 'success', structured_output: {
    token: process.env.CLAUDE_CODE_OAUTH_TOKEN,
    home: process.env.HOME,
    config: process.env.CLAUDE_CONFIG_DIR,
    cwd: process.cwd(),
    apiKey: process.env.ANTHROPIC_API_KEY || null
  }
})));
`, { mode: 0o700 });
  process.env.CLAUDE_CLI_PATH = executable;
  try {
    const params = { system: 'test', user: 'test', schema: { type: 'object' } };
    const results = await Promise.all(['user-a', 'user-b'].map((token) => generateWithSetupToken(token, params)));
    const data = results.map((result) => result.data as Record<string, string | null>);
    assert.equal(data[0].token, 'user-a');
    assert.equal(data[1].token, 'user-b');
    assert.notEqual(data[0].home, data[1].home);
    for (const item of data) {
      assert.equal(item.home, item.config);
      assert.equal(item.apiKey, null);
      await assert.rejects(access(item.home as string));
    }
  } finally {
    if (previous === undefined) delete process.env.CLAUDE_CLI_PATH;
    else process.env.CLAUDE_CLI_PATH = previous;
    await rm(root, { recursive: true, force: true });
  }
});
