'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import type { StageSummary } from '@/content/types';
import { useLearnRecord } from '@/hooks/useLearnRecord';
import { StageChooser } from '@/components/learn/LearnDashboard';
import AsciiBackground from './AsciiBackground';
import ContentBackdrop, { HALO } from './ContentBackdrop';
import LessonDeck, { type DeckCard } from './LessonDeck';

interface HomeClientProps {
  stages: StageSummary[];
  deck: DeckCard[];
  totalSteps: number;
  children?: ReactNode;
}

const START_PATH = '/learn?choose=1';

// 첫 화면은 항상 랜딩이다. 처음이면 시작 단계를 고르고, 이미 시작했으면 학습하기로 이어 간다
export default function HomeClient({ stages, deck, totalSteps, children }: HomeClientProps) {
  const router = useRouter();
  const learn = useLearnRecord();
  const [choosing, setChoosing] = useState(false);
  const guest = learn.status === 'guest';
  const started = learn.ready && (!!learn.record.startStage || Object.keys(learn.progress).length > 0);

  const pick = (stageId: string) => {
    learn.setStartStage(stageId);
    router.push(`/learn/course?stage=${ stageId }`);
  };

  const primary = 'flex items-center gap-2 rounded-full bg-primary px-6 py-3.5 font-semibold text-background hover:opacity-90';

  return (
    <>
      {!choosing && <AsciiBackground />}
      <div className="mx-auto max-w-5xl px-4">
        {choosing ? (
          <div className="py-12">
            <StageChooser stages={stages} initial={learn.record.startStage} onPick={pick} />
          </div>
        ) : (
          <section className="grid items-center gap-12 py-10 md:grid-cols-2 md:py-20">
            <div data-ascii-calm className="relative">
              <ContentBackdrop />
              <h1 className="text-4xl font-bold leading-tight tracking-tight text-main md:text-5xl">
                {'하루 한 개념씩'}
                <br />
                {'데이터 지식 쌓기'}
              </h1>
              <p className="mt-5 max-w-md text-base leading-relaxed text-gray1" style={HALO}>{'데이터·AI 용어를 짧은 설명과 문제로 익혀요. 로그인하면 어디서든 이어서 학습할 수 있어요.'}</p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {started ? (
                  <Link href="/learn" className={primary}>
                    {'이어서 학습하기'}
                    <ArrowRight className="size-4" />
                  </Link>
                ) : (
                  <button onClick={() => (learn.ready ? setChoosing(true) : router.push(guest ? `/login?next=${ encodeURIComponent(START_PATH) }` : START_PATH))} className={primary}>
                    {'학습 시작하기'}
                    <ArrowRight className="size-4" />
                  </button>
                )}
                <Link href="/posts" className="rounded-full border border-light px-6 py-3.5 font-semibold text-sub transition-colors hover:border-primary hover:bg-background hover:text-primary">{'용어사전 보기'}</Link>
              </div>
              <p className="mt-4 text-xs text-gray2" style={HALO}>{'학습 기록은 계정에 저장돼요.'}</p>
            </div>
            <div data-ascii-calm>
              <LessonDeck cards={deck} note={`입문부터 마스터까지 ${ totalSteps } Step`} />
            </div>
          </section>
        )}
      </div>
      {children}
    </>
  );
}
