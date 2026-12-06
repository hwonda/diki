'use client';

import { useEffect, useState } from 'react';
import { authError } from './authErrors';

const METHODS = [{ id: 'github', label: 'GitHub' }, { id: 'google', label: 'Google' }];

// 프로필 편집 화면: 계정에 연결된 로그인 방법을 보여 주고 연결·해제한다
export default function LoginMethods({ returnTo }: { returnTo: string }) {
  const [linked, setLinked] = useState<string[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setMessage(authError(new URLSearchParams(window.location.search).get('error')));
    fetch('/api/account/logins', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setLinked(data?.providers ?? []))
      .catch(() => setLinked([]));
  }, []);

  const unlink = async (id: string) => {
    const res = await fetch(`/api/account/logins?provider=${ id }`, { method: 'DELETE' }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (res?.ok) setLinked(data.providers);
    setMessage(res?.ok ? null : data?.message ?? '해제하지 못했습니다. 다시 시도해 주세요.');
  };

  return (
    <section aria-labelledby="login-methods">
      <h2 id="login-methods" className="mb-2 font-medium text-main">{'로그인 방법'}</h2>
      <ul className="divide-y divide-gray4 rounded-lg border border-gray3">
        {METHODS.map(({ id, label }) => {
          const on = linked?.includes(id);
          return (
            <li key={id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-main">
                {label}
                <span className={`ml-2 text-sm ${ on ? 'text-primary' : 'text-gray2' }`}>{linked === null ? '확인 중…' : on ? '연결됨' : '연결 안 됨'}</span>
              </span>
              {linked !== null && (on ? (
                <button type="button" onClick={() => unlink(id)} disabled={linked.length < 2} className="text-sm text-gray1 hover:text-level-5 disabled:cursor-not-allowed disabled:opacity-50">{'해제'}</button>
              ) : (
                <a href={`/api/auth/${ id }?link=true&next=${ encodeURIComponent(returnTo) }`} className="text-sm font-medium text-primary hover:underline">{'연결'}</a>
              ))}
            </li>
          );
        })}
      </ul>
      {message && <p role="alert" className="p-1 text-sm text-level-5">{message}</p>}
      <p className="p-1 text-sm text-gray2">{'연결한 방법 중 아무거나로 로그인하면 같은 계정으로 들어옵니다. 마지막 하나는 해제할 수 없고, 해제한 방법은 여기서 다시 연결하기 전까지 로그인에 쓸 수 없습니다.'}</p>
    </section>
  );
}
