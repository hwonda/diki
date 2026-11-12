'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Timer } from 'lucide-react';
import { MIN_ANSWER_CHARS } from '@diki/core';
import BackLink from '@/components/common/BackLink';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import type { InterviewContent, RoleSummary } from '@/content/types';
import { useCourseProgress } from '@/hooks/useCourseProgress';
import { useInterviewHistory } from '@/hooks/useInterviewHistory';
import { AiEntry, AiKeyControls, AiSummary, type AiEvaluationResult } from './ai/AiFeedback';
import { useAiKeys } from './ai/useAiKeys';
import AnswerTimer from './AnswerTimer';
import { listPracticeQuestions, pickMockQuestions, type MockScope, type PracticeQuestion } from './practice';
import RubricChecklist, { assessmentsFromAi, type Assessment, type Assessments } from './RubricChecklist';

interface MockSession {
  questions: PracticeQuestion[];
  answers: string[];
  index: number;
  limitSec: number;
  stage: 'run' | 'result';
}

const COUNTS = [3, 5, 10];
const LIMITS = [{ sec: 60, label: '1분' }, { sec: 120, label: '2분' }, { sec: 180, label: '3분' }];
const SCOPES: { id: MockScope; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'review', label: '재연습' },
  { id: 'new', label: '새 질문' },
];

const isAnswered = (answer: string) => answer.trim().length >= MIN_ANSWER_CHARS;

function OptionGroup<T extends string | number>({ label, options, value, onChange }: {
  label: string;
  options: { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T)=> void;
}) {
  return (
    <div>
      <p className="text-sm font-semibold text-main">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            key={String(option.value)}
            role="radio"
            aria-checked={value === option.value}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50
              ${ value === option.value ? 'bg-primary text-background' : 'bg-extreme-light text-gray1 hover:text-main' }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function MockInterviewClient({ role, contents }: { role: RoleSummary; contents: Record<string, InterviewContent> }) {
  const { ready, state, recordAttempt } = useCourseProgress();
  const { addEntry } = useInterviewHistory();
  const aiKeys = useAiKeys();
  const storageKey = `diki-interview-mock-v1:${ role.id }`;

  const [restored, setRestored] = useState(false);
  const [session, setSession] = useState<MockSession | null>(null);
  const [scope, setScope] = useState<MockScope>('all');
  const [count, setCount] = useState(5);
  const [limitSec, setLimitSec] = useState(120);
  const [assessments, setAssessments] = useState<Record<number, Assessments>>({});
  const [aiResults, setAiResults] = useState<Record<number, AiEvaluationResult>>({});
  const [saved, setSaved] = useState(false);

  const questions = useMemo(
    () => listPracticeQuestions(role.id, role.phases, state.interview).filter((q) => contents[q.stepId]),
    [role, state.interview, contents],
  );
  const poolSize = (id: MockScope) => (id === 'all' ? questions.length : questions.filter((q) => q.status === id).length);

  // 새로고침해도 답변이 사라지지 않게 이 탭에 보관한다
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(storageKey);
      if (raw) setSession(JSON.parse(raw));
    } catch {
      window.sessionStorage.removeItem(storageKey);
    }
    setRestored(true);
  }, [storageKey]);

  useEffect(() => {
    if (!restored) return;
    if (session && !saved) window.sessionStorage.setItem(storageKey, JSON.stringify(session));
    else window.sessionStorage.removeItem(storageKey);
  }, [restored, session, saved, storageKey]);

  useEffect(() => {
    if (session?.stage !== 'result') return;
    setAssessments((prev) => {
      const next = { ...prev };
      session.questions.forEach((question, i) => {
        if (!next[i] && !isAnswered(session.answers[i])) {
          next[i] = Object.fromEntries(contents[question.stepId].items.map((_, itemIndex) => [itemIndex, 'missing' as Assessment]));
        }
      });
      return next;
    });
  }, [session, contents]);

  const start = () => {
    const picked = pickMockQuestions(questions, scope, count);
    setAssessments({});
    setAiResults({});
    setSaved(false);
    setSession({ questions: picked, answers: picked.map(() => ''), index: 0, limitSec, stage: 'run' });
  };

  const header = (
    <>
      <BackLink href={`/interview/${ role.id }`} label={`${ role.fullLabel } 질문 은행`} />
      <h1 className="mt-4 text-2xl font-bold text-main">{`${ role.label } 모의 면접`}</h1>
    </>
  );

  if (!ready || !restored) return <div className="py-8">{header}<LoadingSpinner fixed={false} /></div>;

  if (!session) {
    const available = poolSize(scope);
    return (
      <div className="py-8">
        {header}
        <p className="mt-1 text-sm text-gray1">{'무작위 질문에 시간을 재며 답하고, 끝난 뒤 한꺼번에 점검합니다. 답하는 동안에는 평가 기준을 볼 수 없고 앞 질문으로 돌아갈 수 없어요.'}</p>
        <div className="mt-8 max-w-xl space-y-6">
          <OptionGroup
            label="범위"
            value={scope}
            onChange={setScope}
            options={SCOPES.map(({ id, label }) => ({ value: id, label: `${ label } ${ poolSize(id) }`, disabled: poolSize(id) === 0 }))}
          />
          <OptionGroup label="질문 수" value={count} onChange={setCount} options={COUNTS.map((value) => ({ value, label: `${ value }개` }))} />
          <OptionGroup label="질문당 시간" value={limitSec} onChange={setLimitSec} options={LIMITS.map(({ sec, label }) => ({ value: sec, label }))} />
          {available < count && available > 0 && <p className="text-xs text-gray2">{`이 범위에는 질문이 ${ available }개뿐이라 ${ available }개만 진행해요.`}</p>}
          <button
            onClick={start}
            disabled={available === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-semibold text-background hover:opacity-90 disabled:cursor-not-allowed disabled:bg-gray4 disabled:text-gray2"
          >
            <Timer className="size-4" />
            {'모의 면접 시작'}
          </button>
        </div>
      </div>
    );
  }

  if (session.stage === 'run') {
    const question = session.questions[session.index];
    const content = contents[question.stepId];
    const isLast = session.index === session.questions.length - 1;
    const answer = session.answers[session.index];
    const setAnswer = (value: string) => setSession({ ...session, answers: session.answers.map((a, i) => (i === session.index ? value : a)) });
    return (
      <div className="py-8">
        <p className="text-xs text-gray2">{`${ role.label } 모의 면접 · 질문 ${ session.index + 1 }/${ session.questions.length }`}</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray4">
          <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${ ((session.index + 1) / session.questions.length) * 100 }%` }} />
        </div>
        <section className="mt-6 rounded-2xl bg-extreme-light p-6">
          <p className="text-lg font-semibold leading-relaxed text-main">{content?.question}</p>
        </section>
        <div className="mt-6 flex items-center justify-between gap-2">
          <label htmlFor="mock-answer" className="font-bold text-main">{'내 답변'}</label>
          <AnswerTimer key={session.index} limitSec={session.limitSec} autoStart />
        </div>
        <textarea
          id="mock-answer"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          rows={10}
          autoFocus
          placeholder="면접관에게 말하듯 적어 보세요."
          className="mt-3 w-full resize-y rounded-xl !bg-extreme-light p-4 text-sm leading-relaxed text-main outline-none focus:ring-2 focus:ring-primary"
        />
        <button
          onClick={() => setSession({ ...session, index: isLast ? session.index : session.index + 1, stage: isLast ? 'result' : 'run' })}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-semibold text-background hover:opacity-90"
        >
          {isLast ? '면접 마치고 점검하기' : isAnswered(answer) ? '다음 질문' : '답하지 못하고 넘어가기'}
          <ArrowRight className="size-4" />
        </button>
      </div>
    );
  }

  const results = session.questions.map((question, i) => {
    const items = contents[question.stepId]?.items ?? [];
    const checks = assessments[i] ?? {};
    return {
      question,
      items,
      checks,
      answer: session.answers[i],
      met: items.filter((_, itemIndex) => checks[itemIndex] === 'met').length,
      complete: items.every((_, itemIndex) => checks[itemIndex]),
    };
  });
  const allChecked = results.every((r) => r.complete);

  const save = () => {
    results.forEach(({ question, items, answer, met }) => {
      const answered = isAnswered(answer);
      recordAttempt('interview', question.key, { completed: answered, review: met < items.length });
      if (answered) addEntry(question.key, { answer: answer.trim(), met, total: items.length, mode: 'mock' });
    });
    setSaved(true);
  };

  if (saved) {
    const reviewCount = results.filter((r) => r.met < r.items.length).length;
    return (
      <div className="py-8">
        {header}
        <div className="mt-6 rounded-2xl bg-extreme-light p-6">
          <p className="flex items-center gap-2 font-semibold text-main">
            <Check className="size-5 text-level-2" />
            {`${ results.length }개 질문 점검을 저장했어요`}
          </p>
          <p className="mt-2 text-sm text-gray1">
            {reviewCount ? `보완이 필요한 ${ reviewCount }개 질문을 재연습 목록에 담았어요. 자기 점검 결과이며 합격 가능성을 뜻하지 않아요.` : '모든 항목을 충족했다고 점검했어요. 자기 점검 결과이며 합격 가능성을 뜻하지 않아요.'}
          </p>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button onClick={() => setSession(null)} className="rounded-xl bg-extreme-light py-3 text-sm font-semibold text-sub hover:bg-gray4 hover:text-primary">{'모의 면접 다시 보기'}</button>
          <Link href={`/interview/${ role.id }`} className="flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-background hover:opacity-90">
            {'질문 은행으로 돌아가기'}
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="py-8">
      {header}
      <p className="mt-1 text-sm text-gray1">{'답변을 평가 기준과 비교해 점검하세요. AI 채점이나 합격 가능성 평가가 아닙니다.'}</p>
      {aiKeys.status === 'ready' && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray5 p-4">
          <span className="text-sm font-semibold text-main">{'AI 피드백'}</span>
          <AiKeyControls keys={aiKeys} />
        </div>
      )}
      <ol className="mt-8 space-y-10">
        {results.map(({ question, items, checks, answer }, i) => {
          const step = { role: role.id, phaseId: question.phaseId, stepId: question.stepId };
          const aiResult = aiResults[i];
          return (
            <li key={question.key}>
              <p className="text-xs text-gray2">{`질문 ${ i + 1 } · ${ question.title }`}</p>
              <p className="mt-1 font-semibold leading-relaxed text-main">{contents[question.stepId]?.question}</p>
              <p className="mt-3 whitespace-pre-line rounded-xl bg-extreme-light p-4 text-sm leading-relaxed text-sub">{isAnswered(answer) ? answer : '답하지 못했어요. 이 질문은 재연습 목록에 담겨요.'}</p>
              {isAnswered(answer) && !aiResult && (
                <AiEntry
                  keys={aiKeys}
                  step={step}
                  answer={answer}
                  canRequest
                  showControls={false}
                  onResult={(result) => {
                    setAiResults((prev) => ({ ...prev, [i]: result }));
                    setAssessments((prev) => ({ ...prev, [i]: assessmentsFromAi(result) }));
                  }}
                />
              )}
              <RubricChecklist
                items={items}
                assessment={checks}
                onChange={(index, value) => setAssessments((prev) => ({ ...prev, [i]: { ...prev[i], [index]: value } }))}
                aiResult={aiResult}
              />
              {aiResult && <AiSummary result={aiResult} step={step} answer={answer} />}
            </li>
          );
        })}
      </ol>
      <button
        onClick={save}
        disabled={!allChecked}
        className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-semibold text-background hover:opacity-90 disabled:cursor-not-allowed disabled:bg-gray4 disabled:text-gray2"
      >
        <Check className="size-4" />
        {allChecked ? '점검 결과 저장' : '모든 항목을 점검해 주세요'}
      </button>
    </div>
  );
}
