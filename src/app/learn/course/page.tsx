import { Suspense } from 'react';
import { Metadata } from 'next';
import CourseClient from '@/components/learn/CourseClient';
import LearnGate from '@/components/learn/LearnGate';
import { getStageSummaries } from '@/content/terms';

export function generateMetadata(): Metadata {
  return {
    title: '코스 지도',
    description: '단계별 Phase와 Step을 한눈에 보고 이어서 학습합니다.',
  };
}

export default function CoursePage() {
  return (
    <Suspense>
      <LearnGate>
        <CourseClient stages={getStageSummaries()} />
      </LearnGate>
    </Suspense>
  );
}
