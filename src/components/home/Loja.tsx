'use client';

/* Seção "A loja" — porte literal da Loja da v5 nova (linhas 5519-5663): quatro cartões (contato, horários, bairros, chamadas) e o
   rodapé. Troca só o que já existe no projeto: Icone, TituloSecao, movimento.ts, brl, NOMES_DIA e useStatusLoja.
   Divergências aceitas da v5 (P1c, decisões do Alfredo em 19/11):
   - a pílula de status só existe no navegador (null no servidor); o cartão reserva a altura dela, sem texto, para não deslocar o layout (CLS);
   - movimento reduzido: sem o ponto animate-ping da pílula "aberta" e sem o deslize das setas dos botões; <MotionConfig reducedMotion="user">
     (como a v5 faz na raiz) desliga entrada, hover e toque;
   - rodapé: ano fixo 2026, literal da v5 (card "ano dinâmico antes de 01/01/2027", sem quebrar a hidratação).
   A nota de protótipo do original continua de fora. */
import { MotionConfig, motion, useReducedMotion } from 'framer-motion';
import type { Bairro, Loja as LojaCfg } from '@/types/cardapio';
import { brl } from '@/lib/format';
import { NOMES_DIA } from '@/lib/hours';
import { Icone } from '@/components/cart/Icone';
import { TituloSecao } from '@/components/ui/TituloSecao';
import { MOLA, grade, subir } from '@/components/ui/movimento';
import { useStatusLoja } from '@/components/useStatusLoja';
import { MapaEntrega } from '@/components/MapaEntrega';
import { bairrosComTaxasDosPolos } from '@/lib/entrega';

export function Loja({ cfg, bairros }: { cfg: LojaCfg; bairros: Bairro[] }) {
  const { status, hoje } = useStatusLoja(cfg);
  const reduzido = useReducedMotion() === true;
  const ativos = bairrosComTaxasDosPolos(bairros).filter((b) => b.ativo !== false);
  const grupos = Array.from(new Map(ativos.map((b) => [b.cidade || 'Outros', true])).keys());
  const zap = String(cfg.whatsapp || '').replace(/\D/g, '');
  const cartao = 'rounded-[var(--r-lg)] border border-line bg-surface p-6';
  const pilula = 'inline-flex items-center gap-2 rounded-pill border px-3 py-1.5 font-cond text-xs uppercase tracking-widest';

  return (
    <MotionConfig reducedMotion="user">
    <section id="loja" className="relative border-t border-line bg-surface2">
      <div className="mx-auto max-w-6xl px-4 py-14 md:py-20">
        <TituloSecao eyebrow="A loja" titulo={cfg.nome} />

        <motion.div variants={grade} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.15 }}
                    className="mt-8 grid gap-3 sm:gap-4 md:grid-cols-6">
          {/* Endereço e contato */}
          <motion.div variants={subir} className={`${cartao} md:col-span-3`}>
            {status ? (
              <p className={`${pilula} ${status.aberta ? 'border-ok/40 text-ok' : 'border-closed/40 text-closed'}`}>
                <span className="relative flex h-1.5 w-1.5">
                  {status.aberta && !reduzido && <span className="absolute inset-0 animate-ping rounded-pill bg-ok opacity-70" />}
                  <span className={`relative h-1.5 w-1.5 rounded-pill ${status.aberta ? 'bg-ok' : 'bg-closed'}`} />
                </span>
                {status.texto}
              </p>
            ) : (
              /* sem status no servidor: reserva a altura da pílula (mesmas classes, sem texto e sem borda visível) */
              <p aria-hidden="true" className={`${pilula} border-transparent`}>&nbsp;</p>
            )}
            <p className="mt-4 text-sm leading-relaxed text-muted">
              Pedido mínimo de {brl(cfg.pedidoMinimo)}, com taxa de serviço de {brl(cfg.taxaServico)} por pedido.
            </p>

            <dl className="mt-6 space-y-4">
              {cfg.endereco && (
                <div className="flex gap-3">
                  <Icone nome="pino" className="mt-0.5 shrink-0 text-accent" />
                  <div>
                    <dt className="font-cond text-[11px] uppercase tracking-[.18em] text-muted">Endereço</dt>
                    <dd className="mt-1 text-sm leading-relaxed text-ink">{cfg.endereco}</dd>
                  </div>
                </div>
              )}
              {cfg.telefone && (
                <div className="flex gap-3">
                  <Icone nome="zap" className="mt-0.5 shrink-0 text-accent" />
                  <div>
                    <dt className="font-cond text-[11px] uppercase tracking-[.18em] text-muted">Telefone e WhatsApp</dt>
                    <dd className="mt-1 text-sm text-ink">
                      <a href={`tel:${String(cfg.whatsapp ? '+' + cfg.whatsapp : cfg.telefone).replace(/[^\d+]/g, '')}`}
                         className="hover:text-accent">
                        {cfg.telefone}
                      </a>
                    </dd>
                  </div>
                </div>
              )}
              {(cfg.atendeSalao || cfg.atendeRetirada || cfg.atendeDelivery) && (
                <div className="flex gap-3">
                  <Icone nome="sacola" className="mt-0.5 shrink-0 text-accent" />
                  <div>
                    <dt className="font-cond text-[11px] uppercase tracking-[.18em] text-muted">Serviços</dt>
                    <dd className="mt-1 text-sm leading-relaxed text-ink">
                      {[cfg.atendeSalao && 'Salão', cfg.atendeRetirada && 'Retirada no local',
                        cfg.atendeDelivery && `Delivery${cfg.cidades ? ` para ${cfg.cidades}` : ''}`]
                        .filter(Boolean).join(' · ')}
                    </dd>
                  </div>
                </div>
              )}
            </dl>
            <MapaEntrega somenteLoja />
          </motion.div>

          {/* Horários */}
          <motion.div variants={subir} className={`${cartao} md:col-span-3`}>
            <h3 className="flex items-center gap-2 font-display text-sm uppercase tracking-wider text-ink">
              <Icone nome="relogio" size={18} className="text-accent" /> Horários
            </h3>
            <dl className="mt-4 space-y-1">
              {NOMES_DIA.map((nome, i) => {
                const faixas = cfg.semana[i] || cfg.semana[String(i)] || [];
                const eHoje = i === hoje;
                return (
                  <div key={nome} className={`flex justify-between gap-4 rounded-[var(--r-sm)] px-3 py-1.5 text-sm ${
                    eHoje ? 'bg-accent/10 text-ink' : 'text-muted'}`}>
                    <dt className={eHoje ? 'font-semibold' : ''}>
                      {nome.charAt(0).toUpperCase() + nome.slice(1)}{eHoje && <span className="text-accent"> · hoje</span>}
                    </dt>
                    <dd className="tabular-nums">{faixas.length ? faixas.map((f) => `${f[0]}–${f[1]}`).join(', ') : 'fechado'}</dd>
                  </div>
                );
              })}
            </dl>
          </motion.div>

          {/* Bairros */}
          <motion.div variants={subir} className={`${cartao} md:col-span-4`}>
            <h3 className="flex items-center gap-2 font-display text-sm uppercase tracking-wider text-ink">
              <Icone nome="moto" size={18} className="text-accent" /> Bairros e taxas
            </h3>
            <ul className="sem-barra mt-4 max-h-64 space-y-4 overflow-y-auto pr-1">
              {grupos.map((cidade) => (
                <li key={cidade}>
                  <p className="mb-2 font-cond text-[11px] uppercase tracking-widest text-muted">{cidade}</p>
                  <ul className="flex flex-wrap gap-2">
                    {ativos.filter((b) => (b.cidade || 'Outros') === cidade).map((b) => (
                      <li key={b.id} className="inline-flex items-center gap-2 rounded-pill border border-line bg-bg px-3 py-1.5 text-sm">
                        <span className="text-muted">{b.nome}</span>
                        <span className="font-semibold tabular-nums text-ink">{brl(b.taxa)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Chamadas */}
          <motion.div variants={subir} className="flex flex-col gap-3 md:col-span-2">
            {zap && (
              <motion.a href={`https://wa.me/${zap}`} target="_blank" rel="noopener noreferrer"
                        whileHover={{ y: -4 }} whileTap={{ scale: 0.97 }} transition={MOLA}
                        className="group flex flex-1 flex-col justify-between gap-6 rounded-[var(--r-lg)] bg-ok p-6 text-bg">
                <Icone nome="zap" size={28} />
                <span className="flex items-end justify-between gap-2 font-display text-xl uppercase leading-none">
                  Chamar no WhatsApp
                  <span className="transition-transform duration-300 group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0" aria-hidden="true">→</span>
                </span>
              </motion.a>
            )}
            {cfg.instagram && (
              <motion.a href={cfg.instagram} target="_blank" rel="noopener noreferrer"
                        whileHover={{ y: -4 }} whileTap={{ scale: 0.97 }} transition={MOLA}
                        className="anel group flex items-center justify-between gap-3 rounded-[var(--r-lg)] border border-line bg-surface p-5 font-cond text-sm uppercase tracking-widest text-ink">
                <span className="flex items-center gap-2.5">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
                  </svg>
                  Ver no Instagram
                </span>
                <span className="text-accent transition-transform duration-300 group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0" aria-hidden="true">→</span>
              </motion.a>
            )}
          </motion.div>
        </motion.div>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-6">
          <p className="text-xs leading-relaxed text-muted">
            © 2026 Pizzaria Chefe Paulista · Desenvolvido por Alfredo Mata dos Santos
          </p>
        </div>
      </div>
    </section>
    </MotionConfig>
  );
}
