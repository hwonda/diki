'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Check, ChevronRight, Crown, Flame, Layers, Lightbulb, MapIcon, RotateCcw, Rocket, Sprout, TrendingUp } from 'lucide-react';
import MarkdownContent from '@/components/posts/MarkdownContent';
import type { StageSummary } from '@/content/types';
import { useLearnRecord } from '@/hooks/useLearnRecord';
import { delay, useCountUp } from '@/hooks/useCountUp';
import { stepKey } from '@/content/progress';
import { currentStreak, findNextStep, reviewSteps, unlockedStages, weekDays, weekPoints } from './learnRecord';

const STAGE_ICONS = [Sprout, BookOpen, Layers, Rocket, Crown];
const WEEKDAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];

export function StageChooser({ stages, initial, onPick }: { stages: StageSummary[]; initial: string | null; onPick: (stageId: string)=> void }) {
  const [picked, setPicked] = useState(initial ?? stages[0]?.id);
  return (
    <section className="mx-auto w-full max-w-xl" aria-labelledby="stage-chooser-title">
      <h2 id="stage-chooser-title" className="animate-rise text-xl font-bold text-main motion-reduce:animate-none">{'어디서부터 시작할까요?'}</h2>
      <p className="mt-1 animate-rise text-sm text-gray1 motion-reduce:animate-none" style={delay(60)}>{'처음이라면 입문을 권해요. 고른 단계까지는 바로 열리고 그다음 단계는 잠겨요. 나중에 언제든 바꿀 수 있어요.'}</p>
      <div className="mt-5 grid gap-2" role="radiogroup" aria-labelledby="stage-chooser-title">
        {stages.map((stage, i) => {
          const Icon = STAGE_ICONS[i] ?? Sprout;
          const selected = picked === stage.id;
          return (
            <button
              key={stage.id}
              role="radio"
              aria-checked={selected}
              onClick={() => setPicked(stage.id)}
              style={delay(120 + (i * 60))}
              className={`flex animate-rise items-center gap-3 rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-95 motion-reduce:animate-none ${ selected ? 'border-primary bg-secondary' : 'border-light hover:border-primary' }`}
            >
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-300 ${ selected ? 'bg-primary text-background' : 'bg-extreme-light text-gray1' }`}>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-main">{stage.label}</span>
                <span className="block text-sm text-gray1">{stage.description}</span>
              </span>
              <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-200 ${ selected ? 'border-primary bg-primary text-background' : 'border-gray3' }`}>
                {selected && <Check className="size-3 animate-pop motion-reduce:animate-none" />}
              </span>
            </button>
          );
        })}
      </div>
      <button
        onClick={() => picked && onPick(picked)}
        style={delay(120 + (stages.length * 60))}
        className="mt-5 flex w-full animate-rise motion-reduce:animate-none transition-transform active:scale-95 items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 font-semibold text-background hover:opacity-90"
      >
        {'이 단계부터 시작하기'}
        <ArrowRight className="size-4" />
      </button>
    </section>
  );
}

export function Panel({ icon: Icon, title, aside, order, className = '', children }: { icon: typeof Flame; title: string; aside?: string; order: number; className?: string; children: ReactNode }) {
  return (
    <section style={delay(order * 80)} className={`animate-rise rounded-2xl border border-light bg-background p-5 transition-shadow duration-300 hover:shadow-md motion-reduce:animate-none ${ className }`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold text-main">
          <Icon className="size-4 text-primary" />
          {title}
        </h2>
        {aside && <span className="text-xs text-gray2">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

interface LearnDashboardProps {
  stages: StageSummary[];
  intros: Record<string, string>;
  choosing: boolean;
  onPick: (stageId: string)=> void;
}

// 학습하기 첫 화면: 오늘의 학습, 연속 학습, 이번 주 점수, 코스 지도·복습 링크
export default function LearnDashboard({ stages, intros, choosing, onPick }: LearnDashboardProps) {
  const learn = useLearnRecord();

  const records = learn.progress;
  const { record, today } = learn;
  const next = useMemo(() => findNextStep(stages, records, record.startStage), [stages, records, record.startStage]);
  const reviews = useMemo(() => reviewSteps(stages, records), [stages, records]);
  const streak = currentStreak(record.days, today);
  const studiedToday = record.days.includes(today);
  const days = today ? weekDays(today) : [];
  const shownStreak = useCountUp(streak, !!today);
  const shownWeek = useCountUp(weekPoints(record, today), !!today);

  // 지금 학습 중인 단계: 다음 Step이 있는 단계, 없으면 열려 있는 마지막 단계
  const stage = useMemo(() => {
    const unlocked = unlockedStages(stages, records, record.startStage);
    return stages.find((s) => s.id === next?.stageId) ?? stages[Math.max(0, unlocked.lastIndexOf(true))];
  }, [stages, records, record.startStage, next]);
  const stepKeys = stage.phases.flatMap((phase) => phase.steps.map((step) => stepKey(stage.id, phase.id, step.id)));
  const stageDone = stepKeys.filter((key) => records[key]?.completed).length;
  const reviewCounts = [
    reviews.length ? `복습할 Step ${ reviews.length }개` : '',
    record.saved.length ? `다시 볼 문제 ${ record.saved.length }개` : '',
  ].filter(Boolean).join(' · ');
  const links = [
    { href: `/learn/course?stage=${ stage.id }`, icon: MapIcon, label: '코스 지도 보기', aside: `${ stage.label } · ${ stageDone }/${ stepKeys.length } Step` },
    { href: '/learn/review', icon: RotateCcw, label: '복습하기', aside: reviewCounts || '알게 된 개념과 저장한 문제 다시 보기' },
  ];

  const pick = (stageId: string) => {
    learn.setStartStage(stageId);
    onPick(stageId);
  };

  if (!learn.ready) return null;

  if (choosing) {
    return (
      <div className="py-4">
        <StageChooser stages={stages} initial={record.startStage} onPick={pick} />
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <section className="flex animate-rise flex-col rounded-2xl border border-light bg-background p-6 motion-reduce:animate-none md:col-span-2 md:row-span-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-xl font-bold text-main">
              <Lightbulb className="size-5 text-level-4" />
              {'오늘의 학습'}
            </h2>
            {next && (
              <Link href={next.href} className="group flex shrink-0 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-bold text-background shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-95">
                {'시작하기'}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Link>
            )}
          </div>
          {next ? (
            <>
              <p className="mt-4 text-xs font-semibold text-primary">{'새 개념'}</p>
              <p className="mt-1 text-2xl font-bold text-main">{next.title}</p>
              <div className="mt-2 line-clamp-4 text-sm leading-relaxed text-sub md:line-clamp-6"><MarkdownContent content={intros[next.stepId] || next.summary} /></div>
            </>
          ) : (
            <p className="mt-2 text-sm text-gray1">{'모든 Step을 마쳤어요. 복습으로 개념을 다져 보세요.'}</p>
          )}
        </section>

        <Panel icon={Flame} title="연속 학습" order={1}>
          <p className="mt-3 text-3xl font-bold text-main">{`연속 ${ shownStreak }일`}</p>
          <p className="mt-1 text-sm text-gray1">
            {studiedToday ? '오늘 학습을 마쳤어요. 내일도 이어가요' : `오늘 하면 연속 ${ streak + 1 }일째예요`}
          </p>
          <ol className="mt-4 grid grid-cols-7 gap-1">
            {days.map((day, i) => {
              const attended = record.days.includes(day);
              const isToday = day === today;
              return (
                <li key={day} style={delay(300 + (i * 50))} className="flex animate-pop flex-col items-center gap-1.5 motion-reduce:animate-none">
                  <span
                    aria-label={`${ WEEKDAY_LABELS[i] }요일 ${ attended ? '학습함' : '기록 없음' }`}
                    className={`flex size-8 items-center justify-center rounded-full ${ attended ? 'bg-primary text-background' : 'bg-extreme-light' } ${ isToday ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : '' } ${ isToday && !attended ? 'animate-pulse motion-reduce:animate-none' : '' }`}
                  >
                    {attended && <Check className="size-4" />}
                  </span>
                  <span className={`text-xs ${ isToday ? 'font-bold text-main' : 'text-gray2' }`}>{WEEKDAY_LABELS[i]}</span>
                </li>
              );
            })}
          </ol>
        </Panel>

        <Panel icon={TrendingUp} title="이번 주" order={2}>
          <p className="mt-3 text-3xl font-bold text-main">{`${ shownWeek }점`}</p>
          <p className="mt-1 text-xs text-gray2">{'Step을 마치면 점수가 쌓여요'}</p>
        </Panel>
      </div>

      <nav style={delay(240)} aria-label="학습하기 더 보기" className={`mt-4 grid animate-rise gap-4 motion-reduce:animate-none ${ next ? 'md:grid-cols-3' : 'sm:grid-cols-2' }`}>
        {next && (
          <div className="rounded-2xl border border-light bg-background px-5 py-4">
            <p className="truncate font-semibold text-main">{`${ next.stageLabel } · ${ next.phaseTitle }`}</p>
            <div className="mt-2 flex items-center gap-3 text-sm text-gray1">
              <span className="h-1 flex-1 overflow-hidden rounded-full bg-gray4">
                <span className="block h-full origin-left animate-growX rounded-full bg-primary motion-reduce:animate-none" style={{ animationDelay: '250ms', width: `${ (next.phaseDone / next.phaseTotal) * 100 }%` }} />
              </span>
              <span className="shrink-0">{`${ next.phaseDone }/${ next.phaseTotal } Step`}</span>
            </div>
          </div>
        )}
        {links.map(({ href, icon: Icon, label, aside }) => (
          <Link key={href} href={href} className="group flex items-center gap-3 rounded-2xl border border-light bg-background px-5 py-4 transition-colors hover:border-primary">
            <Icon className="size-5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-main group-hover:text-primary">{label}</span>
              <span className="block truncate text-sm text-gray1">{aside}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-gray2 transition-transform group-hover:translate-x-1" />
          </Link>
        ))}
      </nav>
    </>
  );
}
