import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applySession,
  currentStreak,
  EMPTY_RECORD,
  findNextStep,
  parseRecord,
  reviewSteps,
  scoreSession,
  toggleSaved,
  unlockedStages,
  weekDays,
  weekPoints,
  weekStart,
} from '../../../components/learn/learnRecord';

const step = (id: string) => ({ id, title: id.toUpperCase(), summary: '' });
const stages = [
  { id: 'beginner', label: '입문', description: '', phases: [{ id: 'p1', title: '주제1', steps: [step('a'), step('b')] }] },
  { id: 'basic', label: '기초', description: '', phases: [{ id: 'p2', title: '주제2', steps: [step('c')] }] },
  { id: 'mid', label: '중급', description: '', phases: [{ id: 'p3', title: '주제3', steps: [step('d')] }] },
];
const done = (review = false) => ({ completed: true, review, attempts: 1, updatedAt: '2026-11-12' });

test('주는 월요일에 시작한다', () => {
  assert.equal(weekStart('2026-11-12'), '2026-11-09');
  assert.equal(weekStart('2026-11-09'), '2026-11-09');
  assert.equal(weekStart('2026-11-15'), '2026-11-09');
  assert.deepEqual(weekDays('2026-11-12'), ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15']);
});

test('연속 학습일: 오늘 또는 어제까지 이어진 날만 센다', () => {
  assert.equal(currentStreak(['2026-11-10', '2026-11-11', '2026-11-12'], '2026-11-12'), 3);
  assert.equal(currentStreak(['2026-11-10', '2026-11-11'], '2026-11-12'), 2);
  assert.equal(currentStreak(['2026-11-09', '2026-11-10'], '2026-11-12'), 0);
  assert.equal(currentStreak(['2026-10-31', '2026-11-01'], '2026-11-01'), 2);
});

test('세션 기록: 하루는 한 번만, 점수는 날짜별로 더하고 최근 항목은 앞으로', () => {
  const session = (date: string, key: string) => ({ date, points: 30, correctRun: 2, learned: { key, href: '/x', title: key }, at: `${ date }T00:00:00Z` });
  let record = applySession(EMPTY_RECORD, session('2026-11-11', 'a'));
  record = applySession(record, session('2026-11-12', 'b'));
  record = applySession(record, session('2026-11-12', 'a'));
  assert.deepEqual(record.days, ['2026-11-11', '2026-11-12']);
  assert.equal(record.points['2026-11-12'], 60);
  assert.equal(weekPoints(record, '2026-11-12'), 90);
  assert.equal(weekPoints(record, '2026-11-16'), 0);
  assert.deepEqual(record.learned.map((i) => i.key), ['a', 'b']);
});

test('다시 볼 문제는 누를 때마다 저장·해제된다', () => {
  const q = { id: 'q1', href: '/x', title: 'X', prompt: '?', at: 'now' };
  const saved = toggleSaved(EMPTY_RECORD, q);
  assert.equal(saved.saved.length, 1);
  assert.equal(toggleSaved(saved, q).saved.length, 0);
});

test('깨진 저장값은 빈 기록으로 읽는다', () => {
  assert.deepEqual(parseRecord('not json'), EMPTY_RECORD);
  assert.deepEqual(parseRecord(JSON.stringify({ days: ['bad', '2026-11-12'], points: { a: 'x', '2026-11-12': 5 } })).days, ['2026-11-12']);
});

test('시작 단계까지는 앞 단계를 마치지 않아도 열린다', () => {
  assert.deepEqual(unlockedStages(stages, {}, null), [true, false, false]);
  assert.deepEqual(unlockedStages(stages, {}, 'basic'), [true, true, false]);
  assert.deepEqual(unlockedStages(stages, { 'beginner/p1/a': done(), 'beginner/p1/b': done() }, null), [true, true, false]);
});

test('다음 Step은 시작 단계부터 코스 순서대로 고른다', () => {
  assert.equal(findNextStep(stages, {}, null)?.href, '/learn/beginner/p1/a');
  assert.equal(findNextStep(stages, { 'beginner/p1/a': done() }, null)?.phaseDone, 1);
  assert.equal(findNextStep(stages, {}, 'basic')?.href, '/learn/basic/p2/c');
  assert.equal(findNextStep(stages, { 'beginner/p1/a': done(), 'beginner/p1/b': done(), 'basic/p2/c': done(), 'mid/p3/d': done() }, null), null);
  assert.deepEqual(reviewSteps(stages, { 'basic/p2/c': done(true) }).map((s) => s.title), ['C']);
});

test('점수: 첫 시도 정답 10점, 완료 10점, 모두 맞히면 20점 더', () => {
  assert.equal(scoreSession(4, 4).total, 70);
  assert.equal(scoreSession(4, 2).total, 30);
  assert.equal(scoreSession(4, 2).bonuses.length, 1);
});
