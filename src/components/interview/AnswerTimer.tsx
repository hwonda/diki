'use client';

import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';

const format = (seconds: number) => `${ Math.floor(seconds / 60) }:${ String(seconds % 60).padStart(2, '0') }`;

// 시간이 지나도 답변을 막지 않는 안내용 타이머
export default function AnswerTimer({ limitSec = 120, autoStart = false }: { limitSec?: number; autoStart?: boolean }) {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(autoStart);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);

  const over = elapsed >= limitSec;

  return (
    <div className="flex items-center gap-2 text-sm" role="timer">
      <Timer className={`size-4 ${ over ? 'text-level-5' : 'text-gray1' }`} />
      <span className={`font-semibold tabular-nums ${ over ? 'text-level-5' : 'text-main' }`}>
        {over ? `+${ format(elapsed - limitSec) }` : format(limitSec - elapsed)}
      </span>
      {over && <span className="text-xs text-level-5">{'시간이 지났어요. 마무리해 보세요'}</span>}
      {!autoStart && (
        <>
          <button onClick={() => setRunning((value) => !value)} aria-label={running ? '타이머 멈춤' : '타이머 시작'} className="rounded-full p-1 text-gray1 hover:text-primary">
            {running ? <Pause className="size-4" /> : <Play className="size-4" />}
          </button>
          <button
            onClick={() => {
              setRunning(false);
              setElapsed(0);
            }}
            aria-label="타이머 초기화"
            className="rounded-full p-1 text-gray1 hover:text-primary"
          >
            <RotateCcw className="size-4" />
          </button>
        </>
      )}
    </div>
  );
}
