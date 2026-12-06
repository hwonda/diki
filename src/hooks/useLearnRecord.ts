'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { logout } from '@/store/authSlice';
import { applyAction, EMPTY_DATA, toDateKey, toLearnData, type LearnAction, type LearnData, type SavedQuestion } from '@/components/learn/learnRecord';

type Status = 'loading' | 'ready' | 'guest' | 'error';

interface Store {
  owner: string | null;
  status: Status;
  data: LearnData;
  failed: LearnAction | null;
}

// 학습 기록은 계정에 저장한다. 여러 컴포넌트가 한 번 불러온 값을 함께 쓴다
let store: Store = { owner: null, status: 'loading', data: EMPTY_DATA, failed: null };
const listeners = new Set<()=> void>();
const getStore = () => store;

function setStore(patch: Partial<Store>) {
  store = { ...store, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: ()=> void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// 응답이 오기 전에 계정이 바뀌었으면 버린다. 세션이 없으면 guest 로 바꾼다
async function request(owner: string, action?: LearnAction): Promise<boolean> {
  const response = await fetch('/api/learn', action
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) }
    : { cache: 'no-store' }).catch(() => null);
  if (store.owner !== owner) return true;
  if (response?.status === 401) setStore({ status: 'guest', data: EMPTY_DATA, failed: null });
  else if (response?.ok) setStore({ status: 'ready', data: toLearnData(await response.json()) });
  else return false;
  return true;
}

const load = async (owner: string) => {
  if (!(await request(owner))) setStore({ status: 'error' });
};

// 화면에 먼저 반영하고 저장한다. 실패하면 서버 기록을 다시 불러오고 같은 요청을 다시 보낼 수 있게 남겨 둔다
async function send(action: LearnAction) {
  const { owner, status, data } = store;
  if (!owner || status !== 'ready') return;
  setStore({ failed: null, data: applyAction(data, action, new Date().toISOString()) });
  if ((await request(owner, action)) || store.owner !== owner) return;
  setStore({ failed: action });
  await request(owner);
}

export function useLearnRecord() {
  const dispatch = useDispatch();
  const auth = useSelector((state: RootState) => state.auth);
  const { status, data, failed } = useSyncExternalStore(subscribe, getStore, getStore);
  const [today, setToday] = useState('');
  const owner = auth.isLoggedIn ? auth.user?.username ?? null : null;

  useEffect(() => setToday(toDateKey(new Date())), []);

  useEffect(() => {
    if (auth.loading) return;
    if (!owner) {
      if (store.owner || store.status !== 'guest') setStore({ owner: null, status: 'guest', data: EMPTY_DATA, failed: null });
    } else if (store.owner !== owner) {
      setStore({ owner, status: 'loading', data: EMPTY_DATA, failed: null });
      load(owner);
    }
  }, [auth.loading, owner]);

  // 화면에는 로그인으로 보이지만 세션이 끝났으면 로그아웃 상태로 맞춘다
  useEffect(() => {
    if (status === 'guest' && owner && store.owner === owner) dispatch(logout());
  }, [status, owner, dispatch]);

  const setStartStage = useCallback((stageId: string) => send({ type: 'stage', stageId }), []);
  const toggleSave = useCallback((question: Omit<SavedQuestion, 'at'>, saved: boolean) => send({ type: 'save', saved, question }), []);
  const recordSession = useCallback((result: Omit<Extract<LearnAction, { type: 'session' }>, 'type' | 'id' | 'date'>) => send({ ...result, type: 'session', id: crypto.randomUUID(), date: toDateKey(new Date()) }), []);
  const retry = useCallback(() => {
    if (store.failed) send(store.failed);
  }, []);

  return { status, ready: status === 'ready', record: data.record, progress: data.progress, today, saveFailed: !!failed, setStartStage, recordSession, toggleSave, retry };
}
