'use client';

/* Topo da página — porte literal do Hero do HTML original. */
import { useState } from 'react';
import type { Bairro, Loja } from '@/types/cardapio';
import { brl } from '@/lib/format';
import { Pizza } from '@/components/ui/Arte';
import { useStatusLoja } from '@/components/useStatusLoja';
import { MontagemPizza } from './MontagemPizza';

export function Hero({ cfg, bairros }: { cfg: Loja; bairros: Bairro[] }) {
  const { status } = useStatusLoja(cfg);
  /* Se a folha de quadros não carregar, o topo volta para a ilustração desenhada. */
  const [semFolha, setSemFolha] = useState(false);
  /* "Pizzaria Chefe Paulista" -> PIZZARIA em cima, CHEFE PAULISTA em dourado */
  const palavras = String(cfg.nome || '').trim().split(/\s+/);
  const nomeTopo = palavras.length > 1 ? palavras[0] : (cfg.nome || '');
  const nomeBase = palavras.length > 1 ? palavras.slice(1).join(' ') : '';
  const ativos = bairros.filter((b) => b.ativo !== false);

  const verCardapio = () => {
    const el = document.getElementById('cardapio');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section id="inicio" className="ember-field relative overflow-hidden">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 pb-10 pt-6 md:grid-cols-[1.05fr_.95fr] md:pb-16 md:pt-10">
        <div className="rise">
          <p className="font-cond text-sm uppercase tracking-[.28em] text-muted">
            Quente. Fresca. <span className="text-hot2">Na lenha.</span>
          </p>

          <h1 className="mt-4 font-display text-[clamp(2.1rem,8vw,4.25rem)] uppercase leading-[.94] tracking-tight text-ink"
              style={{ textWrap: 'balance' }}>
            <span className="block">{nomeTopo}</span>
            {nomeBase && <span className="block text-accent">{nomeBase}</span>}
          </h1>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button type="button" onClick={verCardapio}
                    className="rounded-pill bg-accent px-7 py-3.5 font-display text-sm uppercase tracking-[.12em] text-bg transition hover:brightness-110">
              Fazer meu pedido
            </button>
            {/* Status só existe no navegador; antes disso o espaço fica reservado, sem texto. */}
            <div className={`flex items-center gap-2.5 rounded-pill border px-4 py-3 ${
              !status ? 'border-line' : status.aberta ? 'border-ok/40' : 'border-closed/40'}`}>
              <span className={`h-2 w-2 shrink-0 rounded-pill ${!status ? 'bg-line' : status.aberta ? 'bg-ok' : 'bg-closed'}`} />
              <span className="min-w-[8rem] font-cond text-sm uppercase tracking-wider text-ink">{status ? status.texto : ' '}</span>
            </div>
          </div>

          <dl className="mt-9 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-line pt-7 sm:grid-cols-4">
            {[
              ['Entrega', `${cfg.entregaMin}–${cfg.entregaMax} min`],
              ['Retirada', `até ${cfg.retiradaMax} min`],
              ['Pedido mínimo', brl(cfg.pedidoMinimo)],
              ['Bairros', `${ativos.length} atendidos`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="font-cond text-[11px] uppercase tracking-[.18em] text-muted">{k}</dt>
                <dd className="mt-1 font-display text-base uppercase text-ink tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative mx-auto flex max-w-sm items-center justify-center md:max-w-none">
          {semFolha ? (
            <div className="relative">
              <div className="absolute inset-0 -z-10 rounded-pill bg-hot2/25 blur-3xl" aria-hidden="true" />
              <Pizza variant="pizza-supreme" size={340} />
            </div>
          ) : (
            <MontagemPizza aoFalhar={() => setSemFolha(true)} />
          )}
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4">
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--r-md)] border border-line bg-line sm:grid-cols-4">
          {[
            ['Forno a lenha', 'Deck a 450 °C'],
            ['Salão e retirada', cfg.endereco ? String(cfg.endereco).split('—')[0].trim() : 'No balcão'],
            ['Delivery', cfg.cidades || `${cfg.entregaMin} a ${cfg.entregaMax} minutos`],
            ['Pague como quiser', 'PIX, cartão ou dinheiro'],
          ].map(([t, s]) => (
            <li key={t} className="bg-surface px-4 py-4">
              <p className="font-display text-sm uppercase tracking-wide text-ink">{t}</p>
              <p className="mt-0.5 text-xs text-muted">{s}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
