/* Sobretítulo — porte literal do Eyebrow da v5 nova (linha 1076): em tinta e em negrito (era dourado na v5 anterior). */
export function Eyebrow({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <p className={`font-cond text-xs font-semibold uppercase tracking-[.22em] text-ink ${className}`}>{children}</p>;
}
