'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Bairro } from '@/types/cardapio';
import { brl } from '@/lib/format';

/* Lista de bairros da v5 (porte literal): botão que abre uma lista própria, agrupada por cidade.
   A taxa mostrada é a do cadastro; quem calcula o total continua sendo calcularTotais. */
interface SeletorBairroProps {
  id: string;
  value: string;
  onChange: (id: string) => void;
  grupos: [string, Bairro[]][];
  onAberto?: (aberto: boolean) => void;
  parado?: boolean;
}

export function SeletorBairro({ id, value, onChange, grupos, onAberto, parado }: SeletorBairroProps) {
  const [aberto, setAberto] = useState(false);
  useEffect(() => { if (onAberto) onAberto(aberto); }, [aberto]);
  useEffect(() => () => { if (onAberto) onAberto(false); }, []);
  const [ativo, setAtivo] = useState(-1);
  const caixaRef = useRef<HTMLDivElement>(null);
  const listaRef = useRef<HTMLUListElement>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const planos = useMemo(() => grupos.flatMap(([, lista]) => lista), [grupos]);
  const escolhido = planos.find((b) => b.id === value);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (caixaRef.current && !caixaRef.current.contains(e.target as Node)) setAberto(false); };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const i = planos.findIndex((b) => b.id === value);
    setAtivo(i >= 0 ? i : 0);
    requestAnimationFrame(() => {
      if (listaRef.current) {
        listaRef.current.focus({ preventScroll: true });
        listaRef.current.scrollIntoView({ block: 'nearest', behavior: parado ? 'auto' : 'smooth' });
      }
    });
  }, [aberto]);

  useEffect(() => {
    if (!aberto || ativo < 0 || !listaRef.current) return;
    const el = listaRef.current.querySelector(`[data-i="${ativo}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [ativo, aberto]);

  const escolher = (b: Bairro) => { onChange(b.id); setAberto(false); if (botaoRef.current) botaoRef.current.focus(); };
  const teclas = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAtivo((i) => Math.min(planos.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setAtivo(0); }
    else if (e.key === 'End') { e.preventDefault(); setAtivo(planos.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (planos[ativo]) escolher(planos[ativo]); }
    else if (e.key === 'Escape' || e.key === 'Tab') { setAberto(false); if (e.key === 'Escape' && botaoRef.current) botaoRef.current.focus(); }
  };

  let n = -1;
  return (
    <div ref={caixaRef} className="relative mt-2">
      <button ref={botaoRef} id={id} type="button" aria-haspopup="listbox" aria-expanded={aberto}
              onClick={() => setAberto((a) => !a)}
              onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAberto(true); } }}
              className={`flex w-full items-center justify-between gap-2 rounded-[var(--r-sm)] border bg-pop p-3 text-left text-sm text-popink focus:outline-none ${
                aberto ? 'border-accent' : 'border-line'}`}>
        <span className={escolhido ? '' : 'text-popink/60'}>
          {escolhido ? `${escolhido.nome} — ${brl(escolhido.taxa)}` : 'Selecione o bairro'}
        </span>
        <span aria-hidden="true" className={`text-accent transition-transform ${aberto ? 'rotate-180' : ''}`}>▾</span>
      </button>
      {aberto && (
        <ul ref={listaRef} role="listbox" tabIndex={-1} aria-labelledby={id}
            aria-activedescendant={ativo >= 0 ? `${id}-op-${ativo}` : undefined}
            onKeyDown={teclas}
            className="sem-barra sheet-in mt-1 max-h-52 overflow-y-auto rounded-[var(--r-sm)] border border-line bg-pop py-1 text-popink shadow-card focus:outline-none">
          {grupos.map(([cidade, lista]) => (
            <li key={cidade} role="presentation">
              <p className="px-3 pb-1 pt-2 font-cond text-[11px] uppercase tracking-widest text-accent">{cidade}</p>
              <ul role="group" aria-label={cidade}>
                {lista.map((b) => {
                  n += 1;
                  const i = n;
                  const sel = b.id === value;
                  return (
                    <li key={b.id} id={`${id}-op-${i}`} data-i={i} role="option" aria-selected={sel}
                        onPointerMove={() => { if (ativo !== i) setAtivo(i); }}
                        onClick={() => escolher(b)}
                        className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-[13px] ${
                          i === ativo ? 'bg-popink/10' : ''} ${sel ? 'text-accent' : 'text-popink'}`}>
                      <span>{sel ? '✓ ' : ''}{b.nome}</span>
                      <span className="tabular-nums text-popink/80">{brl(b.taxa)}</span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
