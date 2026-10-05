/* Sobretítulo dourado — porte literal do Eyebrow do HTML original. */
export function Eyebrow({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <p className={`font-cond text-xs uppercase tracking-[.22em] text-accent ${className}`}>{children}</p>;
}
