'use client';

import { Sparkles } from 'lucide-react';
import { AiKeyControls } from './AiFeedback';
import { useAiKeys } from './useAiKeys';

export default function AiFeedbackIntro() {
  const keys = useAiKeys();
  if (keys.status !== 'ready') return null;

  return (
    <section className="mt-6 flex flex-col gap-2 rounded-2xl bg-gray5 p-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-2 text-sm font-semibold text-main">
        <Sparkles className="size-4 text-primary" />
        {'AI 피드백'}
      </p>
      <AiKeyControls keys={keys} />
    </section>
  );
}
