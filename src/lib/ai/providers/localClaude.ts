import 'server-only';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { extractJson } from '@diki/core';
import { AiRequestError, type AiErrorCode } from '../guard';
import { CLAUDE_DEFAULT_MODEL } from './catalog';
import type { GenerateJsonParams, GenerateJsonResult } from './types';

export const LOCAL_CLAUDE_MODEL = CLAUDE_DEFAULT_MODEL;
const LOCAL_TIMEOUT_MS = 120_000;
const CHILD_ENV_NAMES = ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'TMPDIR', 'CLAUDE_CODE_OAUTH_TOKEN'];

// 운영에서는 명시적 활성화와 setup-token이 모두 필요하다
export function isLocalClaudeEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.AI_LOCAL_CLAUDE !== '1') return false;
  return env.NODE_ENV !== 'production' || Boolean(env.CLAUDE_CODE_OAUTH_TOKEN?.trim());
}

// 서버 비밀값을 넘기지 않고, ANTHROPIC_* 가 구독 인증보다 우선하지 않게 필요한 값만 고른다
export function buildCliEnv(env: Record<string, string | undefined>): Record<string, string> {
  const picked: Record<string, string> = {};
  for (const name of CHILD_ENV_NAMES) {
    const value = env[name];
    if (value) picked[name] = value;
  }
  return picked;
}

export function buildCliArgs({ system, schema }: Pick<GenerateJsonParams, 'system' | 'schema'>): string[] {
  return [
    '-p',
    '--output-format',
    'json',
    '--json-schema',
    JSON.stringify(schema),
    '--system-prompt',
    system,
    '--model',
    LOCAL_CLAUDE_MODEL,
    '--tools',
    '',
    '--setting-sources',
    '',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
  ];
}

const STATUS_ERRORS: Record<number, AiErrorCode> = {
  401: 'invalid_key',
  403: 'permission',
  429: 'provider_rate_limited',
};

export function parseCliOutput(stdout: string): GenerateJsonResult {
  let output: Record<string, unknown>;
  try {
    output = JSON.parse(stdout);
  } catch {
    throw new AiRequestError('upstream');
  }
  if (output.is_error || output.subtype !== 'success') {
    throw new AiRequestError(STATUS_ERRORS[Number(output.api_error_status)] ?? 'upstream');
  }
  if (output.stop_reason === 'refusal') throw new AiRequestError('refused');
  if (output.stop_reason === 'max_tokens') throw new AiRequestError('bad_output');

  const usage = (output.usage ?? {}) as Record<string, number | undefined>;
  return {
    data: output.structured_output ?? extractJson(typeof output.result === 'string' ? output.result : ''),
    usage: {
      inputTokens: (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
      outputTokens: usage.output_tokens ?? 0,
    },
  };
}

// 답변은 명령줄에 남지 않게 표준 입력으로 넘긴다. 도구가 꺼져 있어 답변 속 지시로 파일이나 명령에 접근할 수 없다
function runClaude({ system, user, schema }: Pick<GenerateJsonParams, 'system' | 'user' | 'schema'>, env: Record<string, string>, cwd: string): Promise<GenerateJsonResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.CLAUDE_CLI_PATH || 'claude', buildCliArgs({ system, schema }), {
      cwd,
      env: env as NodeJS.ProcessEnv,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    let stdout = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, LOCAL_TIMEOUT_MS);

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stdin.on('error', () => undefined);
    child.on('error', (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(new AiRequestError(error.code === 'ENOENT' ? 'unavailable' : 'upstream'));
    });
    child.on('close', () => {
      clearTimeout(timer);
      if (timedOut) {
        reject(new AiRequestError('timeout'));
        return;
      }
      try {
        resolve(parseCliOutput(stdout));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(user);
  });
}

export function generateWithLocalClaude(params: Pick<GenerateJsonParams, 'system' | 'user' | 'schema'>): Promise<GenerateJsonResult> {
  return runClaude(params, buildCliEnv(process.env), tmpdir());
}

// 사용자마다 CLI 홈과 설정을 격리하고 종료 후 지운다
export async function generateWithSetupToken(token: string, params: Pick<GenerateJsonParams, 'system' | 'user' | 'schema'>): Promise<GenerateJsonResult> {
  const directory = await mkdtemp(join(tmpdir(), 'diki-claude-'));
  try {
    return await runClaude(params, {
      ...buildCliEnv(process.env),
      HOME: directory,
      CLAUDE_CONFIG_DIR: directory,
      CLAUDE_CODE_OAUTH_TOKEN: token,
    }, directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
