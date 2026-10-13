import type { ReactNode } from 'react';

const TONES = {
  accent: 'bg-accent text-bg',
  hot: 'bg-hot text-onhot',
  ghost: 'border border-line bg-surface2 text-muted',
} as const;

export function Badge({ children, tone = 'accent' }: { children: ReactNode; tone?: keyof typeof TONES }) {
  return (
    <span className={`inline-flex items-center rounded-pill px-2.5 py-1 font-cond text-[11px] uppercase tracking-widest ${TONES[tone]}`}>
      {children}
    </span>
  );
}
