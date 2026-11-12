'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Check, Pencil } from 'lucide-react';
import StepShell from '@/components/course/StepShell';
import { InterviewContent, RoleSummary, StepLink } from '@/content/types';
import { stepKey } from '@/content/progress';
import { useCourseProgress } from '@/hooks/useCourseProgress';
import { useInterviewHistory } from '@/hooks/useInterviewHistory';
import { AiEntry, AiSummary, type AiEvaluationResult } from './ai/AiFeedback';
import { useAiKeys } from './ai/useAiKeys';
import AnswerHistory from './AnswerHistory';
import AnswerTimer from './AnswerTimer';
import RubricChecklist, { assessmentsFromAi, type Assessments } from './RubricChecklist';

interface InterviewStepClientProps {
  role: RoleSummary;
  phaseId: string;
  stepId: string;
  termTitle: string;
  reference: { short: string; relevance: string; example: string };
  content: InterviewContent;
  neighbors: { prev: StepLink | null; next: StepLink | null };
}

const activities = ['질문', '답변 작성', '평가 기준 확인', '자기 점검'];
const MIN_ANSWER_LENGTH = 10;

export default function InterviewStepClient({ role, phaseId, stepId, termTitle, reference, content, neighbors }: InterviewStepClientProps) {
  const { ready, state, recordAttempt, saveDraft } = useCourseProgress();
  const { history, addEntry } = useInterviewHistory();
  const key = stepKey(role.id, phaseId, stepId);
  const [answer, setAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [assessment, setAssessment] = useState<Assessments>({});
  const [finished, setFinished] = useState(false);
  const [aiResult, setAiResult] = useState<AiEvaluationResult | null>(null);
  const aiKeys = useAiKeys();
  const stepRef = { role: role.id, phaseId, stepId };
  const loadedDraft = useRef(false);

  useEffect(() => {
    if (!ready || loadedDraft.current) return;
    loadedDraft.current = true;
    setAnswer(state.drafts[key] ?? '');
  }, [ready, state.drafts, key]);

  useEffect(() => {
    if (!loadedDraft.current) return;
    const timer = setTimeout(() => saveDraft(key, answer), 800);
    return () => clearTimeout(timer);
  }, [answer, key, saveDraft]);

  const phase = role.phases.find((p) => p.id === phaseId);
  const stepIndex = phase?.steps.findIndex((s) => s.id === stepId) ?? -1;

  const canReveal = answer.trim().length >= MIN_ANSWER_LENGTH;
  const allAssessed = content.items.every((_, i) => assessment[i]);
  const missingItems = content.items.filter((_, i) => assessment[i] === 'missing');
  const activity = finished || allAssessed ? 3 : revealed ? 2 : answer ? 1 : 0;

  const finish = () => {
    setFinished(true);
    recordAttempt('interview', key, { completed: true, review: missingItems.length > 0 });
    addEntry(key, { answer: answer.trim(), met: content.items.length - missingItems.length, total: content.items.length, mode: 'practice' });
  };

  const applyAiResult = (result: AiEvaluationResult) => {
    setAiResult(result);
    setAssessment(assessmentsFromAi(result));
    setRevealed(true);
  };

  const practiceAgain = () => {
    setFinished(false);
    setRevealed(false);
    setAssessment({});
    setAiResult(null);
  };

  return (
    <StepShell
      ready={ready}
      status="available"
      mapHref={`/interview/${ role.id }`}
      mapLabel={`${ role.fullLabel } 질문 은행`}
      eyebrow={`${ role.label } · ${ phase?.title } · 질문 ${ stepIndex + 1 }/${ phase?.steps.length }`}
      title={termTitle}
      activities={activities}
      currentActivity={activity}
      neighbors={neighbors}
    >
      <section className="rounded-2xl bg-extreme-light p-6">
        <p className="text-xs font-semibold text-primary">{'면접 질문'}</p>
        <p className="mt-2 text-lg font-semibold leading-relaxed text-main">{content.question}</p>
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="answer" className="text-lg font-bold text-main">{'내 답변'}</label>
          <AnswerTimer />
        </div>
        <p className="mt-1 text-xs text-gray2">{'2분 안에 말한다고 생각하고 적어 보세요. 정의 → 원리 → 사례 → 한계 순서로 답하면 정리하기 쉬워요. 작성 중인 답변은 이 브라우저에 자동 저장됩니다.'}</p>
        <textarea
          id="answer"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          readOnly={revealed && !finished}
          rows={8}
          placeholder="핵심 정의부터 시작해 사례와 근거를 덧붙여 보세요."
          className="mt-3 w-full resize-y rounded-xl !bg-extreme-light p-4 text-sm leading-relaxed text-main outline-none focus:ring-2 focus:ring-primary"
        />
        <div className="mt-1 flex justify-between text-xs text-gray2">
          <span>{canReveal ? '' : `${ MIN_ANSWER_LENGTH }자 이상 작성하면 평가 기준을 볼 수 있습니다`}</span>
          <span>{`${ answer.trim().length }자`}</span>
        </div>
        {!revealed && (
          <button
            onClick={() => setRevealed(true)}
            disabled={!canReveal}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-semibold text-background hover:opacity-90 disabled:cursor-not-allowed disabled:bg-gray4 disabled:text-gray2"
          >
            {'답변 제출하고 평가 기준 보기'}
            <ArrowRight className="size-4" />
          </button>
        )}
        {!revealed && (
          <AiEntry
            keys={aiKeys}
            step={stepRef}
            answer={answer}
            canRequest={canReveal}
            onResult={applyAiResult}
          />
        )}
      </section>

      {revealed && (
        <section className="mt-12 animate-slideDown">
          <h2 className="text-lg font-bold text-main">{'평가 기준 확인 · 자기 점검'}</h2>
          <p className="mt-1 text-xs text-gray2">
            {aiResult
              ? 'AI 판정을 참고해 각 항목을 최종 점검하세요. 판정은 직접 바꿀 수 있습니다.'
              : '내 답변이 각 항목을 충족했는지 스스로 점검합니다. AI 채점이나 합격 가능성 평가가 아닙니다.'}
          </p>

          <RubricChecklist
            items={content.items}
            assessment={assessment}
            onChange={(index, value) => setAssessment((prev) => ({ ...prev, [index]: value }))}
            disabled={finished}
            aiResult={aiResult}
          />

          {aiResult && (
            <AiSummary
              result={aiResult}
              step={stepRef}
              answer={answer}
            />
          )}

          <div className="mt-6 rounded-xl bg-extreme-light p-4">
            {content.sampleAnswer ? (
              <>
                <p className="text-sm font-semibold text-main">{'답변 예시'}</p>
                <p className="mt-2 text-sm leading-relaxed text-sub">{content.sampleAnswer}</p>
              </>
            ) : (
              <>
                <p className="flex items-center gap-1 text-sm font-semibold text-main">
                  <BookOpen className="size-4" />
                  {'용어사전 기반 참고 자료'}
                </p>
                <dl className="mt-2 space-y-2 text-sm">
                  <div><dt className="text-xs text-gray2">{'정의'}</dt><dd className="text-sub">{reference.short}</dd></div>
                  {reference.relevance && <div><dt className="text-xs text-gray2">{`${ role.fullLabel }에게 중요한 이유`}</dt><dd className="text-sub">{reference.relevance}</dd></div>}
                  {reference.example && <div><dt className="text-xs text-gray2">{'활용 사례'}</dt><dd className="text-sub">{reference.example}</dd></div>}
                </dl>
                <Link href={`/posts/${ stepId }`} className="mt-2 inline-block text-xs text-primary hover:underline">{'용어사전에서 자세히 보기'}</Link>
              </>
            )}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-sm font-semibold text-main">{'흔한 누락'}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray1">
                {content.commonMisses.map((miss) => <li key={miss}>{miss}</li>)}
              </ul>
            </div>
            {content.followUps.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-main">{'꼬리 질문 대비'}</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray1">
                  {content.followUps.map((q) => <li key={q}>{q}</li>)}
                </ul>
              </div>
            )}
          </div>

          {!finished ? (
            <button
              onClick={finish}
              disabled={!allAssessed}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-semibold text-background hover:opacity-90 disabled:cursor-not-allowed disabled:bg-gray4 disabled:text-gray2"
            >
              <Check className="size-4" />
              {allAssessed ? '점검 완료' : '모든 항목을 점검해 주세요'}
            </button>
          ) : (
            <div className="mt-6 space-y-3">
              <div className="rounded-xl bg-extreme-light p-4">
                <p className={`font-semibold ${ missingItems.length ? 'text-level-4' : 'text-level-2' }`}>
                  {missingItems.length ? `연습 완료 · ${ missingItems.length }개 항목은 재연습 목록에 담았어요` : '연습 완료 · 모든 항목을 충족했어요'}
                </p>
                {missingItems.length > 0 && (
                  <p className="mt-1 text-sm text-gray1">{`보완할 항목: ${ missingItems.map((item) => item.label).join(', ') }`}</p>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <button onClick={practiceAgain} className="flex items-center justify-center gap-2 rounded-xl bg-extreme-light py-3 text-sm font-semibold text-sub hover:bg-gray4 hover:text-primary">
                  <Pencil className="size-4" />
                  {'답변 보완하기'}
                </button>
                <Link
                  href={neighbors.next?.href ?? `/interview/${ role.id }`}
                  className="flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-background hover:opacity-90"
                >
                  {neighbors.next ? `다음 질문: ${ neighbors.next.title }` : '질문 은행으로 돌아가기'}
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            </div>
          )}
        </section>
      )}

      <AnswerHistory entries={history[key] ?? []} />
    </StepShell>
  );
}
