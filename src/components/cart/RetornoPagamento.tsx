'use client';

/* Folha de resultado do Mercado Pago (Onda 2, mockups f1–f3 aprovados):
   mostrada dentro da gaveta do carrinho quando a home recebe os parâmetros de
   retorno. O retorno visual NÃO confirma pagamento — só o webhook no servidor
   confirma; por isso a ressalva fica sempre visível. "Ver pedido" copia o
   número; "Tentar novamente" volta ao passo de pagamento do carrinho. */
import { useState } from 'react';
import { motion } from 'framer-motion';
import type { RetornoPagamento as Retorno } from '@/lib/checkoutRetorno';
import { Icone } from './Icone';

const ANEL = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

interface RetornoPagamentoProps {
  parado: boolean;
  retorno: Retorno;
  zap: string;
  onFechar: () => void;
  onTentarNovamente?: () => void;
}

type Tom = 'ok' | 'pendente' | 'erro';

function Marca({ tipo }: { tipo: Tom }) {
  const fundo = tipo === 'ok' ? 'bg-ok text-bg border-ok'
    : tipo === 'pendente' ? 'bg-accent text-bg border-accent'
    : 'bg-closed text-bg border-closed';
  return (
    <span aria-hidden="true" className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-pill border ${fundo} ${tipo === 'ok' ? 'pulso-sucesso' : ''}`}>
      {tipo === 'ok' ? (
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
      ) : tipo === 'pendente' ? (
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
      )}
    </span>
  );
}

export function RetornoPagamento({ parado, retorno, zap, onFechar, onTentarNovamente }: RetornoPagamentoProps) {
  const [copiado, setCopiado] = useState(false);
  const numero = `#${retorno.pedidoId.slice(0, 8)}`;
  const copiarNumero = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(numero).then(() => {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    }).catch(() => undefined);
  };

  const texto = retorno.situacao === 'aprovado'
      ? { rotulo: 'Pagamento aprovado', tom: 'ok' as Tom, titulo: `Pagamento aprovado — pedido ${numero}`, corpo: 'A confirmação final vem da loja e pode demorar alguns minutos. Precisa de ajuda? Chame no WhatsApp.' }
    : retorno.situacao === 'pendente'
      ? { rotulo: 'Em análise', tom: 'pendente' as Tom, titulo: `Pagamento em análise — pedido ${numero}`, corpo: 'Aguardando a confirmação do servidor. Você será avisado aqui quando sair.' }
      : { rotulo: 'Não concluído', tom: 'erro' as Tom, titulo: `Pagamento não concluído — pedido ${numero}`, corpo: 'Tente novamente ou escolha outra forma de pagamento.' };

  const avisoFundo = texto.tom === 'ok' ? 'border-ok/35 bg-ok/10'
    : texto.tom === 'pendente' ? 'border-accent/35 bg-accent/10'
    : 'border-closed/35 bg-closed/10';

  const zapHref = zap ? `https://wa.me/${zap}` : '';

  const Botao = ({ verde, href, icone, titulo, onClick }: {
    verde?: boolean; href?: string; icone: 'mp' | 'zap' | 'tentar'; titulo: string; onClick?: () => void;
  }) => {
    const corpo = (
      <>
        <span aria-hidden="true" className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-pill ${verde ? 'border border-bg/30 bg-bg/15' : 'border border-bg/40 bg-bg/15'} font-display text-[11px] text-bg`}>
          {icone === 'mp' ? 'MP' : icone === 'zap' ? <Icone nome="zap" size={15} /> : (
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 4a6 6 0 0 0-6 6M5 4a6 6 0 0 1 6 6M12 20v-6M12 14h.01" /></svg>
          )}
        </span>
        <span className="block min-w-0 text-left"><b className="block text-[12.5px] leading-tight">{titulo}</b></span>
      </>
    );
    const classe = `flex min-h-[76px] w-full items-center justify-center gap-3 rounded-[22px] px-4 font-display text-[11px] uppercase tracking-[.1em] active:scale-[.99] ${ANEL} ${verde ? 'bg-ok text-bg' : 'bg-accent text-bg'}`;
    return href
      ? <a href={href} target="_blank" rel="noopener noreferrer" className={classe}>{corpo}</a>
      : <motion.button type="button" onClick={onClick} whileTap={parado ? undefined : { scale: 0.97 }} className={classe}>{corpo}</motion.button>;
  };

  return (
    <div className="px-5 py-8 text-left text-sm leading-normal">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display text-base uppercase tracking-wide text-ink">Seu pedido</h3>
        <span className={`rounded-pill border px-3 py-0.5 font-display text-[9px] uppercase tracking-[.14em] ${texto.tom === 'ok' ? 'border-ok text-ok' : texto.tom === 'pendente' ? 'border-accent text-accent' : 'border-closed text-closed'}`}>
          {texto.rotulo}
        </span>
      </div>
      <div aria-hidden="true" className="mt-3 grid grid-cols-3 gap-2">
        {['Itens', 'Entrega', 'Pagamento'].map((passo) => (
          <span key={passo} className="flex h-7 items-center justify-center gap-1 rounded-[10px] border border-ok bg-ok/10 font-display text-[9px] uppercase tracking-[.12em] text-ok">
            {passo} <span aria-hidden="true">✓</span>
          </span>
        ))}
      </div>

      <div role="status" className={`mt-4 flex items-start gap-2.5 rounded-2xl border p-3.5 ${avisoFundo}`}>
        <Marca tipo={texto.tom} />
        <div className="min-w-0 text-xs leading-relaxed">
          <b className="block font-display text-[15px] uppercase tracking-[.06em] text-ink">{texto.titulo}</b>
          <p className="mt-1 text-muted">{texto.corpo}</p>
        </div>
      </div>

      <div className="mx-auto mt-5 max-w-sm space-y-2.5">
        {texto.tom === 'ok' && (
          <Botao icone="mp" titulo={copiado ? 'Número copiado ✓' : 'Ver pedido'} onClick={copiarNumero} />
        )}
        {texto.tom === 'erro' && onTentarNovamente && (
          <Botao icone="tentar" titulo="Tentar novamente" onClick={onTentarNovamente} />
        )}
        {zapHref && (
          <Botao verde icone="zap" href={zapHref} titulo={texto.tom === 'ok' ? 'Falar no WhatsApp' : 'Ou pague pelo WhatsApp'} />
        )}
        <button type="button" onClick={onFechar}
                className={`w-full py-2.5 font-cond text-xs uppercase tracking-widest text-muted hover:text-ink ${ANEL}`}>
          Fechar
        </button>
        <p className="text-center text-[11px] leading-relaxed text-muted">
          A confirmação do pagamento é feita pela loja. Em caso de dúvida, fale pelo WhatsApp.
        </p>
      </div>
    </div>
  );
}
