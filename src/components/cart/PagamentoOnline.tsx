'use client';

/* Bloco de pagamento online (Onda 2) — visual aprovado dos mockups
   mockup-pagamento-claro/noturno.html e mockup-estados-pagamento.html
   (estados a–e), com os detalhes de tokens, motion e acessibilidade do
   design-mockup-pagamento.md. Nasce DESLIGADO: sem `habilitado`, não
   renderiza nada (decisão aprovada: com a flag desligada o bloco do Mercado
   Pago fica escondido e só o WhatsApp aparece). Não conhece provedor, SDK,
   token nem preço: só o estado e o callback que chama `iniciarCheckout`
   (src/lib/checkoutClient). O WhatsApp continua disponível em todos os estados. */
import { motion } from 'framer-motion';
import type { EstadoCheckout } from '@/lib/checkoutClient';
import { Icone } from './Icone';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const ANEL = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

interface PagamentoOnlineProps {
  /** `false` (padrão, Onda 1/2) mantém o bloco fora da tela. */
  habilitado?: boolean;
  estado: EstadoCheckout;
  erro?: string | null;
  onPagar: () => void;
  onFinalizarWhatsApp: () => void;
  parado: boolean;
}

/* Tratamento tipográfico neutro \"MP\" (nunca o logotipo oficial de fonte externa). */
function ChipMp({ inverso = false }: { inverso?: boolean }) {
  return (
    <span aria-hidden="true" className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-pill border ${inverso ? 'border-bg/40 bg-bg/15' : 'border-ink/30 bg-surface2'} font-display text-[11px] tracking-wide ${inverso ? 'text-bg' : 'text-ink'}`}>
      MP
    </span>
  );
}

function Marcacao({ tipo, children }: { tipo: 'ok' | 'pendente' | 'erro' | 'neutro'; children: React.ReactNode }) {
  const fundo = tipo === 'ok' ? 'bg-ok text-bg border-ok'
    : tipo === 'pendente' ? 'bg-accent text-bg border-accent'
    : tipo === 'erro' ? 'bg-closed text-bg border-closed'
    : 'bg-surface text-ink border-line';
  return <span aria-hidden="true" className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-pill border ${fundo}`}>{children}</span>;
}

function IconeRelogio() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" />
    </svg>
  );
}

function IconeAviso() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function IconeCheck() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function IconeTentar() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M23 4a6 6 0 0 0-6 6M5 4a6 6 0 0 1 6 6M12 20v-6M12 14h.01" />
    </svg>
  );
}

function BotaoGrande({ onClick, ocupado, pulso, icone, titulo, sub, verde, neutro, ariaLabel }: {
  onClick: () => void; ocupado?: boolean; pulso?: boolean; icone: React.ReactNode;
  titulo: string; sub: string; verde?: boolean; neutro?: boolean; ariaLabel: string;
}) {
  const cor = neutro ? 'border border-line bg-surface text-ink'
    : verde ? 'bg-ok text-bg'
    : 'bg-accent text-bg';
  return (
    <motion.button type="button" onClick={onClick} disabled={ocupado} aria-busy={ocupado} aria-label={ariaLabel}
                   whileTap={ocupado ? undefined : { scale: 0.97 }}
                   className={`flex min-h-[76px] w-full items-center justify-center gap-3 rounded-[22px] px-4 font-display text-[11px] uppercase tracking-[.1em] transition disabled:cursor-not-allowed disabled:opacity-100 ${cor} ${pulso ? 'pulso-pagamento' : ''} ${ANEL}`}>
      {icone}
      <span className="block min-w-0 text-left">
        <b className="block text-[12.5px] leading-tight">{titulo}</b>
        <small className="block text-[9.5px] opacity-85">{sub}</small>
      </span>
    </motion.button>
  );
}

export function PagamentoOnline({ habilitado = false, estado, erro, onPagar, onFinalizarWhatsApp, parado }: PagamentoOnlineProps) {
  if (!habilitado) return null;
  const ocupado = estado === 'processando' || estado === 'redirecionando';

  const dividida = estado === 'idle' || estado === 'processando';
  /* Chip branco translúcido sobre o botão vermelho, redondo com \"MP\". */
  const chipMp = <ChipMp inverso />;

  return (
    <motion.div key="pagamento-online" initial={parado ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                transition={parado ? { duration: 0 } : { duration: 0.26, ease: EASE }}
                className="pt-2">
      {/* Divisor \"Finalize o seu pedido com\" (mockup a). */}
      <div className="relative my-3 flex items-center justify-center" aria-hidden="true">
        <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
        <span className="relative bg-bg px-3 font-display text-[9px] uppercase tracking-[.18em] text-muted">
          Finalize o seu pedido com
        </span>
      </div>

      <div className="space-y-2.5">
        {estado === 'erro' && (
          <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-closed/35 bg-closed/10 p-3.5">
            <Marcacao tipo="erro"><IconeAviso /></Marcacao>
            <div className="min-w-0 text-xs leading-relaxed">
              <b className="block font-display text-[15px] uppercase tracking-[.06em] text-ink">Não foi possível abrir o pagamento agora.</b>
              <p className="mt-1 text-muted">Tente novamente ou pague pelo WhatsApp.</p>
            </div>
          </div>
        )}
        {estado === 'redirecionando' && (
          <div role="status" className="flex items-start gap-2.5 rounded-2xl border border-line bg-surface2 p-3.5">
            <Marcacao tipo="neutro"><IconeRelogio /></Marcacao>
            <div className="min-w-0 text-xs leading-relaxed">
              <b className="block font-display text-[15px] uppercase tracking-[.06em] text-ink">Levando você para o Mercado Pago…</b>
              <p className="mt-1 text-muted">Você sairá do app para um ambiente seguro de pagamento. O pedido fica aguardando aqui.</p>
            </div>
          </div>
        )}
        {estado === 'indisponivel' && (
          <div role="status" className="flex items-start gap-2.5 rounded-2xl border border-line bg-surface2 p-3.5">
            <Marcacao tipo="neutro"><IconeCheck /></Marcacao>
            <div className="min-w-0 text-xs leading-relaxed">
              <b className="block font-display text-[15px] uppercase tracking-[.06em] text-ink">Pagamento online está fora do ar no momento.</b>
              <p className="mt-1 text-muted">O WhatsApp segue disponível para seu pedido.</p>
            </div>
          </div>
        )}

        {dividida ? (
          <div className="grid grid-cols-2 gap-2.5">
            <BotaoGrande
              onClick={onPagar} ocupado={ocupado} pulso={estado === 'processando'} icone={chipMp}
              ariaLabel={estado === 'processando' ? 'Abrindo pagamento seguro' : 'Pagar com Mercado Pago'}
              titulo={estado === 'processando' ? 'Abrindo pagamento seguro…' : 'Pagar com Mercado Pago'}
              sub={estado === 'processando' ? 'Não feche a página' : 'Cartão, pix ou boleto · ambiente seguro'}
            />
            <BotaoGrande
              onClick={onFinalizarWhatsApp} verde
              icone={<span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-pill border border-bg/30 bg-bg/15"><Icone nome="zap" size={15} /></span>}
              ariaLabel="Enviar via WhatsApp"
              titulo="Enviar via WhatsApp" sub="Confirmar pedido"
            />
          </div>
        ) : (
          <>
            {estado === 'erro' && (
              <BotaoGrande
                onClick={onPagar}
                icone={<span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-pill border border-bg/40 bg-bg/15"><IconeTentar /></span>}
                ariaLabel="Tentar novamente"
                titulo="Tentar novamente" sub="Cria o checkout de novo"
              />
            )}
            <BotaoGrande
              onClick={onFinalizarWhatsApp} verde
              icone={<span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-pill border border-bg/30 bg-bg/15"><Icone nome="zap" size={15} /></span>}
              ariaLabel="Pagar pelo WhatsApp"
              titulo={estado === 'erro' || estado === 'redirecionando' ? 'Ou pague pelo WhatsApp' : 'Enviar via WhatsApp'}
              sub={estado === 'erro' || estado === 'redirecionando' ? 'Sempre disponível' : 'Confirmar pedido'}
            />
          </>
        )}
      </div>
    </motion.div>
  );
}