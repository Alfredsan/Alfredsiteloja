'use client';

/* Campos do painel — porte literal de inputCls, Field, Txt, Num, Toggle e MiniBtn
   do HTML original. Acréscimo: `erro` no Field (o original não validava). */
import type { InputHTMLAttributes, ReactNode } from 'react';

export const inputCls =
  'w-full rounded-[var(--r-sm)] border border-line bg-bg px-3 py-2 text-sm text-ink placeholder:text-muted/50 focus:border-accent focus:outline-none';

export function Erro({ children }: { children?: string }) {
  if (!children) return null;
  return <span role="alert" className="mt-1 block text-xs text-closed">{children}</span>;
}

export function Field({ label, hint, erro, children, className = '' }:
  { label: string; hint?: string; erro?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="font-cond text-[11px] uppercase tracking-[.16em] text-muted">{label}</span>
      {hint && <span className="mt-0.5 block text-[11px] text-muted/70">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
      <Erro>{erro}</Erro>
    </label>
  );
}

type Resto = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>;

export function Txt({ value, onChange, ...rest }: { value?: string; onChange: (v: string) => void } & Resto) {
  return <input className={inputCls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

export function Num({ value, onChange, step = '0.01', ...rest }: { value?: number; onChange: (v: number) => void; step?: string } & Resto) {
  return (
    <input type="number" step={step} inputMode="decimal" className={`${inputCls} tabular-nums`}
           value={value ?? 0} onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} {...rest} />
  );
}

export function Toggle({ checked, onChange, label }: { checked?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)}
             className="h-[18px] w-[18px] accent-[rgb(var(--c-accent))]" />
      <span className="text-sm text-ink">{label}</span>
    </label>
  );
}

const tons = {
  ghost: 'border border-line text-muted hover:text-ink hover:border-muted/50',
  accent: 'border border-accent text-accent hover:bg-accent/10',
  danger: 'border border-closed/50 text-closed hover:bg-closed/10',
};

export function MiniBtn({ children, onClick, tone = 'ghost', title, type = 'button', disabled }:
  { children: ReactNode; onClick?: () => void; tone?: keyof typeof tons; title?: string; type?: 'button' | 'submit'; disabled?: boolean }) {
  return (
    <button type={type} onClick={onClick} title={title} aria-label={title} disabled={disabled}
            className={`rounded-pill px-3 py-1.5 font-cond text-[11px] uppercase tracking-widest transition disabled:opacity-50 ${tons[tone]}`}>
      {children}
    </button>
  );
}
