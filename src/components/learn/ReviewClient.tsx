'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { BookMarked, Lightbulb, RotateCcw, TrendingUp } from 'lucide-react';
import BackLink from '@/components/common/BackLink';
import { StageSummary } from '@/content/types';
import { useLearnRecord } from '@/hooks/useLearnRecord';
import { delay, useCountUp } from '@/hooks/useCountUp';
import { Panel } from './LearnDashboard';
import { reviewSteps, totalPoints } from './learnRecord';

// 목록이 길어도 등장 효과가 너무 늦어지지 않게 한다
const itemDelay = (base: number, i: number) => delay(base + (Math.min(i, 10) * 50));

export default function ReviewClient({ stages }: { stages: StageSummary[] }) {
  const { record, progress } = useLearnRecord();
  const reviews = useMemo(() => reviewSteps(stages, progress), [stages, progress]);
  const shownTotal = useCountUp(totalPoints(record), true);

  return (
    <div className="py-8">
      <BackLink href="/learn" label="학습하기" className="mb-4" />
      <h1 className="animate-rise text-2xl font-bold text-main motion-reduce:animate-none">{'복습하기'}</h1>
      <p className="mt-1 animate-rise text-sm text-gray1 motion-reduce:animate-none" style={delay(60)}>{'틀렸던 Step과 알게 된 개념을 다시 보며 다져요'}</p>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <Panel icon={RotateCcw} title="복습할 Step" aside={reviews.length ? `${ reviews.length }개` : undefined} order={1}>
          {reviews.length ? (
            <ul className="mt-3 divide-y divide-gray4">
              {reviews.map((item, i) => (
                <li key={item.href} style={itemDelay(300, i)} className="animate-rise motion-reduce:animate-none">
                  <Link href={item.href} className="flex items-center justify-between gap-3 py-2.5 text-sm text-sub hover:text-primary">
                    <span className="truncate">{item.title}</span>
                    <RotateCcw className="size-4 shrink-0 text-primary" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-gray1">{'틀린 문제가 있던 Step이 여기에 모여요.'}</p>
          )}
        </Panel>

        <Panel icon={TrendingUp} title="점수" order={2} className="md:self-start">
          <dl className="mt-3 grid grid-cols-2 gap-3 text-xs text-gray1">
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

        <Panel icon={Lightbulb} title="최근 알게 된 것" aside={record.learned.length ? `${ record.learned.length }개` : undefined} order={3}>
          {record.learned.length ? (
            <ul className="mt-3 divide-y divide-gray4">
              {record.learned.map((item, i) => (
                <li key={item.key} style={itemDelay(350, i)} className="flex animate-rise items-center justify-between gap-3 py-2.5 motion-reduce:animate-none">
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

        <Panel icon={BookMarked} title="다시 볼 문제" aside={record.saved.length ? `${ record.saved.length }개` : undefined} order={4}>
          {record.saved.length ? (
            <ul className="mt-3 divide-y divide-gray4">
              {record.saved.map((item, i) => (
                <li key={item.id} style={itemDelay(400, i)} className="animate-rise motion-reduce:animate-none">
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
