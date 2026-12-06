import { Suspense } from 'react';
import { Metadata } from 'next';
import ReviewClient from '@/components/learn/ReviewClient';
import LearnGate from '@/components/learn/LearnGate';
import { getStageSummaries } from '@/content/terms';

export function generateMetadata(): Metadata {
  return {
    title: '복습하기',
    description: '틀렸던 Step, 알게 된 개념, 다시 볼 문제를 모아 복습합니다.',
  };
}

export default function ReviewPage() {
  return (
    <Suspense>
      <LearnGate>
        <ReviewClient stages={getStageSummaries()} />
      </LearnGate>
    </Suspense>
  );
}
