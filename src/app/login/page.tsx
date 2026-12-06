'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import ProviderButtons from '@/components/auth/ProviderButtons';
import { authError } from '@/components/auth/authErrors';

function LoginContent() {
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const errorMsg = authError(searchParams.get('error'));

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh]">
      <div className="w-full max-w-lg p-4 md:p-8 space-y-6 bg-white dark:bg-black dark:border dark:border-accent rounded-lg shadow-md">
        <h1 className="text-2xl font-bold text-center">
          <span className="text-primary">
            {'D'}
          </span>
          {'iki 로그인'}
        </h1>

        {errorMsg ? (
          <div role="alert" className="p-2.5 mb-4 text-center text-red-700 bg-red-100 dark:bg-red-900 dark:text-red-200 rounded-lg">
            {errorMsg}
          </div>
        ) : next?.startsWith('/learn') && (
          <p className="rounded-lg bg-extreme-light p-2.5 text-center text-sm text-main">{'학습하기는 로그인한 뒤 이용할 수 있어요.'}</p>
        )}

        <div className="flex flex-col items-center space-y-2">
          <ProviderButtons next={next} />
          <p className="text-sm text-gray2">{'GitHub 또는 Google 계정으로 로그인해 학습하고 글을 작성해 보세요.'}</p>
        </div>

        <div className="w-full flex items-center justify-center gap-2 text-sm text-gray1 mt-6">
          <p>{'계정이 없으신가요?'}</p>
          <Link href={next ? `/signup?next=${ encodeURIComponent(next) }` : '/signup'} className="text-primary hover:underline font-medium">
            {'회원가입'}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex justify-center items-center min-h-[70vh]">{'로딩 중...'}</div>}>
      <LoginContent />
    </Suspense>
  );
}
