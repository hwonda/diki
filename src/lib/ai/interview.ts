import 'server-only';
import { buildInterview, interviewRoles, type AiProviderId, type InterviewContent, type InterviewPromptInput, type RoleId } from '@diki/core';
import type { NextRequest } from 'next/server';
import { getTerm } from '@/content/terms';
import { AI_KEY_HEADER, AiRequestError } from './guard';
import { isMockEnabled } from './mock';
import { PROVIDER_ADAPTERS } from './providers';
import { generateWithLocalClaude, generateWithSetupToken, isLocalClaudeEnabled, LOCAL_CLAUDE_MODEL } from './providers/localClaude';
import type { GenerateJsonParams, GenerateJsonResult } from './providers/types';
import { KEY_COOKIE_NAME, unsealBrowserKey } from './keyStore';
import { loadKeyState, requireSecrets } from './session';

const RELEVANCE_KEY: Record<RoleId, 'scientist' | 'engineer' | 'analyst'> = { ds: 'scientist', de: 'engineer', da: 'analyst' };

// 코스에 실제로 있는 Step 만 허용하고, 질문·평가 항목은 서버가 콘텐츠에서 만든다
export function loadInterviewStep(body: Record<string, unknown>): { input: InterviewPromptInput; content: InterviewContent } {
  const { role: roleId, phaseId, stepId } = body;
  const role = interviewRoles.find((r) => r.id === roleId);
  const phase = role?.phases.find((p) => p.id === phaseId);
  if (!role || !phase || typeof stepId !== 'string' || !phase.steps.includes(stepId)) throw new AiRequestError('bad_request');
  const term = getTerm(stepId);
  if (!term) throw new AiRequestError('bad_request');
  const content = buildInterview(term, role.id);
  return {
    content,
    input: { role, term, content, relevance: term.relevance?.[RELEVANCE_KEY[role.id]]?.description ?? '' },
  };
}

type GenerateParams = Omit<GenerateJsonParams, 'apiKey' | 'model'>;

export type AiRunner =
  | { kind: 'mock' }
  | { kind: 'live'; provider: AiProviderId | 'local'; model: string; generate: (params: GenerateParams)=> Promise<GenerateJsonResult> };

// 사용자 연결이 서버 기본 연결보다 우선한다
export function resolveAiRunner(request: NextRequest): AiRunner {
  const sealedKey = request.headers.get(AI_KEY_HEADER);
  if (sealedKey !== null) {
    const stored = unsealBrowserKey(sealedKey, requireSecrets(), Date.now());
    if (!stored) throw new AiRequestError('invalid_key');
    return {
      kind: 'live',
      provider: 'anthropic',
      model: stored.model,
      generate: (params) => PROVIDER_ADAPTERS.anthropic.generateJson({ ...params, apiKey: stored.key, model: stored.model }),
    };
  }
  if (isLocalClaudeEnabled() && !request.cookies.get(KEY_COOKIE_NAME)) {
    return { kind: 'live', provider: 'local', model: LOCAL_CLAUDE_MODEL, generate: generateWithLocalClaude };
  }
  const { state } = loadKeyState(request, requireSecrets());
  const provider = state.active;
  const stored = provider ? state.keys[provider] : undefined;
  if (provider && stored) {
    return {
      kind: 'live',
      provider,
      model: stored.model,
      generate: (params) => stored.authType === 'setup-token'
        ? generateWithSetupToken(stored.key, params)
        : PROVIDER_ADAPTERS[provider].generateJson({ ...params, apiKey: stored.key, model: stored.model }),
    };
  }
  if (isMockEnabled()) return { kind: 'mock' };
  throw new AiRequestError('no_key');
}
