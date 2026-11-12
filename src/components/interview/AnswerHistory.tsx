'use client';

import { useState } from 'react';
import { ChevronDown, History } from 'lucide-react';
import type { AnswerEntry } from '@/hooks/useInterviewHistory';

export default function AnswerHistory({ entries }: { entries: AnswerEntry[] }) {
  const [open, setOpen] = useState(false);
  if (!entries.length) return null;

  return (
    <section className="mt-8 rounded-xl border border-light p-4">
      <button onClick={() => setOpen((value) => !value)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 text-sm font-semibold text-main">
        <span className="flex items-center gap-1.5">
          <History className="size-4 text-primary" />
          {`이전 답변 ${ entries.length }개`}
        </span>
        <ChevronDown className={`size-4 text-gray1 transition-transform ${ open ? 'rotate-180' : '' }`} />
      </button>
      {open && (
        <ol className="mt-3 space-y-3">
          {entries.map((entry) => (
            <li key={entry.at} className="rounded-lg bg-extreme-light p-3">
              <p className="text-xs text-gray2">
                {`${ new Date(entry.at).toLocaleDateString('ko-KR') } · ${ entry.mode === 'mock' ? '모의 면접' : '연습' } · 항목 ${ entry.met }/${ entry.total } 충족`}
              </p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-sub">{entry.answer}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
