'use client';

import { useEffect, useState } from 'react';

// 숫자를 0부터 세어 올리고, 동작 줄이기 설정이면 바로 보여 준다
export function useCountUp(target: number, active = true, duration = 900) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!active) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      setValue(Math.round(target * (1 - ((1 - t) ** 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, active, duration]);
  return value;
}

export const delay = (ms: number) => ({ animationDelay: `${ ms }ms` });
