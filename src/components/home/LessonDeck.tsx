'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import ContentBackdrop, { HALO } from './ContentBackdrop';

export interface DeckCard {
  tag: string;
  title: string;
  question: string;
  options: string[];
}

// 칸마다 옆·위로 비켜 쌓이고 조금씩 돌아가며 작아진다
const WIDE = { width: 384, x: 30, y: -6, r: 4.2, liftX: -340, liftY: -64, liftR: -12, restX: 8, restY: -14, swayX: 3.5, swayY: 7 };
const NARROW = { width: 272, x: 10, y: -4, r: 3, liftX: -170, liftY: -40, liftR: -9, restX: 6, restY: -8, swayX: 2, swayY: 4 };
const TILT_ZONE = 60;
type Layout = typeof WIDE;

const AUTO_MS = 4200;
const SHUFFLE_MS = 950;
const LIFT_END = 0.42;
const SHIFT_START = 0.18;
const SCALE_STEP = 0.03;
const FADE_STEP = 0.28;

const easeOut = (t: number) => 1 - ((1 - t) ** 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - ((((-2 * t) + 2) ** 3) / 2));
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

interface CardPose {
  s: number;
  lx: number;
  ly: number;
  lr: number;
  z: number;
  fade?: number;
}

// 왼쪽으로 빠질수록 카드 왼쪽 부분이 투명해진다
const fadeMask = (fade: number) => (fade > 0.01
  ? `linear-gradient(to right, rgba(0,0,0,${ (1 - (0.92 * fade)).toFixed(3) }) 0%, rgba(0,0,0,1) ${ Math.round(20 + (50 * fade)) }%)`
  : 'none');

function cardStyle(pose: CardPose, layout: Layout, count: number) {
  const hidden = pose.s > count - 1.5 ? clamp01((pose.s - (count - 1.5)) / 0.5) : 0;
  return {
    transform: `translate(${ (pose.s * layout.x) + pose.lx }px, ${ (pose.s * layout.y) + pose.ly }px) rotate(${ (pose.s * layout.r) + pose.lr }deg) scale(${ 1 - (pose.s * SCALE_STEP) })`,
    zIndex: pose.z,
    opacity: 1 - hidden,
    contentOpacity: 1 - (Math.min(pose.s, 3) * FADE_STEP),
    mask: fadeMask(pose.fade ?? 0),
  };
}

// 맨 앞 카드를 왼쪽 위로 뽑았다가 맨 뒤에 꽂고, 나머지는 한 칸씩 앞으로 온다. 4.2초마다 자동으로, 누르면 바로 넘어간다
export default function LessonDeck({ cards, note }: { cards: DeckCard[]; note: string }) {
  const count = cards.length;
  const rootRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const contentRefs = useRef<(HTMLDivElement | null)[]>([]);
  const slots = useRef<number[]>(cards.map((_, i) => i));
  const animating = useRef(false);
  const hovering = useRef(false);
  const layoutRef = useRef<Layout>(NARROW);
  const [layout, setLayout] = useState<Layout>(NARROW);

  const paint = useCallback((poses: CardPose[]) => {
    poses.forEach((pose, i) => {
      const el = cardRefs.current[i];
      const content = contentRefs.current[i];
      if (!el || !content) return;
      const style = cardStyle(pose, layoutRef.current, count);
      el.style.transform = style.transform;
      el.style.zIndex = String(style.zIndex);
      el.style.opacity = String(style.opacity);
      content.style.opacity = String(style.contentOpacity);
      el.style.maskImage = style.mask;
      el.style.setProperty('-webkit-mask-image', style.mask);
    });
  }, [count]);

  const restPoses = useCallback(() => slots.current.map((s) => ({ s, lx: 0, ly: 0, lr: 0, z: count - s })), [count]);

  useEffect(() => {
    const query = window.matchMedia('(min-width: 640px)');
    const sync = () => {
      layoutRef.current = query.matches ? WIDE : NARROW;
      setLayout(layoutRef.current);
      if (!animating.current) paint(restPoses());
    };
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, [paint, restPoses]);

  const shuffle = useCallback(() => {
    if (animating.current || count < 2) return;
    const from = [...slots.current];
    const frontIndex = from.indexOf(0);
    const to = from.map((s) => (s === 0 ? count - 1 : s - 1));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      slots.current = to;
      paint(restPoses());
      return;
    }
    animating.current = true;
    const started = performance.now();
    const { liftX, liftY, liftR } = layoutRef.current;
    const step = (now: number) => {
      const t = clamp01((now - started) / SHUFFLE_MS);
      const poses = from.map((s, i): CardPose => {
        if (i === frontIndex) {
          const lift = t < LIFT_END ? easeOut(t / LIFT_END) : 1 - easeInOut((t - LIFT_END) / (1 - LIFT_END));
          const travel = easeInOut(clamp01((t - LIFT_END) / (1 - LIFT_END)));
          return { s: travel * (count - 1), lx: lift * liftX, ly: lift * liftY, lr: lift * liftR, z: t < 0.62 ? count + 1 : 0, fade: lift };
        }
        const shift = easeInOut(clamp01((t - SHIFT_START) / (1 - SHIFT_START)));
        return { s: s - shift, lx: 0, ly: 0, lr: 0, z: count - s + 1 };
      });
      paint(poses);
      if (t < 1) {
        requestAnimationFrame(step);
        return;
      }
      slots.current = to;
      paint(restPoses());
      animating.current = false;
    };
    requestAnimationFrame(step);
  }, [count, paint, restPoses]);

  // 자동 전환: 카드 위에 마우스가 있거나 탭이 숨겨지면 넘기지 않는다
  useEffect(() => {
    if (count < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      if (!hovering.current && !document.hidden) shuffle();
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [count, shuffle]);

  // 마우스가 카드 영역(여유 포함)에 들어왔을 때만 기본 기울기 근처에서 천천히 기운다
  useEffect(() => {
    const tilt = tiltRef.current;
    const root = rootRef.current;
    if (!tilt || !root) return;
    const apply = (x: number, y: number) => {
      tilt.style.transform = `rotateX(${ x.toFixed(2) }deg) rotateY(${ y.toFixed(2) }deg)`;
    };
    const rest = () => ({ x: layoutRef.current.restX, y: layoutRef.current.restY });
    apply(rest().x, rest().y);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const current = rest();
    const target = rest();
    let frame = 0;
    const loop = () => {
      current.x += (target.x - current.x) * 0.06;
      current.y += (target.y - current.y) * 0.06;
      apply(current.x, current.y);
      frame = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const box = root.getBoundingClientRect();
      const base = rest();
      const inside = e.clientX >= box.left - TILT_ZONE && e.clientX <= box.right + TILT_ZONE
        && e.clientY >= box.top - TILT_ZONE && e.clientY <= box.bottom + TILT_ZONE;
      if (!inside) {
        Object.assign(target, base);
        return;
      }
      const nx = Math.max(-1, Math.min(1, (e.clientX - (box.left + (box.width / 2))) / ((box.width / 2) + TILT_ZONE)));
      const ny = Math.max(-1, Math.min(1, (e.clientY - (box.top + (box.height / 2))) / ((box.height / 2) + TILT_ZONE)));
      target.x = base.x - (ny * layoutRef.current.swayX);
      target.y = base.y + (nx * layoutRef.current.swayY);
    };
    const onLeave = () => Object.assign(target, rest());
    window.addEventListener('pointermove', onMove);
    document.documentElement.addEventListener('pointerleave', onLeave);
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, [layout]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    shuffle();
  };

  return (
    <div className="flex flex-col items-center pr-6 sm:pr-20">
      <div
        ref={rootRef}
        role="button"
        tabIndex={0}
        onClick={shuffle}
        onKeyDown={onKeyDown}
        onPointerEnter={() => { hovering.current = true; }}
        onPointerLeave={() => { hovering.current = false; }}
        onFocus={() => { hovering.current = true; }}
        onBlur={() => { hovering.current = false; }}
        aria-label="다음 예시 문제 보기"
        className="relative w-full cursor-pointer select-none rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-primary"
        style={{ perspective: '1400px', maxWidth: layout.width }}
      >
        <div ref={tiltRef} className="grid grid-cols-1" style={{ transformOrigin: '50% 60%' }}>
          {cards.map((card, i) => {
            const style = cardStyle({ s: i, lx: 0, ly: 0, lr: 0, z: count - i }, layout, count);
            return (
              <div
                key={card.title}
                ref={(el) => { cardRefs.current[i] = el; }}
                aria-hidden="true"
                className="col-start-1 row-start-1 flex min-w-0 flex-col rounded-3xl border border-light bg-background p-5 shadow-lg will-change-transform"
                style={{ transform: style.transform, zIndex: style.zIndex, opacity: style.opacity, transformOrigin: '50% 60%' }}
              >
                <div ref={(el) => { contentRefs.current[i] = el; }} className="min-w-0" style={{ opacity: style.contentOpacity }}>
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-primary">{card.tag}</span>
                  <p className="mt-3 line-clamp-2 text-lg font-bold leading-snug text-main">{card.title}</p>
                  <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-gray1">{card.question}</p>
                  <div className="mt-4 grid grid-cols-1 gap-1.5">
                    {card.options.slice(0, 2).map((option, n) => (
                      <span key={option} className="flex min-w-0 items-center gap-2.5 rounded-xl border border-light px-3 py-2 text-sm">
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-extreme-light text-xs font-bold text-gray1">{n + 1}</span>
                        <span className="truncate text-sub blur-sm">{option}</span>
                      </span>
                    ))}
                    <span className="rounded-xl border border-dashed border-light py-1.5 text-center text-xs tracking-widest text-gray2">{'…'}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="relative mt-8 flex flex-col items-center">
        <ContentBackdrop />
        <span className="rounded-full bg-extreme-light px-3 py-1 text-xs text-gray1">{note}</span>
        <span className="mt-2 hidden text-xs text-gray2 md:block" style={HALO}>{'카드를 누르면 다음 문제를 볼 수 있어요'}</span>
      </div>
    </div>
  );
}
