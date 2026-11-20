'use client';

/* "A seção chegou perto da tela" (P2d): vira true uma vez, quando o elemento chega a `margem` px da área visível, e
   fica true. Sem IntersectionObserver (navegador antigo), já começa true: melhor montar do que nunca montar.
   Serve para o Barril 3D só nascer (e só pedir as fotos) perto da tela, e não no carregamento da página. */
import { useEffect, useState, type RefObject } from 'react';

export function useQuandoPerto(ref: RefObject<Element | null>, margem = 600): boolean {
  const [perto, setPerto] = useState(false);
  useEffect(() => {
    if (perto) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== 'function') { setPerto(true); return; }
    const obs = new IntersectionObserver((entradas) => { if (entradas.some((e) => e.isIntersecting)) { setPerto(true); obs.disconnect(); } },
      { rootMargin: `${margem}px 0px` });
    obs.observe(el);
    return () => obs.disconnect();
  }, [perto, ref, margem]);
  return perto;
}
