'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';
import PrivacyPolicy from '@/components/common/PrivacyPolicy';
import ProviderButtons from '@/components/auth/ProviderButtons';
import { authError } from '@/components/auth/authErrors';

function SignupContent() {
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const errorMsg = authError(searchParams.get('error'));
  const [privacyChecked, setPrivacyChecked] = useState(false);
  const [showPrivacyWarning, setShowPrivacyWarning] = useState(false);

  const handlePrivacyCheckChange = (checked: boolean) => {
    setPrivacyChecked(checked);
    if (checked) {
      setShowPrivacyWarning(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh]">
      <div className="w-full p-4 md:p-8 space-y-6 bg-white dark:bg-black dark:border dark:border-accent rounded-lg shadow-md">
        <h1 className="text-2xl font-bold text-center">
          <span className="text-primary">
            {'D'}
          </span>
          {'iki 회원가입'}
        </h1>

        {errorMsg && (
          <div role="alert" className="p-2.5 mb-4 text-center text-red-700 bg-red-100 dark:bg-red-900 dark:text-red-200 rounded-lg">
            {errorMsg}
          </div>
        )}

        <div className="space-y-5">
          <div className="bg-gray5 p-4 rounded-lg">
            <h2 className="text-lg font-medium text-main mb-2">{'Diki 서비스 이용 안내'}</h2>
            <p className="text-sm text-sub mb-1">{'- GitHub 또는 Google 계정으로 간편하게 가입하실 수 있습니다.'}</p>
            <p className="text-sm text-sub mb-1">{'- 가입 후 학습하기와 글 작성, 기여 활동이 가능합니다.'}</p>
            <p className="text-sm text-sub mb-1">{'- 서비스 이용을 위해 개인정보 처리방침에 대한 동의가 필요합니다.'}</p>
            <p className="text-sm text-sub mb-1">{'- 회원 탈퇴는 로그인 후 [내 프로필] → [프로필 편집] 맨 아래의 [회원 탈퇴]에서 할 수 있습니다.'}</p>
            <p className="text-sm text-sub">{'- Google로 가입했다면 탈퇴 후 Google 계정의 [보안] → [서드 파티 앱 및 서비스]에서 Diki 연결도 해제해 주세요.'}</p>
          </div>

          <div className="relative">
            <PrivacyPolicy
              onCheckChange={handlePrivacyCheckChange}
              isChecked={privacyChecked}
            />
            {showPrivacyWarning && !privacyChecked && (
              <p className="text-xs text-primary mt-1">{'개인정보 처리방침에 동의해 주세요.'}</p>
            )}
          </div>

          <ProviderButtons signup next={next} blocked={!privacyChecked} onBlocked={() => setShowPrivacyWarning(true)} />
        </div>

        <div className="w-full flex items-center justify-center gap-2 text-sm text-gray1 mt-6">
          <p>{'이미 계정이 있으신가요?'}</p>
          <Link href={next ? `/login?next=${ encodeURIComponent(next) }` : '/login'} className="text-primary hover:underline font-medium">
            {'로그인'}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="flex justify-center items-center min-h-[70vh]">{'로딩 중...'}</div>}>
      <SignupContent />
    </Suspense>
  );
}