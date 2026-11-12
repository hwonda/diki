'use client';

import Link from 'next/link';
import { ArrowRight, Timer } from 'lucide-react';
import BackLink from '@/components/common/BackLink';
import { RoleSummary } from '@/content/types';
import { useCourseProgress } from '@/hooks/useCourseProgress';
import { roleAccent } from './InterviewClient';
import { listPracticeQuestions, nextPractice, summarizePractice } from './practice';
import QuestionBank from './QuestionBank';

export default function InterviewRoleClient({ role }: { role: RoleSummary }) {
  const { state } = useCourseProgress();
  const questions = listPracticeQuestions(role.id, role.phases, state.interview);
  const summary = summarizePractice(questions);
  const next = nextPractice(questions);

  return (
    <div className="py-8">
      <BackLink href="/interview" label="면접 준비" />

      <div className="mt-4 flex items-center gap-4">
        <span className={`flex size-14 items-center justify-center rounded-2xl text-xl font-bold text-background ${ roleAccent[role.id].bg }`}>
          {role.label}
        </span>
        <div>
          <h1 className="text-2xl font-bold text-main">{role.fullLabel}</h1>
          <p className="mt-0.5 text-sm text-gray1">{role.description}</p>
        </div>
      </div>

      <div className="mt-6">
        <div className="flex items-baseline justify-between text-xs text-gray1">
          <span>{`연습한 질문 ${ summary.practiced } / ${ summary.total }`}</span>
          {summary.review > 0 && <span className="text-level-4">{`재연습 ${ summary.review }개`}</span>}
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray4" role="progressbar" aria-valuenow={summary.practiced} aria-valuemin={0} aria-valuemax={summary.total}>
          <div className={`h-full rounded-full transition-all duration-500 ${ roleAccent[role.id].bg }`} style={{ width: `${ summary.total ? (summary.practiced / summary.total) * 100 : 0 }%` }} />
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link
          href={next?.href ?? questions[0]?.href ?? `/interview/${ role.id }`}
          className="flex items-center justify-between gap-3 rounded-xl bg-primary p-4 text-background hover:opacity-90"
        >
          <span className="min-w-0">
            <span className="block font-semibold">{next?.status === 'review' ? '재연습 이어가기' : next ? '이어서 연습하기' : '처음부터 다시 연습하기'}</span>
            <span className="mt-0.5 block truncate text-xs opacity-90">{next?.title ?? questions[0]?.title}</span>
          </span>
          <ArrowRight className="size-5 shrink-0" />
        </Link>
        <Link
          href={`/interview/${ role.id }/mock`}
          className="flex items-center justify-between gap-3 rounded-xl border border-primary p-4 text-primary hover:bg-background-secondary"
        >
          <span>
            <span className="block font-semibold">{'모의 면접 보기'}</span>
            <span className="mt-0.5 block text-xs text-gray1">{'무작위 질문을 시간 제한 안에 답해요'}</span>
          </span>
          <Timer className="size-5 shrink-0" />
        </Link>
      </div>

      <QuestionBank questions={questions} />
    </div>
  );
}
