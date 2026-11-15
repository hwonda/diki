import { isCourseComplete, stepKey, type StageSummary, type StepRecord } from '@diki/core';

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

export function parseRecord(raw: string | null): LearnRecord {
  if (!raw) return EMPTY_RECORD;
  try {
    const data = JSON.parse(raw);
    if (!isObject(data)) return EMPTY_RECORD;
    const points = isObject(data.points)
      ? Object.fromEntries(Object.entries(data.points).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)))
      : {};
    return {
      startStage: typeof data.startStage === 'string' ? data.startStage : null,
      days: list<string>(data.days, (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)),
      points: points as Record<string, number>,
      bestCorrectRun: typeof data.bestCorrectRun === 'number' ? data.bestCorrectRun : 0,
      learned: list<LearnedItem>(data.learned, (i) => isObject(i) && typeof i.key === 'string' && typeof i.href === 'string' && typeof i.title === 'string'),
      saved: list<SavedQuestion>(data.saved, (i) => isObject(i) && typeof i.id === 'string' && typeof i.href === 'string' && typeof i.prompt === 'string'),
    };
  } catch {
    return EMPTY_RECORD;
  }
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

export function toggleSaved(record: LearnRecord, question: SavedQuestion): LearnRecord {
  const exists = record.saved.some((item) => item.id === question.id);
  return {
    ...record,
    saved: exists ? record.saved.filter((item) => item.id !== question.id) : [question, ...record.saved].slice(0, MAX_SAVED),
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
  title: string;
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
          title: step.title,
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
