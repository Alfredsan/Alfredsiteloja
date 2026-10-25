'use client';

/* Valor em reais que corre até o número novo, em vez de trocar de uma vez (ValorAnimado da v5).
   Com "reduzir movimento" ligado, troca direto. */
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { brl } from '@/lib/format';

export function ValorAnimado({ valor, className = '' }: { valor: number; className?: string }) {
  const parado = useReducedMotion();
  const [mostrado, setMostrado] = useState(valor);
  const atualRef = useRef(valor);
  useEffect(() => {
    const de = atualRef.current, para = valor;
    if (parado || de === para) { atualRef.current = para; setMostrado(para); return; }
    let raf = 0, inicio = 0;
    const passo = (t: number) => {
      if (!inicio) inicio = t;
      const p = Math.min(1, (t - inicio) / 450);
      const e = 1 - Math.pow(1 - p, 3);
      const v = de + (para - de) * e;
      atualRef.current = v;
      setMostrado(v);
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [valor, parado]);
  return <span className={`tabular-nums ${className}`}>{brl(mostrado)}</span>;
}
