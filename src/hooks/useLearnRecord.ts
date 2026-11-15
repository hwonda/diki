'use client';

import { useCallback, useEffect, useState } from 'react';
import { applySession, EMPTY_RECORD, parseRecord, toDateKey, toggleSaved, type LearnRecord, type SavedQuestion, type SessionResult } from '@/components/learn/learnRecord';

// 서버 저장(TODO 4~5단계) 전까지 진도와 마찬가지로 브라우저에만 보관한다
const STORAGE_KEY = 'diki-learn-record-v1';
const EVENT_NAME = 'diki-learn-record-change';

function read(): LearnRecord {
  try {
    return parseRecord(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return EMPTY_RECORD;
  }
}

export function useLearnRecord() {
  const [record, setRecord] = useState<LearnRecord>(EMPTY_RECORD);
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState('');

  useEffect(() => {
    const sync = () => setRecord(read());
    sync();
    setToday(toDateKey(new Date()));
    setReady(true);
    window.addEventListener('storage', sync);
    window.addEventListener(EVENT_NAME, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(EVENT_NAME, sync);
    };
  }, []);

  const update = useCallback((change: (current: LearnRecord)=> LearnRecord) => {
    const next = change(read());
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT_NAME));
    } catch {
      setRecord(next);
    }
  }, []);

  const setStartStage = useCallback((stageId: string) => update((current) => ({ ...current, startStage: stageId })), [update]);
  const recordSession = useCallback((result: Omit<SessionResult, 'date' | 'at'>) => update((current) => applySession(current, {
    ...result,
    date: toDateKey(new Date()),
    at: new Date().toISOString(),
  })), [update]);
  const toggleSave = useCallback((question: Omit<SavedQuestion, 'at'>) => update((current) => toggleSaved(current, { ...question, at: new Date().toISOString() })), [update]);

  return { ready, record, today, setStartStage, recordSession, toggleSave };
}
