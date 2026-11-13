'use client';

import { useEffect, useRef } from 'react';

/* TODO(P4): placeholder aprovado pelo Alfredo na P1 (13/11/2026). Trocar pelo ProfileSheet e pelo
   FavoritosSheet da v5 quando o login entrar (ADR-018). Não existe na v5: fica fora das comparações.
   Acessível: role="dialog", foco vai para a folha ao abrir e volta ao botão que a abriu; Esc fecha. */
interface EmBreveSheetProps {
  titulo: string;
  onClose: () => void;
}

export function EmBreveSheet({ titulo, onClose }: EmBreveSheetProps) {
  const folhaRef = useRef<HTMLDivElement>(null);
  const fecharRef = useRef(onClose);
  fecharRef.current = onClose;

  /* Roda só ao abrir: guarda quem tinha o foco, foca a folha e devolve o foco ao fechar. */
  useEffect(() => {
    const origem = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    folhaRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') fecharRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      origem?.focus();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 grid place-items-end bg-bg/70 p-4 backdrop-blur sm:place-items-center" onClick={onClose}>
      <div ref={folhaRef} role="dialog" aria-modal="true" aria-labelledby="em-breve-titulo" tabIndex={-1}
           onClick={(e) => e.stopPropagation()}
           className="sheet-in w-full max-w-sm rounded-[22px] border border-line bg-surface p-6 text-center shadow-card">
        <p id="em-breve-titulo" className="font-display text-lg uppercase tracking-wide text-ink">{titulo}</p>
        <p className="mt-2 text-sm text-muted">Em breve</p>
        <button type="button" onClick={onClose}
                className="mt-5 rounded-pill border border-line px-5 py-2 font-cond text-xs uppercase tracking-widest text-ink hover:border-accent">
          Fechar
        </button>
      </div>
    </div>
  );
}
