'use client';

/* Rodapé fixo do carrinho: total animado, resumo de valores e botão de avançar.
   Extraído do CartDrawer sem mudar o visual nem o comportamento. */
import { AnimatePresence, motion } from 'framer-motion';
import type { ReactNode } from 'react';
import type { Bairro, Cupom, Loja } from '@/types/cardapio';
import { brl } from '@/lib/format';
import type { Totais } from '@/lib/checkout';
import { quandoAgendado, type Abertura, type Agendamento } from '@/lib/hours';
import { ValorAnimado } from './ValorAnimado';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;

interface RodapeCarrinhoProps {
  parado: boolean;
  step: number;
  modo: 'delivery' | 'retirada';
  resumoAberto: boolean;
  onToggleResumo: () => void;
  totais: Totais;
  cupom: Cupom | null;
  regiao: Bairro | undefined;
  status: { aberta: boolean; texto: string } | null;
  abertura: Abertura | null | undefined;
  agendamento: Agendamento | null;
  podeAvancar: boolean;
  onAvancar: () => void;
  loja: Loja;
  /** Pagamento online ativo no passo de pagamento: a finalização muda para os
   *  dois botões grandes do passo e o rodapé esconde o CTA para não duplicar. */
  ocultarCta?: boolean;
}

export function RodapeCarrinho({
  parado, step, modo, resumoAberto, onToggleResumo, totais, cupom, regiao, status, abertura, agendamento,
  podeAvancar, onAvancar, loja, ocultarCta = false,
}: RodapeCarrinhoProps) {
  const { subtotal, descontoProdutos, freteFinal, servico, falta, total } = totais;
  return (
    <motion.footer key="rodape" initial={{ opacity: 0, y: 40 }}
                   animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}
                   transition={parado ? { duration: 0 } : { duration: 0.22, ease: EASE }}
                   className="shrink-0 border-t border-line bg-surface px-5 pt-4"
                   style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}>
      <button type="button" onClick={onToggleResumo} aria-expanded={resumoAberto}
              className="flex w-full items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-display text-base uppercase text-ink">
          Total
          <span aria-hidden="true" className={`text-xs text-muted transition-transform ${resumoAberto ? 'rotate-180' : ''}`}>▾</span>
        </span>
        <ValorAnimado valor={total} className="font-display text-xl text-accent" />
      </button>
      <AnimatePresence initial={false}>
        {resumoAberto && (
          <motion.div key="resumo" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }} transition={parado ? { duration: 0 } : { duration: 0.22, ease: EASE }}
                      className="overflow-hidden">
            <div className="space-y-1.5 pt-3">
              <LinhaTotal label="Subtotal" value={<ValorAnimado valor={subtotal} />} />
              {descontoProdutos > 0 && cupom && <LinhaTotal label={`Cupom ${cupom.codigo}`} value={<>− <ValorAnimado valor={descontoProdutos} /></>} tone="ok" />}
              {/* No passo Itens ainda não há endereço: a linha da entrega só aparece a partir do passo Entrega (v5, 4243). */}
              {step > 0 && (
                <LinhaTotal label={modo === 'delivery' ? `Entrega${regiao ? ` · ${regiao.nome}` : ''}` : 'Retirada'}
                       value={modo === 'retirada' ? '—' : (regiao ? (freteFinal ? <ValorAnimado valor={freteFinal} /> : 'Grátis') : 'a calcular')}
                       tone={modo === 'delivery' && regiao && !freteFinal ? 'ok' : undefined} />
              )}
              <LinhaTotal label="Taxa de serviço" value={brl(servico)} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Aviso de loja fechada depois dos itens (v5). Agendável: texto da mudança combinada do
          agendamento; o horário vem de proximaAbertura. No pagamento o aviso fica no bloco do horário. */}
      {status && !status.aberta && step > 0 && !(step === 2 && abertura) && (
        <p className="mt-3 rounded-[var(--r-sm)] border border-line bg-surface2 p-2.5 text-[11px] text-muted">
          {abertura
            ? `A loja está fechada agora. Seu pedido será agendado para ${quandoAgendado({ quando: abertura.quando, horario: abertura.inicio })}, quando a loja abre.`
            : `A loja está fechada. ${status.texto} — dá para montar o pedido agora e enviar na abertura.`}
        </p>
      )}

      {!ocultarCta && (
      <motion.button type="button" onClick={onAvancar}
              aria-disabled={!podeAvancar}
              whileTap={parado ? undefined : (podeAvancar ? { scale: 0.97 } : { x: [0, -6, 6, -4, 4, 0] })}
              transition={podeAvancar ? MOLA : { duration: 0.35 }}
              className={`relative mt-4 flex w-full items-center justify-center gap-2 overflow-hidden rounded-pill py-4 font-display text-sm uppercase tracking-[.1em] transition-colors ${
                podeAvancar ? 'brilho-botao bg-accent text-bg' : 'bg-surface2 text-muted'}`}>
        {step === 0 ? (falta > 0 ? `Faltam ${brl(falta)}` : 'Continuar')
          : step === 1 ? 'Ir para o pagamento'
          : (agendamento ? 'Fechar pedido agendado' : 'Fechar pedido')}
        {podeAvancar && (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </motion.button>
      )}
    </motion.footer>
  );
}

function LinhaTotal({ label, value, tone, strong }: { label: string; value: ReactNode; tone?: 'ok'; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? 'font-display text-base uppercase text-ink' : 'text-sm text-muted'}`}>
      <span>{label}</span>
      <span className={`tabular-nums ${tone === 'ok' ? 'text-ok' : ''}`}>{value}</span>
    </div>
  );
}
