'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useLearnRecord } from '@/hooks/useLearnRecord';

// 학습하기는 로그인한 회원만 쓴다. 로그인하지 않았으면 로그인 화면으로 보내고, 끝나면 보던 곳으로 돌아온다
export default function LearnGate({ children }: { children: ReactNode }) {
  const { status, saveFailed, retry } = useLearnRecord();
  const router = useRouter();

  useEffect(() => {
    if (status === 'guest') router.replace(`/login?next=${ encodeURIComponent(window.location.pathname + window.location.search) }`);
  }, [status, router]);

  if (status === 'ready') {
    return (
      <>
        {saveFailed && (
          <p role="alert" className="sticky top-16 z-10 mt-4 rounded-xl bg-extreme-light px-4 py-3 text-center text-sm text-main">
            {'기록을 저장하지 못했어요.'}
            <button onClick={retry} className="ml-2 font-semibold text-primary hover:underline">{'다시 저장'}</button>
          </p>
        )}
        {children}
      </>
    );
  }
  return (
    <div role="status" className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-sm text-gray1">
      {status === 'error' ? (
        <>
          <p>{'학습 기록을 불러오지 못했어요.'}</p>
          <button onClick={() => window.location.reload()} className="rounded-full border border-light px-4 py-2 font-semibold text-sub hover:border-primary hover:text-primary">{'다시 시도'}</button>
        </>
      ) : <p>{status === 'guest' ? '로그인 화면으로 이동하는 중…' : '학습 기록을 불러오는 중…'}</p>}
    </div>
  );
}
