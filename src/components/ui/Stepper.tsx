'use client';

interface StepperProps {
  qty: number;
  onChange: (value: number) => void;
  small?: boolean;
}

export function Stepper({ qty, onChange, small }: StepperProps) {
  return (
    <div className={`flex items-center gap-1 rounded-pill border border-line bg-surface2 ${small ? 'px-1.5 py-0.5' : 'px-2 py-1'}`}>
      <button type="button" onClick={() => onChange(Math.max(1, qty - 1))} aria-label="Diminuir quantidade"
              className="grid h-9 w-9 place-items-center rounded-pill text-lg leading-none text-accent hover:bg-accent/15">−</button>
      <span className="w-7 text-center text-sm tabular-nums text-ink">{qty}</span>
      <button type="button" onClick={() => onChange(qty + 1)} aria-label="Aumentar quantidade"
              className="grid h-9 w-9 place-items-center rounded-pill text-lg leading-none text-accent hover:bg-accent/15">+</button>
    </div>
  );
}
