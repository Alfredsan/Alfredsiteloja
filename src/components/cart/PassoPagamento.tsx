'use client';

/* Passo 2 do carrinho (Pagamento): aviso de loja fechada com horário agendado,
   meios de pagamento disponíveis (com a loja fechada só PIX, crédito e débito),
   troco e cupom. Extraído do CartDrawer; a regra de quais meios valem vem de
   src/lib/checkout (meiosPagamentoDisponiveis / corrigirPagamento). */
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import type { Cupom } from '@/types/cardapio';
import { hhmm, type Abertura } from '@/lib/hours';
import type { EstadoCheckout } from '@/lib/checkoutClient';
import { PagamentoOnline } from './PagamentoOnline';
import { Icone } from './Icone';
import { CampoErro } from './CampoErro';
import { campoCls } from './estilos';

const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const CUPOM = { type: 'spring', stiffness: 400, damping: 20 } as const;
const ICONE_PG: Record<string, string> = { pix: 'pix', dinheiro: 'dinheiro', credito: 'cartao', debito: 'cartao', picpay: 'celular' };

export interface MeioPagamento {
  readonly id: string;
  readonly nome: string;
  readonly nota: string;
}

interface PassoPagamentoProps {
  modo: 'delivery' | 'retirada';
  abertura: Abertura | null | undefined;
  status: { aberta: boolean; texto: string } | null;
  horarios: string[];
  horarioEscolhido: string;
  onHorario: (h: string) => void;
  pagamentos: ReadonlyArray<MeioPagamento>;
  pagamento: string;
  onPagamento: (id: string) => void;
  troco: string;
  onTroco: (v: string) => void;
  cuponsAtivos: Cupom[];
  cupomInput: string;
  onCupomInput: (v: string) => void;
  cupomErro: string;
  cupom: Cupom | null;
  onAplicarCupom: () => void;
  onRemoverCupom: () => void;
  parado: boolean;
  /** Bloco Mercado Pago (Onda 2): só visível quando o servidor habilitou. */
  pagamentoOnline?: { disponivel: boolean; estado: EstadoCheckout; erro: string | null };
  onPagarOnline?: () => void;
  onFinalizarWhatsApp?: () => void;
}

export function PassoPagamento({
  modo, abertura, status, horarios, horarioEscolhido, onHorario, pagamentos, pagamento, onPagamento,
  troco, onTroco, cuponsAtivos, cupomInput, onCupomInput, cupomErro, cupom, onAplicarCupom, onRemoverCupom, parado,
  pagamentoOnline, onPagarOnline, onFinalizarWhatsApp,
}: PassoPagamentoProps) {
  const fechada = Boolean(status && !status.aberta);
  return (
    <div className="space-y-6 p-5 text-sm leading-normal">
      {abertura && status && (
        <section role="status" className="rounded-[var(--r-sm)] border-2 border-closed bg-closed/15 p-4">
          <p className="flex items-center gap-2 font-display text-base uppercase tracking-wider text-closed">
            <span className="h-2 w-2 shrink-0 rounded-pill bg-closed" />
            Loja fechada agora
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink">
            Estamos aceitando <strong>pedidos agendados</strong>. {status.texto} e seu pedido entra
            como agendado para o horário escolhido abaixo.
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Para pedidos agendados, aceitamos somente PIX, cartão de crédito e cartão de débito.
          </p>
          <label htmlFor="horario" className="mt-3 block font-display text-sm uppercase tracking-wider text-ink">
            Horário {modo === 'delivery' ? 'da entrega' : 'da retirada'} ({abertura.quando})
          </label>
          <select id="horario" value={horarioEscolhido} onChange={(e) => onHorario(e.target.value)}
                  className="mt-2 w-full rounded-[var(--r-sm)] border border-line bg-surface p-3 text-sm text-ink focus:border-accent focus:outline-none">
            {horarios.map((h) => <option key={h} value={h}>{hhmm(h)}</option>)}
          </select>
        </section>
      )}

      <fieldset>
        <legend className="font-display text-sm uppercase tracking-wider text-ink">Forma de pagamento</legend>
        <p className="mt-0.5 text-xs text-muted">
          {fechada
            ? 'Loja fechada: valem PIX, crédito e débito para o pedido agendado.'
            : 'O pagamento é feito na entrega ou pelo WhatsApp.'}
        </p>
        <LayoutGroup id="pgto">
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {pagamentos.map((p, i) => (
              <label key={p.id} className={`relative cursor-pointer rounded-[var(--r-md)] border p-3.5 transition-colors ${
                i === pagamentos.length - 1 && pagamentos.length % 2 ? 'col-span-2' : ''} ${
                pagamento === p.id ? 'border-accent' : 'border-[rgb(var(--c-field))] bg-surface hover:border-muted/60'}`}>
                {pagamento === p.id && (
                  <motion.span layoutId="pgto-fundo" aria-hidden="true" transition={parado ? { duration: 0 } : MOLA}
                               className="absolute inset-0 rounded-[var(--r-md)] bg-accent/10" />
                )}
                <input type="radio" name="pgto" id={`pg-${p.id}`} value={p.id}
                       checked={pagamento === p.id} onChange={() => onPagamento(p.id)} className="sr-only" />
                <span className="relative flex items-start gap-3">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] ${pagamento === p.id ? 'bg-accent text-bg' : 'bg-surface2 text-accent'}`}>
                    <Icone nome={ICONE_PG[p.id] || 'cartao'} size={18} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">{p.nome}</span>
                    <span className="block text-[11px] leading-snug text-muted">{p.nota}</span>
                  </span>
                </span>
              </label>
            ))}
          </div>
        </LayoutGroup>
      </fieldset>

      <AnimatePresence initial={false}>
        {pagamento === 'dinheiro' && (
          <motion.div key="troco" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }} transition={parado ? { duration: 0 } : { duration: 0.22 }} className="overflow-hidden">
            <label htmlFor="troco" className="font-display text-sm uppercase tracking-wider text-ink">Troco para</label>
            <input id="troco" value={troco} onChange={(e) => onTroco(e.target.value)} inputMode="decimal" placeholder="R$ 100,00"
                   className={campoCls(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      <div>
        <label htmlFor="cupom" className="font-display text-sm uppercase tracking-wider text-ink">Cupom</label>
        <AnimatePresence mode="wait" initial={false}>
          {cupom ? (
            <motion.div key="aplicado" initial={{ opacity: 0, scale: 0.9, rotate: -2 }} animate={{ opacity: 1, scale: 1, rotate: 0 }}
                        exit={{ opacity: 0, scale: 0.9 }} transition={parado ? { duration: 0 } : CUPOM}
                        className="ticket mt-2 flex items-center justify-between gap-3 bg-ok px-6 py-3.5 text-bg">
              <span>
                <span className="block font-display text-lg uppercase tracking-widest">{cupom.codigo}</span>
                <span className="block text-xs">{cupom.rotulo}</span>
              </span>
              <button type="button" onClick={onRemoverCupom}
                      className="rounded-pill border border-bg/40 px-3 py-1.5 font-cond text-[11px] uppercase tracking-widest hover:bg-bg/10">
                Remover
              </button>
            </motion.div>
          ) : (
            <motion.div key="campo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        transition={parado ? { duration: 0 } : undefined}
                        className="mt-2 flex gap-2">
              <input id="cupom" value={cupomInput}
                     onChange={(e) => onCupomInput(e.target.value)}
                     onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onAplicarCupom(); } }}
                     placeholder={cuponsAtivos[0]?.codigo || 'CUPOM'}
                     aria-invalid={Boolean(cupomErro)} aria-describedby="erro-cupom"
                     className={`${campoCls(cupomErro)} mt-0 min-w-0 flex-1 uppercase`} />
              <motion.button type="button" onClick={onAplicarCupom} whileTap={parado ? undefined : { scale: 0.95 }} transition={MOLA}
                      className="shrink-0 rounded-[12px] border border-accent px-4 font-cond text-sm uppercase tracking-widest text-accent hover:bg-accent/10">
                Aplicar
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
        <CampoErro id="erro-cupom" texto={cupomErro} parado={parado} />
      </div>

      {pagamentoOnline && onPagarOnline && onFinalizarWhatsApp && (
        <PagamentoOnline
          habilitado={pagamentoOnline.disponivel}
          estado={pagamentoOnline.estado}
          erro={pagamentoOnline.erro}
          onPagar={onPagarOnline}
          onFinalizarWhatsApp={onFinalizarWhatsApp}
          parado={parado}
        />
      )}
    </div>
  );
}
