import { NextRequest } from 'next/server';
import { buildEvaluationPrompt, evaluationSchema, normalizeAnswer, parseEvaluation } from '@diki/core';
import {
  AiRequestError,
  assertRateLimit,
  assertSameOrigin,
  clientFingerprint,
  handleAiRoute,
  jsonResponse,
  readJsonBody,
} from '@/lib/ai/guard';
import { loadInterviewStep, resolveAiRunner } from '@/lib/ai/interview';
import { mockEvaluate, MOCK_MODEL, MOCK_USAGE } from '@/lib/ai/mock';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

export function POST(request: NextRequest) {
  return handleAiRoute(async () => {
    assertSameOrigin(request);
    assertRateLimit('evaluate', clientFingerprint(request), 10, 60_000);
    const runner = resolveAiRunner(request);
    const body = await readJsonBody(request);
    const answer = normalizeAnswer(body.answer);
    if (!answer) throw new AiRequestError('bad_request');
    const { input, content } = loadInterviewStep(body);
    if (runner.kind === 'mock') {
      return jsonResponse({ evaluation: await mockEvaluate(content, answer), provider: 'mock', model: MOCK_MODEL, usage: MOCK_USAGE });
    }

    const prompt = buildEvaluationPrompt(input, answer);
    const { data, usage } = await runner.generate({
      system: prompt.system,
      user: prompt.user,
      schema: evaluationSchema(content.items.length),
      schemaName: 'interview_evaluation',
      maxOutputTokens: 16000,
    });
    const evaluation = parseEvaluation(data, content.items.length);
    if (!evaluation) throw new AiRequestError('bad_output');
    return jsonResponse({ evaluation, provider: runner.provider, model: runner.model, usage });
  });
}
