'use client';

import type { EvaluationItem } from '@/content/types';
import { AiItemNote, type AiEvaluationResult } from './ai/AiFeedback';

export type Assessment = 'met' | 'missing';
export type Assessments = Record<number, Assessment>;

// AI 판정을 자가 점검 선택에 미리 채운다. 부분 충족은 보완 필요로 보고, 사용자가 고칠 수 있다
export const assessmentsFromAi = (result: AiEvaluationResult): Assessments =>
  Object.fromEntries(result.evaluation.items.map((item, i) => [i, item.verdict === 'met' ? 'met' : 'missing']));

interface RubricChecklistProps {
  items: EvaluationItem[];
  assessment: Assessments;
  onChange: (index: number, value: Assessment)=> void;
  disabled?: boolean;
  aiResult?: AiEvaluationResult | null;
}

export default function RubricChecklist({ items, assessment, onChange, disabled = false, aiResult }: RubricChecklistProps) {
  return (
    <ol className="mt-4 space-y-3">
      {items.map((item, i) => (
        <li key={item.label} className="rounded-xl bg-extreme-light p-4">
          <p className="text-sm font-semibold text-main">{`${ i + 1 }. ${ item.label }`}</p>
          <p className="mt-1 text-sm text-gray1">{item.detail}</p>
          {aiResult?.evaluation.items[i] && <AiItemNote feedback={aiResult.evaluation.items[i]} />}
          <div className="mt-3 flex gap-2" role="radiogroup" aria-label={`${ item.label } 점검`}>
            {(['met', 'missing'] as Assessment[]).map((value) => (
              <button
                key={value}
                role="radio"
                aria-checked={assessment[i] === value}
                disabled={disabled}
                onClick={() => onChange(i, value)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors
                  ${ assessment[i] === value
                ? value === 'met' ? 'bg-level-2 text-background' : 'bg-level-4 text-background'
                : 'bg-background text-gray1 hover:text-main' }`}
              >
                {value === 'met' ? '충족' : '보완 필요'}
              </button>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}
