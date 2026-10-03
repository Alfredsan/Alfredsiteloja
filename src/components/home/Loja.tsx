'use client';

/* Seção "A loja" — porte literal da Loja do HTML original: dados da loja,
   horários com o dia de hoje destacado, bairros e taxas.
   Fica de fora a nota de rodapé do original ("Protótipo… dados de exemplo…
   não é um canal de pedidos oficial"), que deixa de valer no site de verdade. */
import type { Bairro, Loja as LojaCfg } from '@/types/cardapio';
import { brl } from '@/lib/format';
import { NOMES_DIA } from '@/lib/hours';
import { Eyebrow } from '@/components/ui/Eyebrow';
import { useStatusLoja } from '@/components/useStatusLoja';

export function Loja({ cfg, bairros }: { cfg: LojaCfg; bairros: Bairro[] }) {
  const { status, hoje } = useStatusLoja(cfg);
  const ativos = bairros.filter((b) => b.ativo !== false);
  return (
    <section id="loja" className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-3 md:py-16">
        <div>
          <Eyebrow>A loja</Eyebrow>
          <h2 className="mt-2 font-display text-2xl uppercase tracking-wide text-ink">{cfg.nome}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Pedido mínimo de {brl(cfg.pedidoMinimo)}, com taxa de serviço de {brl(cfg.taxaServico)} por pedido.
          </p>
          {status && (
            <p className={`mt-4 inline-flex items-center gap-2 rounded-pill border px-3 py-1.5 font-cond text-xs uppercase tracking-widest ${
              status.aberta ? 'border-ok/40 text-ok' : 'border-closed/40 text-closed'}`}>
              <span className={`h-1.5 w-1.5 rounded-pill ${status.aberta ? 'bg-ok' : 'bg-closed'}`} />
              {status.texto}
            </p>
          )}

          <dl className="mt-6 space-y-4">
            {cfg.endereco && (
              <div>
                <dt className="font-cond text-[11px] uppercase tracking-[.18em] text-muted">Endereço</dt>
                <dd className="mt-1 text-sm leading-relaxed text-ink">{cfg.endereco}</dd>
              </div>
            )}
            {cfg.telefone && (
              <div>
                <dt className="font-cond text-[11px] uppercase tracking-[.18em] text-muted">Telefone e WhatsApp</dt>
                <dd className="mt-1 text-sm text-ink">
                  <a href={`tel:${String(cfg.whatsapp ? '+' + cfg.whatsapp : cfg.telefone).replace(/[^\d+]/g, '')}`}
                     className="hover:text-accent">
                    {cfg.telefone}
                  </a>
                </dd>
              </div>
            )}
            {(cfg.atendeSalao || cfg.atendeRetirada || cfg.atendeDelivery) && (
              <div>
                <dt className="font-cond text-[11px] uppercase tracking-[.18em] text-muted">Serviços</dt>
                <dd className="mt-1 text-sm leading-relaxed text-ink">
                  {[cfg.atendeSalao && 'Salão', cfg.atendeRetirada && 'Retirada no local',
                    cfg.atendeDelivery && `Delivery${cfg.cidades ? ` para ${cfg.cidades}` : ''}`]
                    .filter(Boolean).join(' · ')}
                </dd>
              </div>
            )}
          </dl>

          {cfg.instagram && (
            <a href={cfg.instagram} target="_blank" rel="noopener noreferrer"
               className="mt-6 inline-flex items-center gap-2 rounded-pill border border-line px-4 py-2.5 font-cond text-xs uppercase tracking-widest text-ink transition hover:border-accent hover:text-accent">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
              </svg>
              Ver no Instagram
            </a>
          )}
        </div>

        <div>
          <h3 className="font-display text-sm uppercase tracking-wider text-ink">Horários</h3>
          <dl className="mt-3 space-y-1.5">
            {NOMES_DIA.map((nome, i) => {
              const faixas = cfg.semana[i] || cfg.semana[String(i)] || [];
              return (
                <div key={nome} className={`flex justify-between gap-4 text-sm ${i === hoje ? 'text-ink' : 'text-muted'}`}>
                  <dt className={i === hoje ? 'font-semibold' : ''}>
                    {nome.charAt(0).toUpperCase() + nome.slice(1)}{i === hoje && ' · hoje'}
                  </dt>
                  <dd className="tabular-nums">{faixas.length ? faixas.map((f) => `${f[0]}–${f[1]}`).join(', ') : 'fechado'}</dd>
                </div>
              );
            })}
          </dl>
        </div>

        <div>
          <h3 className="font-display text-sm uppercase tracking-wider text-ink">Bairros e taxas</h3>
          <dl className="mt-3 space-y-1.5">
            {ativos.map((b) => (
              <div key={b.id} className="flex justify-between gap-4 text-sm text-muted">
                <dt>{b.nome}</dt>
                <dd className="tabular-nums text-ink">{brl(b.taxa)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
