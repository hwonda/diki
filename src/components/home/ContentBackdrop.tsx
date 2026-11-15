// 작은 글씨 둘레에 배경색 후광을 둘러 글자 무늬가 겹쳐도 읽히게 한다
export const HALO = { textShadow: '0 0 2px var(--background), 0 0 8px var(--background), 0 0 18px var(--background)' };

// 글 묶음 바로 뒤에만 까는 작고 흐린 배경
export default function ContentBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -inset-y-6 inset-x-0 -z-10 bg-background md:-inset-x-8"
      style={{ borderRadius: 48, filter: 'blur(26px)', opacity: 0.86 }}
    />
  );
}
