'use client';

/* Pedido pronto (fim do fluxo por WhatsApp): check desenhado, resumo, link do
   WhatsApp e copiar mensagem. Extraído do CartDrawer; o clique em "Enviar no
   WhatsApp" chama onEnviarWhatsApp, que registra o pedido no histórico local e
   marca o cupom de uso único. */
import { AnimatePresence, motion } from 'framer-motion';
import { brl } from '@/lib/format';
import { rotuloAgendamento, quandoAgendado, type Agendamento } from '@/lib/hours';
import { linkWhatsApp } from '@/lib/checkout';
import { CheckDesenhado } from './CheckDesenhado';
import { Icone } from './Icone';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;

interface PedidoProntoProps {
  parado: boolean;
  agendamento: Agendamento | null;
  modo: 'delivery' | 'retirada';
  status: { aberta: boolean; texto: string } | null;
  itens: number;
  total: number;
  mensagem: string;
  verMensagem: boolean;
  onVerMensagem: (v: boolean) => void;
  zap: string;
  copiado: boolean;
  onCopiar: () => void;
  onEnviarWhatsApp: () => void;
  onVoltarEditar: () => void;
}

export function PedidoPronto({
  parado, agendamento, modo, status, itens, total, mensagem, verMensagem, onVerMensagem, zap, copiado,
  onCopiar, onEnviarWhatsApp, onVoltarEditar,
}: PedidoProntoProps) {
  return (
    <div className="px-5 py-8 text-center text-sm leading-normal">
      <CheckDesenhado parado={parado} />
      <motion.div initial={parado ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.6, duration: 0.5, ease: EASE }}>
        <h3 className="mt-5 font-display text-2xl uppercase tracking-wide text-ink">
          {agendamento ? `Pedido agendado para ${quandoAgendado(agendamento)}!` : 'Pedido pronto!'}
        </h3>
        <p className="mx-auto mt-2 max-w-xs text-sm text-muted">
          {zap ? 'Abra no WhatsApp com o texto já preenchido e toque em enviar.' : 'Copie o texto e mande para a loja.'}
        </p>
        {agendamento && (
          <p className="mt-3 inline-block rounded-pill border border-closed/50 bg-closed/15 px-4 py-1.5 font-cond text-xs uppercase tracking-widest text-closed">
            Agendado · {rotuloAgendamento(agendamento, modo)}
          </p>
        )}
        {status && !status.aberta && (
          <p className="mx-auto mt-3 max-w-xs rounded-[var(--r-sm)] border border-line bg-surface2 p-3 text-xs text-muted">
            A loja está fechada. {status.texto} — dá para enviar agora e ser atendido na abertura.
          </p>
        )}

        <div className="mx-auto mt-6 max-w-sm rounded-[var(--r-md)] border border-line bg-surface p-4 text-left">
          <div className="flex items-baseline justify-between">
            <span className="font-cond text-[11px] uppercase tracking-widest text-muted">{itens} {itens === 1 ? 'item' : 'itens'} · {modo === 'delivery' ? 'Entrega' : 'Retirada'}</span>
            <span className="font-display text-xl text-accent tabular-nums">{brl(total)}</span>
          </div>
          <button type="button" onClick={() => onVerMensagem(!verMensagem)} aria-expanded={verMensagem}
                  className="mt-3 flex w-full items-center justify-between font-cond text-xs uppercase tracking-widest text-muted hover:text-ink">
            Ver a mensagem
            <span aria-hidden="true" className={`transition-transform ${verMensagem ? 'rotate-180' : ''}`}>▾</span>
          </button>
          <AnimatePresence initial={false}>
            {verMensagem && (
              <motion.pre initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                          transition={parado ? { duration: 0 } : undefined}
                          className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap rounded-[var(--r-sm)] bg-bg p-3 text-[11px] leading-relaxed text-ink">
                {mensagem}
              </motion.pre>
            )}
          </AnimatePresence>
        </div>

        <div className="mx-auto mt-5 max-w-sm space-y-2.5">
          {zap && (
            <motion.a href={linkWhatsApp(zap, mensagem)}
                      target="_blank" rel="noopener noreferrer" onClick={onEnviarWhatsApp}
                      whileHover={parado ? undefined : { scale: 1.02 }} whileTap={parado ? undefined : { scale: 0.97 }} transition={MOLA}
                      className="brilho-botao relative flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-pill bg-ok py-4 font-display text-sm uppercase tracking-[.1em] text-bg">
              <Icone nome="zap" size={20} /> Enviar no WhatsApp
            </motion.a>
          )}
          <button type="button" onClick={onCopiar}
                  className="w-full rounded-pill border border-accent py-3 font-cond text-sm uppercase tracking-widest text-accent hover:bg-accent/10">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={copiado ? 's' : 'n'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                           transition={parado ? { duration: 0 } : { duration: 0.15 }} className="inline-block">
                {copiado ? 'Copiado ✓' : 'Copiar mensagem'}
              </motion.span>
            </AnimatePresence>
          </button>
          <button type="button" onClick={onVoltarEditar}
                  className="w-full py-2 font-cond text-xs uppercase tracking-widest text-muted hover:text-ink">
            ← Voltar e editar
          </button>
        </div>
      </motion.div>
    </div>
  );
}
