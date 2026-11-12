import { stepKey, type PhaseSummary, type StepRecord } from '@diki/core';

export type PracticeStatus = 'new' | 'done' | 'review';
export type MockScope = 'all' | 'review' | 'new';

export interface PracticeQuestion {
  key: string;
  phaseId: string;
  phaseTitle: string;
  stepId: string;
  title: string;
  status: PracticeStatus;
  href: string;
}

// 면접 준비에는 선수 순서가 없으므로 잠금 없이 모든 질문을 연다
export function listPracticeQuestions(roleId: string, phases: PhaseSummary[], records: Record<string, StepRecord>): PracticeQuestion[] {
  return phases.flatMap((phase) => phase.steps.map((step) => {
    const key = stepKey(roleId, phase.id, step.id);
    const record = records[key];
    const status: PracticeStatus = record?.review ? 'review' : record?.completed ? 'done' : 'new';
    return { key, phaseId: phase.id, phaseTitle: phase.title, stepId: step.id, title: step.title, status, href: `/interview/${ roleId }/${ phase.id }/${ step.id }` };
  }));
}

export function summarizePractice(questions: PracticeQuestion[]) {
  const review = questions.filter((q) => q.status === 'review').length;
  const fresh = questions.filter((q) => q.status === 'new').length;
  return { total: questions.length, practiced: questions.length - fresh, review, fresh };
}

// 재연습이 먼저, 없으면 아직 연습하지 않은 첫 질문
export function nextPractice(questions: PracticeQuestion[]): PracticeQuestion | null {
  return questions.find((q) => q.status === 'review') ?? questions.find((q) => q.status === 'new') ?? null;
}

export function pickMockQuestions(questions: PracticeQuestion[], scope: MockScope, count: number, random: ()=> number = Math.random): PracticeQuestion[] {
  const pool = scope === 'all' ? [...questions] : questions.filter((q) => q.status === scope);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
