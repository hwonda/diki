import { applyAttempt, EMPTY_PROGRESS, isCourseComplete, stepKey, type StageSummary, type StepRecord } from '@diki/core';

export interface LearnedItem {
  key: string;
  href: string;
  title: string;
  at: string;
}

export interface SavedQuestion {
  id: string;
  href: string;
  title: string;
  prompt: string;
  at: string;
}

export interface LearnRecord {
  startStage: string | null;
  days: string[];
  points: Record<string, number>;
  bestCorrectRun: number;
  learned: LearnedItem[];
  saved: SavedQuestion[];
}

export interface SessionResult {
  date: string;
  points: number;
  correctRun: number;
  learned: Omit<LearnedItem, 'at'>;
  at: string;
}

export const EMPTY_RECORD: LearnRecord = { startStage: null, days: [], points: {}, bestCorrectRun: 0, learned: [], saved: [] };

const MAX_DAYS = 400;
const MAX_LEARNED = 20;
const MAX_SAVED = 100;
const DAY_MS = 86_400_000;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const SESSION_ID = /^[A-Za-z0-9-]{8,64}$/;
const MAX_APPLIED = 20;
const MAX_QUESTIONS = 50;

const pad = (n: number) => String(n).padStart(2, '0');

export const toDateKey = (date: Date) => `${ date.getFullYear() }-${ pad(date.getMonth() + 1) }-${ pad(date.getDate()) }`;

const fromDateKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const shiftDays = (key: string, days: number) => toDateKey(new Date(fromDateKey(key).getTime() + (days * DAY_MS) + (DAY_MS / 2)));

// 월요일 0시에 새 주가 시작한다
export function weekStart(dateKey: string): string {
  const day = fromDateKey(dateKey).getDay();
  return shiftDays(dateKey, -((day + 6) % 7));
}

export function weekDays(dateKey: string): string[] {
  const start = weekStart(dateKey);
  return Array.from({ length: 7 }, (_, i) => shiftDays(start, i));
}

// 오늘 또는 어제까지 이어진 연속 학습일 수
export function currentStreak(days: string[], today: string): number {
  const set = new Set(days);
  let cursor = set.has(today) ? today : shiftDays(today, -1);
  let count = 0;
  while (set.has(cursor)) {
    count++;
    cursor = shiftDays(cursor, -1);
  }
  return count;
}

export function weekPoints(record: LearnRecord, today: string): number {
  return weekDays(today).reduce((sum, day) => sum + (record.points[day] ?? 0), 0);
}

export function totalPoints(record: LearnRecord): number {
  return Object.values(record.points).reduce((sum, value) => sum + value, 0);
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const list = <T>(value: unknown, valid: (item: unknown)=> boolean): T[] => (Array.isArray(value) ? value.filter(valid) as T[] : []);

export function toRecord(data: unknown): LearnRecord {
  if (!isObject(data)) return EMPTY_RECORD;
  const points = isObject(data.points)
    ? Object.fromEntries(Object.entries(data.points).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)))
    : {};
  return {
    startStage: typeof data.startStage === 'string' ? data.startStage : null,
    days: list<string>(data.days, (d) => typeof d === 'string' && DATE_KEY.test(d)),
    points: points as Record<string, number>,
    bestCorrectRun: typeof data.bestCorrectRun === 'number' ? data.bestCorrectRun : 0,
    learned: list<LearnedItem>(data.learned, (i) => isObject(i) && typeof i.key === 'string' && typeof i.href === 'string' && typeof i.title === 'string'),
    saved: list<SavedQuestion>(data.saved, (i) => isObject(i) && typeof i.id === 'string' && typeof i.href === 'string' && typeof i.prompt === 'string'),
  };
}

export function applySession(record: LearnRecord, result: SessionResult): LearnRecord {
  const days = record.days.includes(result.date) ? record.days : [...record.days, result.date].sort().slice(-MAX_DAYS);
  return {
    ...record,
    days,
    points: { ...record.points, [result.date]: (record.points[result.date] ?? 0) + result.points },
    bestCorrectRun: Math.max(record.bestCorrectRun, result.correctRun),
    learned: [{ ...result.learned, at: result.at }, ...record.learned.filter((item) => item.key !== result.learned.key)].slice(0, MAX_LEARNED),
  };
}

// 원하는 상태로 맞추므로 같은 요청을 다시 보내도 결과가 같다
export function setSaved(record: LearnRecord, question: SavedQuestion, saved: boolean): LearnRecord {
  const exists = record.saved.some((item) => item.id === question.id);
  if (saved === exists) return record;
  return {
    ...record,
    saved: saved ? [question, ...record.saved].slice(0, MAX_SAVED) : record.saved.filter((item) => item.id !== question.id),
  };
}

// 고른 시작 단계까지는 앞 단계를 마치지 않아도 연다
export function unlockedStages(stages: StageSummary[], records: Record<string, StepRecord>, startStage: string | null): boolean[] {
  const startIndex = Math.max(0, stages.findIndex((s) => s.id === startStage));
  return stages.map((_, i) => i <= startIndex || isCourseComplete(stages[i - 1].phases, stages[i - 1].id, records));
}

export interface NextStep {
  stageId: string;
  stageLabel: string;
  phaseTitle: string;
  stepId: string;
  title: string;
  summary: string;
  href: string;
  phaseDone: number;
  phaseTotal: number;
}

// 시작 단계부터 코스 순서대로 아직 마치지 않은 첫 Step
export function findNextStep(stages: StageSummary[], records: Record<string, StepRecord>, startStage: string | null): NextStep | null {
  const startIndex = Math.max(0, stages.findIndex((s) => s.id === startStage));
  for (const stage of stages.slice(startIndex)) {
    for (const phase of stage.phases) {
      const done = phase.steps.filter((step) => records[stepKey(stage.id, phase.id, step.id)]?.completed).length;
      const step = phase.steps.find((s) => !records[stepKey(stage.id, phase.id, s.id)]?.completed);
      if (step) {
        return {
          stageId: stage.id,
          stageLabel: stage.label,
          phaseTitle: phase.title,
          stepId: step.id,
          title: step.title,
          summary: step.summary,
          href: `/learn/${ stage.id }/${ phase.id }/${ step.id }`,
          phaseDone: done,
          phaseTotal: phase.steps.length,
        };
      }
    }
  }
  return null;
}

export function reviewSteps(stages: StageSummary[], records: Record<string, StepRecord>): { title: string; href: string }[] {
  return stages.flatMap((stage) => stage.phases.flatMap((phase) => phase.steps
    .filter((step) => records[stepKey(stage.id, phase.id, step.id)]?.review)
    .map((step) => ({ title: step.title, href: `/learn/${ stage.id }/${ phase.id }/${ step.id }` }))));
}

// 첫 시도 정답 10점, Step 완료 10점, 모두 첫 시도에 맞히면 20점 더
export function scoreSession(questionCount: number, firstTryCorrect: number) {
  const bonuses = [{ label: 'Step 완료', points: 10 }];
  if (questionCount > 0 && firstTryCorrect === questionCount) bonuses.push({ label: '모두 첫 시도에 정답', points: 20 });
  const base = firstTryCorrect * 10;
  return { base, bonuses, total: base + bonuses.reduce((sum, b) => sum + b.points, 0) };
}

// 계정에 저장하는 학습 기록: Step별 진도와 연속 학습·점수·저장한 문제
export interface LearnData {
  progress: Record<string, StepRecord>;
  record: LearnRecord;
  applied: string[];
}

export const EMPTY_DATA: LearnData = { progress: {}, record: EMPTY_RECORD, applied: [] };

export const toLearnData = (data: unknown): LearnData => (isObject(data)
  ? {
    progress: isObject(data.progress) ? data.progress as Record<string, StepRecord> : {},
    record: toRecord(data.record),
    applied: list<string>(data.applied, (i) => typeof i === 'string'),
  }
  : EMPTY_DATA);

export type LearnAction =
  | { type: 'stage'; stageId: string }
  | { type: 'save'; saved: boolean; question: Omit<SavedQuestion, 'at'> }
  | { type: 'session'; id: string; key: string; title: string; review: boolean; questionCount: number; firstTryCorrect: number; correctRun: number; date: string };

const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;
const upTo = (value: unknown, max: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

// 브라우저가 보낸 요청을 검사한다. 날짜는 시간대 차이를 감안해 서버 날짜와 하루까지만 다를 수 있다
export function parseAction(raw: unknown, today: string, isStep: (key: string)=> boolean): LearnAction | null {
  if (!isObject(raw)) return null;
  if (raw.type === 'stage') return text(raw.stageId, 40) ? { type: 'stage', stageId: raw.stageId } : null;
  if (raw.type === 'save') {
    const q = raw.question;
    if (typeof raw.saved !== 'boolean' || !isObject(q) || !text(q.id, 300) || !text(q.href, 300) || !text(q.title, 200) || !text(q.prompt, 1000)) return null;
    const key = q.href.slice('/learn/'.length);
    if (!q.href.startsWith('/learn/') || !isStep(key) || !q.id.startsWith(`${ key }#`)) return null;
    return { type: 'save', saved: raw.saved, question: { id: q.id, href: q.href, title: q.title, prompt: q.prompt } };
  }
  if (raw.type !== 'session') return null;
  const { id, key, title, review, questionCount, firstTryCorrect, correctRun, date } = raw;
  if (typeof id !== 'string' || !SESSION_ID.test(id) || typeof key !== 'string' || !isStep(key) || !text(title, 200) || typeof review !== 'boolean') return null;
  if (!upTo(questionCount, MAX_QUESTIONS) || !upTo(firstTryCorrect, questionCount) || !upTo(correctRun, questionCount)) return null;
  if (!text(date, 10) || !DATE_KEY.test(date) || Math.abs(fromDateKey(date).getTime() - fromDateKey(today).getTime()) > DAY_MS * 1.5) return null;
  return { type: 'session', id, key, title, review, questionCount, firstTryCorrect, correctRun, date };
}

// 서버와 브라우저가 같은 함수로 기록을 바꾼다. 이미 반영한 세션은 다시 반영하지 않는다
export function applyAction(data: LearnData, action: LearnAction, at: string): LearnData {
  if (action.type === 'stage') return { ...data, record: { ...data.record, startStage: action.stageId } };
  if (action.type === 'save') return { ...data, record: setSaved(data.record, { ...action.question, at }, action.saved) };
  if (data.applied.includes(action.id)) return data;
  return {
    applied: [action.id, ...data.applied].slice(0, MAX_APPLIED),
    progress: applyAttempt({ ...EMPTY_PROGRESS, learn: data.progress }, 'learn', action.key, { completed: true, review: action.review }, at).learn,
    record: applySession(data.record, {
      date: action.date,
      points: scoreSession(action.questionCount, action.firstTryCorrect).total,
      correctRun: action.correctRun,
      learned: { key: action.key, href: `/learn/${ action.key }`, title: action.title },
      at,
    }),
  };
}
