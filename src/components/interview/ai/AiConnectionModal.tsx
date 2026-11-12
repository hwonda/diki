'use client';

import { useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/ui/Modal';

export function AiConnectionModal({ isOpen, onClose, onConnected }: {
  isOpen: boolean;
  onClose: ()=> void;
  onConnected: ()=> Promise<void>;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [source, setSource] = useState('');
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    setSource(`/ai/keys?embedded=1&theme=${ theme }&return=${ encodeURIComponent(window.location.pathname) }`);
    setError(false);
    setLoaded(false);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow || event.data?.type !== 'diki:claude-connected') return;
      onConnected().then(onClose).catch(() => setError(true));
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKey);
      previous?.focus();
    };
  }, [isOpen, onClose, onConnected]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Claude 연결" className="w-11/12 max-w-lg">
      <div className="relative">
        {!loaded && <p role="status" className="absolute inset-x-0 top-0 bg-gray5 p-4 text-sm text-gray1">{'연결 화면을 불러오는 중이에요.'}</p>}
        {error && <p role="alert" className="p-4 text-sm text-level-5">{'연결 상태를 확인하지 못했어요. 닫은 뒤 페이지를 새로고침해 주세요.'}</p>}
        {isOpen && source && <iframe ref={frame} src={source} title="Claude 계정 연결" allow="clipboard-write" onLoad={() => setLoaded(true)} className="w-full border-0" style={{ height: 'min(520px, calc(100dvh - 128px))' }} />}
      </div>
    </Modal>
  );
}
