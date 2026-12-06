'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Lock } from 'lucide-react';
import BackLink from '@/components/common/BackLink';
import CourseMap, { CourseActivity } from '@/components/course/CourseMap';
import { StageSummary } from '@/content/types';
import { computePhaseStates } from '@/content/progress';
import { useLearnRecord } from '@/hooks/useLearnRecord';
import { delay } from '@/hooks/useCountUp';
import { StageChooser } from './LearnDashboard';
import { unlockedStages } from './learnRecord';

const activities: CourseActivity[] = [
  { label: '개념 설명', description: '핵심 정의와 필요한 이유를 읽습니다', minutes: 3 },
  { label: '예시', description: '실제 데이터 상황에서 개념을 확인합니다', minutes: 2 },
  { label: '확인 문제', description: '이해한 내용을 문제로 점검합니다', minutes: 3 },
  { label: '해설', description: '정답과 오답 이유, 연결 용어를 봅니다', minutes: 2 },
];

export default function CourseClient({ stages }: { stages: StageSummary[] }) {
  const { ready, record, progress, setStartStage } = useLearnRecord();
  const searchParams = useSearchParams();
  const [chosenStage, setSelectedStage] = useState<string | null>(searchParams.get('stage'));
  const [choosing, setChoosing] = useState(false);

  // 고른 시작 단계까지는 열려 있고, 그 뒤는 앞 단계를 모두 완료해야 열린다
  const unlocked = useMemo(() => unlockedStages(stages, progress, record.startStage), [stages, progress, record.startStage]);

  // 잠긴 단계는 고를 수 없다. 주소로 잠긴 단계가 들어오면 열려 있는 마지막 단계를 보여 준다
  const lastOpen = Math.max(0, unlocked.lastIndexOf(true));
  const chosenIndex = stages.findIndex((s) => s.id === chosenStage);
  const stageIndex = chosenIndex >= 0 && unlocked[chosenIndex] ? chosenIndex : lastOpen;
  const stage = stages[stageIndex];
  const phases = computePhaseStates(stage.phases, stage.id, progress, unlocked[stageIndex]);
  const startLabel = stages.find((s) => s.id === record.startStage)?.label ?? stages[0]?.label;

  const selectStage = (stageId: string) => {
    window.history.replaceState(null, '', `/learn/course?stage=${ stageId }`);
    setSelectedStage(stageId);
  };

  const pickStart = (stageId: string) => {
    setStartStage(stageId);
    selectStage(stageId);
    setChoosing(false);
  };

  return (
    <div className="py-8">
      <BackLink href="/learn" label="학습하기" className="mb-4" />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="animate-rise text-2xl font-bold text-main motion-reduce:animate-none">{'코스 지도'}</h1>
        {!choosing && (
          <p style={delay(60)} className="flex animate-rise items-center gap-2 text-sm text-gray1 motion-reduce:animate-none">
            {`시작 단계 · ${ startLabel }`}
            <button onClick={() => setChoosing(true)} className="font-semibold text-primary hover:underline">{'단계 바꾸기'}</button>
          </p>
        )}
      </div>

      {choosing ? (
        <div className="py-8">
          <StageChooser stages={stages} initial={record.startStage} onPick={pickStart} />
        </div>
      ) : (
        <>
          <ol className="mt-8 flex w-full items-start pb-2">
            {stages.map((s, i) => {
              const isSelected = s.id === stage.id;
              const locked = !unlocked[i];
              return (
                <li key={s.id} style={delay(120 + (i * 70))} className={`flex animate-rise items-start motion-reduce:animate-none ${ i < stages.length - 1 ? 'flex-1' : '' }`}>
                  <button
                    onClick={() => selectStage(s.id)}
                    disabled={locked}
                    aria-current={isSelected ? 'step' : undefined}
                    aria-label={`${ s.label }${ locked ? ' (잠김)' : '' }`}
                    title={locked ? `${ stages[i - 1]?.label } 단계를 모두 완료하면 열려요` : undefined}
                    className="group flex min-w-12 flex-col items-center gap-2 transition-transform enabled:active:scale-95 disabled:cursor-not-allowed"
                  >
                    <span className={`flex size-10 items-center justify-center rounded-full text-sm font-bold transition-all duration-300 group-enabled:group-hover:scale-110
                  ${ isSelected
                  ? 'bg-primary text-background shadow-md'
                  : locked
                    ? 'bg-extreme-light text-gray2'
                    : 'bg-extreme-light text-sub group-hover:bg-secondary group-hover:text-accent' }`}
                    >
                      {locked ? <Lock className="size-4" /> : i + 1}
                    </span>
                    <span className={`whitespace-nowrap text-sm ${ isSelected ? 'font-semibold text-primary' : locked ? 'text-gray1' : 'text-sub' }`}>
                      {s.label}
                    </span>
                  </button>
                  {i < stages.length - 1 && <span className="mx-1 mt-5 h-0.5 min-w-3 flex-1 rounded-full bg-gray4 sm:mx-2" />}
                </li>
              );
            })}
          </ol>

          <div key={stage.id} className="mb-6 mt-4 animate-rise rounded-xl bg-extreme-light px-4 py-3 motion-reduce:animate-none">
            <p className="text-sm text-sub">
              <span className="mr-2 font-semibold text-primary">{`${ stage.label } 목표`}</span>
              {stage.description}
            </p>
          </div>

          <div key={`map-${ stage.id }`} style={delay(80)} className="animate-rise motion-reduce:animate-none">
            <CourseMap
              key={`${ stage.id }-${ ready }`}
              phases={phases}
              activities={activities}
              basePath={`/learn/${ stage.id }`}
              startLabel="학습 시작하기"
            />
          </div>
        </>
      )}
    </div>
  );
}
