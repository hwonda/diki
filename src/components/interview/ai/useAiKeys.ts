'use client';

import { useCallback, useEffect, useState } from 'react';
import { aiFetch, AiClientError, CLAUDE_PROVIDER, clearStoredApiKey, EMPTY_PUBLIC_STATE, readStoredApiKey, type PublicKeyState } from './aiClient';

type Status = 'loading' | 'ready' | 'unavailable';

// 브라우저에 저장한 API 키가 있으면 서버 연결보다 우선한다
function withStoredKey(server: PublicKeyState): PublicKeyState {
  const stored = readStoredApiKey();
  if (!stored) return server;
  return {
    ...server,
    providers: [
      { id: CLAUDE_PROVIDER, masked: stored.masked, model: stored.model, addedAt: stored.addedAt },
      ...server.providers.filter((p) => p.id !== CLAUDE_PROVIDER),
    ],
    active: CLAUDE_PROVIDER,
  };
}

export function useAiKeys() {
  const [status, setStatus] = useState<Status>('loading');
  const [state, setState] = useState<PublicKeyState>(EMPTY_PUBLIC_STATE);

  const load = useCallback(async () => {
    try {
      setState(withStoredKey(await aiFetch<PublicKeyState>('/keys')));
      setStatus('ready');
    } catch (error) {
      const unavailable = error instanceof AiClientError && error.code === 'unavailable';
      setState(withStoredKey(EMPTY_PUBLIC_STATE));
      setStatus(unavailable && !readStoredApiKey() ? 'unavailable' : 'ready');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const remove = useCallback(async () => {
    const hadStoredKey = !!readStoredApiKey();
    clearStoredApiKey();
    try {
      await aiFetch<PublicKeyState>('/keys', { method: 'DELETE' });
    } catch (error) {
      if (!hadStoredKey) throw error;
    }
    await load();
  }, [load]);

  return { status, state, remove, refresh: load };
}
