'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, BookMarked, BookOpen, Check, Crown, Flame, Layers, Lightbulb, RotateCcw, Rocket, Sprout, TrendingUp } from 'lucide-react';
import type { StageSummary } from '@/content/types';
import { useCourseProgress } from '@/hooks/useCourseProgress';
import { useLearnRecord } from '@/hooks/useLearnRecord';
import { delay, useCountUp } from '@/hooks/useCountUp';
import { currentStreak, findNextStep, reviewSteps, totalPoints, weekDays, weekPoints } from './learnRecord';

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

function Panel({ icon: Icon, title, aside, order, className = '', children }: { icon: typeof Flame; title: string; aside?: string; order: number; className?: string; children: ReactNode }) {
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
  choosing: boolean;
  onChoosing: (choosing: boolean)=> void;
  onPick: (stageId: string)=> void;
}

// 학습하기 첫 화면 위쪽: 오늘의 학습, 연속 학습, 점수, 알게 된 것, 다시 볼 문제
export default function LearnDashboard({ stages, choosing, onChoosing, onPick }: LearnDashboardProps) {
  const progress = useCourseProgress();
  const learn = useLearnRecord();

  const records = progress.state.learn;
  const { record, today } = learn;
  const next = useMemo(() => findNextStep(stages, records, record.startStage), [stages, records, record.startStage]);
  const reviews = useMemo(() => reviewSteps(stages, records), [stages, records]);
  const streak = currentStreak(record.days, today);
  const studiedToday = record.days.includes(today);
  const days = today ? weekDays(today) : [];
  const shownStreak = useCountUp(streak, !!today);
  const shownWeek = useCountUp(weekPoints(record, today), !!today);
  const shownTotal = useCountUp(totalPoints(record), !!today);
  const startLabel = stages.find((s) => s.id === record.startStage)?.label ?? stages[0]?.label;

  const pick = (stageId: string) => {
    learn.setStartStage(stageId);
    onPick(stageId);
  };

  if (!progress.ready || !learn.ready) return null;

  if (choosing) {
    return (
      <div className="py-4">
        <StageChooser stages={stages} initial={record.startStage} onPick={pick} />
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <aside className="md:order-2 md:self-start">
        <section style={delay(80)} className="animate-rise rounded-2xl border border-light bg-background p-5 motion-reduce:animate-none">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-gray1">
            <Flame className="size-4 text-level-4" />
            {`시작 단계 · ${ startLabel }`}
            <button onClick={() => onChoosing(true)} className="ml-auto text-primary hover:underline">{'단계 바꾸기'}</button>
          </p>
          <p className="mt-3 text-3xl font-bold text-main">{`연속 ${ shownStreak }일`}</p>
          <p className="mt-1 text-sm text-gray1">
            {studiedToday ? '오늘 학습을 마쳤어요. 내일도 이어가요' : `오늘 하면 연속 ${ streak + 1 }일째예요`}
          </p>
          <ol className="mt-5 grid grid-cols-7 gap-1">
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
        </section>
      </aside>

      <div className="space-y-4 md:order-1 md:col-span-2 md:self-start">
        <section className="animate-rise rounded-2xl border border-light bg-background p-6 motion-reduce:animate-none">
          <h2 className="flex items-center gap-2 text-xl font-bold text-main">
            <Lightbulb className="size-5 text-level-4" />
            {'오늘의 학습'}
          </h2>
          {next ? (
            <>
              <p className="mt-2 text-sm text-gray1">{`새 개념 · ${ next.title }`}</p>
              <Link href={next.href} className="group mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-semibold text-background transition-transform duration-200 hover:-translate-y-0.5 hover:opacity-90 active:scale-95">
                {'시작하기'}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </>
          ) : (
            <p className="mt-2 text-sm text-gray1">{'모든 Step을 마쳤어요. 복습으로 개념을 다져 보세요.'}</p>
          )}
          {reviews.length > 0 && (
            <Link href={reviews[0].href} className="ml-0 mt-3 flex w-fit items-center gap-1.5 text-sm font-semibold text-level-4 hover:underline sm:ml-3 sm:inline-flex">
              <RotateCcw className="size-4" />
              {`복습할 Step ${ reviews.length }개`}
            </Link>
          )}
        </section>

        {next && (
          <div style={delay(120)} className="flex animate-rise items-center gap-3 px-1 text-xs text-gray1 motion-reduce:animate-none">
            <span className="shrink-0">
              <b className="font-semibold text-sub">{next.stageLabel}</b>
              {` · ${ next.phaseTitle } · ${ next.phaseDone }/${ next.phaseTotal } Step`}
            </span>
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-gray4">
              <span className="block h-full origin-left animate-growX rounded-full bg-primary motion-reduce:animate-none" style={{ animationDelay: '250ms', width: `${ (next.phaseDone / next.phaseTotal) * 100 }%` }} />
            </span>
          </div>
        )}

      </div>

      <Panel icon={TrendingUp} title="이번 주" order={2} className="md:order-4">
        <p className="mt-3 text-3xl font-bold text-main">{`${ shownWeek }점`}</p>
        <p className="mt-1 text-xs text-gray2">{'Step을 마치면 점수가 쌓여요'}</p>
        <dl className="mt-5 grid grid-cols-2 gap-3 text-xs text-gray1">
          <div className="rounded-xl bg-extreme-light p-3">
            <dt>{'지금까지'}</dt>
            <dd className="mt-0.5 text-sm font-bold text-main">{`${ shownTotal }점`}</dd>
          </div>
          <div className="rounded-xl bg-extreme-light p-3">
            <dt>{'최고 연속 정답'}</dt>
            <dd className="mt-0.5 text-sm font-bold text-main">{record.bestCorrectRun}</dd>
          </div>
        </dl>
      </Panel>

      <div className="flex flex-col gap-4 md:order-3 md:col-span-2">
        <Panel icon={Lightbulb} title="최근 알게 된 것" order={3} className="flex-1">
          {record.learned.length ? (
            <ul className="mt-3 divide-y divide-gray4">
              {record.learned.slice(0, 5).map((item, i) => (
                <li key={item.key} style={delay(350 + (i * 50))} className="flex animate-rise motion-reduce:animate-none items-center justify-between gap-3 py-2.5">
                  <span className="truncate text-sm text-sub">{item.title}</span>
                  <Link href={item.href} aria-label={`${ item.title } 다시 풀기`} className="flex size-9 shrink-0 items-center justify-center rounded-full text-primary transition-transform hover:-rotate-45 hover:bg-secondary">
                    <RotateCcw className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-gray1">{'Step을 마치면 알게 된 개념이 여기에 쌓여요.'}</p>
          )}
        </Panel>

        <Panel icon={BookMarked} title="다시 볼 문제" aside={record.saved.length ? `${ record.saved.length }개` : undefined} order={4} className="flex-1">
          {record.saved.length ? (
            <ul className="mt-3 divide-y divide-gray4">
              {record.saved.slice(0, 5).map((item, i) => (
                <li key={item.id} style={delay(400 + (i * 50))} className="animate-rise motion-reduce:animate-none">
                  <Link href={item.href} className="block py-2.5 hover:text-primary">
                    <span className="block text-xs text-gray2">{item.title}</span>
                    <span className="line-clamp-1 text-sm text-sub">{item.prompt}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-gray1">{'Step을 마친 화면에서 다시 보고 싶은 문제를 고를 수 있어요.'}</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
