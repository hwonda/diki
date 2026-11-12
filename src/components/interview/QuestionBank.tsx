'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Circle, RotateCcw, Search } from 'lucide-react';
import type { PracticeQuestion, PracticeStatus } from './practice';

type Filter = 'all' | PracticeStatus;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'new', label: '새 질문' },
  { id: 'review', label: '재연습' },
  { id: 'done', label: '완료' },
];

const STATUS_ICON: Record<PracticeStatus, { icon: typeof Check; tone: string; label: string }> = {
  new: { icon: Circle, tone: 'text-gray3', label: '새 질문' },
  done: { icon: Check, tone: 'text-level-2', label: '완료' },
  review: { icon: RotateCcw, tone: 'text-level-4', label: '재연습' },
};

export default function QuestionBank({ questions }: { questions: PracticeQuestion[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const groups = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const visible = questions.filter((q) => (filter === 'all' || q.status === filter) && (!keyword || q.title.toLowerCase().includes(keyword)));
    const map = new Map<string, { title: string; items: PracticeQuestion[] }>();
    visible.forEach((q) => {
      if (!map.has(q.phaseId)) map.set(q.phaseId, { title: q.phaseTitle, items: [] });
      map.get(q.phaseId)!.items.push(q);
    });
    return Array.from(map.entries());
  }, [questions, filter, query]);

  const countOf = (id: Filter) => (id === 'all' ? questions.length : questions.filter((q) => q.status === id).length);

  return (
    <section className="mt-10">
      <h2 className="text-lg font-bold text-main">{'질문 은행'}</h2>
      <p className="mt-1 text-xs text-gray2">{'원하는 질문부터 바로 연습할 수 있어요.'}</p>

      <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="상태 필터">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              aria-pressed={filter === id}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${ filter === id ? 'bg-primary text-background' : 'bg-extreme-light text-gray1 hover:text-main' }`}
            >
              {`${ label } ${ countOf(id) }`}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 rounded-full bg-extreme-light px-3 py-1.5 md:w-64">
          <Search className="size-4 shrink-0 text-gray2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="질문 주제 검색"
            aria-label="질문 주제 검색"
            className="w-full !bg-transparent text-sm text-main outline-none"
          />
        </label>
      </div>

      {groups.length === 0 ? (
        <p className="mt-8 rounded-xl bg-extreme-light p-6 text-center text-sm text-gray1">{'조건에 맞는 질문이 없어요.'}</p>
      ) : (
        <div className="mt-6 space-y-8">
          {groups.map(([phaseId, group]) => (
            <div key={phaseId}>
              <h3 className="text-sm font-semibold text-sub">{group.title}</h3>
              <ul className="mt-2 divide-y divide-gray4 border-y border-gray4">
                {group.items.map((question) => {
                  const status = STATUS_ICON[question.status];
                  const Icon = status.icon;
                  return (
                    <li key={question.key}>
                      <Link href={question.href} className="group flex items-center gap-3 py-3 transition-colors hover:text-primary">
                        <Icon className={`size-4 shrink-0 ${ status.tone }`} aria-label={status.label} />
                        <span className="min-w-0 flex-1 truncate text-sm text-main group-hover:text-primary">{question.title}</span>
                        {question.status === 'review' && <span className="shrink-0 rounded-full border border-level-4 px-2 py-0.5 text-xs text-level-4">{'재연습'}</span>}
                        <ArrowRight className="size-4 shrink-0 text-gray3 group-hover:text-primary" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
