import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listPracticeQuestions, nextPractice, pickMockQuestions, summarizePractice } from '../../../components/interview/practice';

const phases = [
  { id: 'p1', title: '주제1', steps: [{ id: 'a', title: 'A', summary: '' }, { id: 'b', title: 'B', summary: '' }] },
  { id: 'p2', title: '주제2', steps: [{ id: 'c', title: 'C', summary: '' }, { id: 'd', title: 'D', summary: '' }] },
];
const record = (completed: boolean, review: boolean) => ({ completed, review, attempts: 1, updatedAt: '2026-11-06' });
const records = { 'ds/p1/a': record(true, false), 'ds/p2/c': record(true, true) };
const questions = listPracticeQuestions('ds', phases, records);

test('앞 질문을 하지 않아도 모든 질문에 들어갈 수 있고 상태를 구분한다', () => {
  assert.deepEqual(questions.map((q) => q.status), ['done', 'new', 'review', 'new']);
  assert.equal(questions[3].href, '/interview/ds/p2/d');
});

test('요약은 연습 수와 재연습 수를 센다', () => {
  assert.deepEqual(summarizePractice(questions), { total: 4, practiced: 2, review: 1, fresh: 2 });
});

test('이어서 연습은 재연습을 먼저 고른다', () => {
  assert.equal(nextPractice(questions)?.stepId, 'c');
  assert.equal(nextPractice(questions.filter((q) => q.status !== 'review'))?.stepId, 'b');
  assert.equal(nextPractice(questions.filter((q) => q.status === 'done')), null);
});

test('모의 면접은 범위 안에서 중복 없이 개수만큼 고른다', () => {
  const all = pickMockQuestions(questions, 'all', 3, () => 0.5);
  assert.equal(all.length, 3);
  assert.equal(new Set(all.map((q) => q.key)).size, 3);
  assert.deepEqual(pickMockQuestions(questions, 'review', 5).map((q) => q.stepId), ['c']);
  assert.deepEqual(pickMockQuestions(questions, 'new', 5, () => 0).map((q) => q.status), ['new', 'new']);
  assert.equal(questions[0].stepId, 'a');
});
