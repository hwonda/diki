import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function BackLink({ href, label, className = '' }: { href: string; label: string; className?: string }) {
  return (
    <Link href={href} className={`flex w-fit items-center gap-1 text-sm text-gray1 transition-colors hover:text-primary ${ className }`}>
      <ArrowLeft className="size-4" />
      {label}
    </Link>
  );
}
