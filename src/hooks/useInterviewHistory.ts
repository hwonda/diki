'use client';

import { useCallback, useEffect, useState } from 'react';

export interface AnswerEntry {
  answer: string;
  met: number;
  total: number;
  mode: 'practice' | 'mock';
  at: string;
}

type History = Record<string, AnswerEntry[]>;

// 서버 저장(TODO 4~5단계) 전까지 진도와 마찬가지로 브라우저에만 보관한다
const STORAGE_KEY = 'diki-interview-history-v1';
const EVENT_NAME = 'diki-interview-history-change';
const MAX_ENTRIES = 5;

function readHistory(): History {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function useInterviewHistory() {
  const [history, setHistory] = useState<History>({});

  useEffect(() => {
    const sync = () => setHistory(readHistory());
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener(EVENT_NAME, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(EVENT_NAME, sync);
    };
  }, []);

  const addEntry = useCallback((key: string, entry: Omit<AnswerEntry, 'at'>) => {
    const current = readHistory();
    const next = { ...current, [key]: [{ ...entry, at: new Date().toISOString() }, ...(current[key] ?? [])].slice(0, MAX_ENTRIES) };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT_NAME));
    } catch {
      setHistory(next);
    }
  }, []);

  return { history, addEntry };
}
