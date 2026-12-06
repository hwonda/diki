'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import BackLink from '@/components/common/BackLink';
import { StageSummary } from '@/content/types';
import { useLearnRecord } from '@/hooks/useLearnRecord';
import { delay } from '@/hooks/useCountUp';
import LearnDashboard from './LearnDashboard';

export default function LearnClient({ stages, intros }: { stages: StageSummary[]; intros: Record<string, string> }) {
  const { record, progress } = useLearnRecord();
  const router = useRouter();
  const searchParams = useSearchParams();
  // 이미 시작한 회원은 시작 단계 고르기를 건너뛴다
  const [choosing] = useState(() => searchParams.get('choose') === '1' && !record.startStage && Object.keys(progress).length === 0);
  const oldStage = searchParams.get('stage');

  // 예전 코스 지도 주소는 새 주소로 넘긴다
  useEffect(() => {
    if (oldStage) router.replace(`/learn/course?stage=${ encodeURIComponent(oldStage) }`);
  }, [oldStage, router]);

  if (oldStage) return null;

  return (
    <div className="py-8">
      <BackLink href="/" label="홈" className="mb-4" />
      <h1 className="animate-rise text-2xl font-bold text-main motion-reduce:animate-none">{'학습하기'}</h1>
      <p className="mt-1 animate-rise text-sm text-gray1 motion-reduce:animate-none" style={delay(60)}>{'입문부터 마스터까지, 한 Step에 한 개념씩 쌓아갑니다'}</p>

      <div className="mt-8">
        <LearnDashboard stages={stages} intros={intros} choosing={choosing} onPick={(stageId) => router.push(`/learn/course?stage=${ stageId }`)} />
      </div>
    </div>
  );
}
