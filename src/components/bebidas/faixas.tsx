/* Faixas de volume das bebidas: as classes de cada faixa e a legenda (v5 nova, TIERS_BEBIDA, linhas 1691–1701, e a
   lista "Faixas de tamanho", linhas 1780–1786 e 1809–1815).
   Na v5 cada faixa traz as cores como valor arbitrário do Tailwind (border-[#…], bg-[#…], text-[#…]); aqui as mesmas
   cores vêm das classes .faixa-* do globals.css (regra 2, ADR-021): .faixa-tom-<faixa> guarda as cores da faixa e
   .faixa-borda / .faixa-barra / .faixa-titulo / .faixa-preco / .faixa-btn aplicam. */
import { FAIXAS, type FaixaId } from '@/lib/bebidas';

/** Fundo da faixa (v5: `fundo`). 2 L e 2,5 L dividem o vinho. */
export const FUNDO_DA_FAIXA: Record<FaixaId, string> = {
  pequena: 'faixa-pequena',
  media: 'faixa-media',
  grande: 'faixa-vinho',
  max: 'faixa-vinho',
};

/** Classe que guarda as cores da faixa. */
export const tomDaFaixa = (id: FaixaId): string => `faixa-tom-${id}`;

/** Legenda das faixas (a barrinha de cada cor e o rótulo; a maior ganha a estrela). */
export function LegendaFaixas({ className }: { className: string }) {
  return (
    <ul aria-label="Faixas de tamanho" className={`${className} flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1`}>
      {(Object.keys(FAIXAS) as FaixaId[]).map((id) => (
        <li key={id} className="flex items-center gap-1.5 font-cond text-[11px] uppercase tracking-widest text-muted">
          <span aria-hidden="true" className={`h-2 w-5 rounded-pill ${tomDaFaixa(id)} faixa-barra`} />{FAIXAS[id].rot}{id === 'max' ? ' ★' : ''}
        </li>
      ))}
    </ul>
  );
}
