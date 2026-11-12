'use client';

import Link from 'next/link';
import { ArrowRight, Timer } from 'lucide-react';
import BackLink from '@/components/common/BackLink';
import AiFeedbackIntro from '@/components/interview/ai/AiFeedbackIntro';
import { RoleId, RoleSummary } from '@/content/types';
import { useCourseProgress } from '@/hooks/useCourseProgress';
import { listPracticeQuestions, summarizePractice } from './practice';

export const roleAccent: Record<RoleId, { text: string; bg: string; from: string; border: string }> = {
  ds: { text: 'text-level-1', bg: 'bg-level-1', from: 'from-level-1', border: 'hover:border-level-1' },
  de: { text: 'text-level-2', bg: 'bg-level-2', from: 'from-level-2', border: 'hover:border-level-2' },
  da: { text: 'text-level-4', bg: 'bg-level-4', from: 'from-level-4', border: 'hover:border-level-4' },
};

export default function InterviewClient({ roles }: { roles: RoleSummary[] }) {
  const { state } = useCourseProgress();

  return (
    <div className="py-8">
      <BackLink href="/" label="홈" className="mb-4" />
      <h1 className="text-2xl font-bold text-main">{'면접 준비'}</h1>
      <p className="mt-1 text-sm text-gray1">{'원하는 질문을 골라 답변을 다듬고, 시간을 재며 모의 면접을 봅니다'}</p>

      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        {roles.map((role) => {
          const summary = summarizePractice(listPracticeQuestions(role.id, role.phases, state.interview));
          const accent = roleAccent[role.id];
          return (
            <article key={role.id} className="relative flex flex-col overflow-hidden rounded-2xl bg-background p-6">
              <div className={`pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b to-transparent opacity-15 ${ accent.from }`} />
              <span className={`relative text-3xl font-bold ${ accent.text }`}>{role.label}</span>
              <h2 className="relative mt-1 font-semibold text-main">{role.fullLabel}</h2>
              <p className="relative mt-1 flex-1 text-xs text-gray1">{role.description}</p>

              <div className="relative mt-6">
                <div className="flex items-baseline justify-between text-xs text-gray2">
                  <span>{`${ summary.practiced } / ${ summary.total } 질문`}</span>
                  {summary.review > 0 && <span className="text-level-4">{`재연습 ${ summary.review }`}</span>}
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray4">
                  <div className={`h-full rounded-full ${ accent.bg }`} style={{ width: `${ summary.total ? (summary.practiced / summary.total) * 100 : 0 }%` }} />
                </div>
              </div>

              <div className="relative mt-4 flex flex-col gap-2">
                <Link href={`/interview/${ role.id }`} className={`group flex items-center justify-between rounded-xl bg-extreme-light px-4 py-3 text-sm font-semibold ${ accent.text }`}>
                  {summary.practiced > 0 ? '이어서 연습하기' : '질문 연습하기'}
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link href={`/interview/${ role.id }/mock`} className="flex items-center justify-between rounded-xl border border-light px-4 py-3 text-sm font-medium text-sub hover:border-primary hover:text-primary">
                  {'모의 면접'}
                  <Timer className="size-4" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      <AiFeedbackIntro />
    </div>
  );
}
