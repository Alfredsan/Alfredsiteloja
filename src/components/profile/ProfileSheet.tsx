'use client';

/* Meu perfil local por dispositivo (Onda 1, D2). Sem login e sem conta:
   nome, endereços, pedidos recentes ("Pedir de novo"), forma de pagamento
   preferida, carimbos/pontos e cupons usados ficam só no localStorage.
   A referência usava a conta Google; aqui o adaptador é src/lib/local/perfil.
   O botão de sugestões/reclamações abre o FeedbackModal (POST /api/feedback). */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { PAGAMENTOS } from '@/lib/checkout';
import { brl } from '@/lib/format';
import { travarRolagem } from '@/lib/rolagem';
import {
  adicionarEndereco, definirNome, definirPagamentoPreferido, removerEndereco, usePerfil, type PedidoLocal,
} from '@/lib/local/perfil';
import { useCuponsUsados } from '@/lib/local/cupons';
import { FeedbackModal } from '@/components/feedback/FeedbackModal';
import { CartaoFidelidade } from './CartaoFidelidade';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const ANEL = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const CARTAO = 'rounded-2xl border border-line bg-surface p-5 shadow-sm';
const TITULO = 'font-display text-lg uppercase tracking-wide text-ink';
const CAMPO = 'min-h-[44px] w-full rounded-[var(--r-sm)] border border-line bg-bg px-3 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none';

interface ProfileSheetProps {
  onClose: () => void;
  onRepetir: (pedido: PedidoLocal) => void;
  onCardapio: () => void;
  lojaNome?: string;
}

function IconeMensagem({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.5-4.6A8 8 0 1 1 21 12z" />
    </svg>
  );
}

function IconeCasa() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 11 12 3l9 8" /><path d="M5 10v10h14V10" />
    </svg>
  );
}

function IconeLixo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  );
}

function IconeRepetir() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" />
    </svg>
  );
}

export function ProfileSheet({ onClose, onRepetir, onCardapio, lojaNome = 'Pizzaria Chefe Paulista' }: ProfileSheetProps) {
  const { perfil, pronto } = usePerfil();
  const cuponsUsados = useCuponsUsados();
  const [fbOpen, setFbOpen] = useState(false);
  const [nome, setNome] = useState('');
  const [novo, setNovo] = useState<{ apelido: string; texto: string } | null>(null);
  const sincronizouNome = useRef(false);
  const painelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const destravar = travarRolagem();
    painelRef.current?.focus({ preventScroll: true });
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      if (document.querySelector('[data-feedback-modal]')) return;
      onCloseRef.current();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => {
      window.removeEventListener('keydown', aoTeclar);
      destravar();
      anterior?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (pronto && !sincronizouNome.current) {
      sincronizouNome.current = true;
      setNome(perfil.nome);
    }
  }, [pronto, perfil.nome]);

  const salvarNome = () => {
    const salvo = definirNome(nome);
    setNome(salvo.nome);
  };

  const salvarEndereco = (e: FormEvent) => {
    e.preventDefault();
    if (!novo || !novo.texto.trim()) return;
    adicionarEndereco(novo.apelido, novo.texto);
    setNovo(null);
  };

  const pedidos = perfil.pedidos;
  const enderecos = perfil.enderecos;
  const pontos = Math.floor(perfil.gasto || 0);
  const ultimo: PedidoLocal | undefined = pedidos[0];

  const dataCurta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });

  return (
    <MotionConfig reducedMotion="user">
      <motion.button type="button" aria-label="Fechar perfil" onClick={onClose}
                     initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                     className="fixed inset-0 z-[36] hidden bg-black/60 backdrop-blur-[2px] lg:block" />
      <motion.div ref={painelRef} role="dialog" aria-modal="true" aria-label="Meu perfil" tabIndex={-1}
                  initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="fixed inset-0 z-[36] flex flex-col overflow-hidden bg-bg focus:outline-none lg:left-auto lg:w-full lg:max-w-md lg:border-l lg:border-line lg:shadow-card">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-32 lg:pb-10">
          <header className="relative overflow-hidden bg-hot2 px-5 pb-16 pt-8 text-onhot"
                  style={{ paddingTop: 'calc(2rem + env(safe-area-inset-top, 0px))' }}>
            <div aria-hidden="true" className="ember-field pointer-events-none absolute inset-0 opacity-25" />
            <button type="button" onClick={onClose} aria-label="Fechar perfil"
                    className={`absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-pill border border-onhot/40 bg-onhot/10 text-onhot hover:bg-onhot/20 ${ANEL}`}
                    style={{ top: 'calc(1rem + env(safe-area-inset-top, 0px))' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
            <div className="relative pr-14">
              <p className="font-cond text-xs uppercase tracking-[.22em] text-onhot/80">{lojaNome}</p>
              <h1 className="mt-1 font-display text-3xl uppercase leading-tight tracking-wide">Meu perfil</h1>
              {pronto && perfil.nome && (
                <p className="mt-1 text-sm text-onhot/90">Olá, {perfil.nome}.</p>
              )}
            </div>
            <button type="button" onClick={() => setFbOpen(true)}
                    className={`relative mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-pill border border-onhot/40 bg-onhot/10 px-3.5 py-1.5 font-cond text-xs uppercase tracking-widest text-onhot transition-colors hover:bg-onhot/20 active:scale-95 ${ANEL}`}>
              <IconeMensagem size={14} /> Sugestões e reclamações
            </button>
          </header>

          <div className="relative -mt-9 flex flex-col gap-4 px-4">
            {/* Peça mais rápido: nome local, pontos e atalho de recompra */}
            <section aria-labelledby="t-rapido" className={CARTAO}>
              {!pronto ? (
                <p className="text-sm text-muted">Carregando…</p>
              ) : (
                <>
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 id="t-rapido" className={TITULO}>Peça mais rápido</h2>
                    <span className="font-display text-xl text-hot2">{pontos} <span className="text-sm text-muted">pts</span></span>
                  </div>
                  <label htmlFor="perfil-nome" className="mt-3 block font-cond text-[11px] uppercase tracking-[.18em] text-muted">Como podemos te chamar</label>
                  <input id="perfil-nome" value={nome} onChange={(e) => setNome(e.target.value)} onBlur={salvarNome}
                         onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); salvarNome(); (e.target as HTMLInputElement).blur(); } }}
                         maxLength={80} autoComplete="given-name" placeholder="Seu nome" className={`${CAMPO} mt-1.5`} />
                  <p className="mt-1 text-[11px] text-muted">Fica salvo só neste dispositivo.</p>
                  <p className="mt-3 text-sm text-muted">
                    {ultimo
                      ? `Seu último pedido: ${ultimo.itens.map((i) => `${i.qty}x ${i.title}`).join(', ')}.`
                      : 'Seus pedidos enviados pelo WhatsApp aparecem aqui para você repetir em um toque.'}
                  </p>
                  <button type="button" onClick={() => (ultimo ? onRepetir(ultimo) : onCardapio())}
                          className={`mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-pill bg-accent font-display text-sm uppercase tracking-[.1em] text-bg active:scale-[.98] ${ANEL}`}>
                    {ultimo ? 'Pedir de novo' : 'Ver o cardápio'}
                  </button>
                </>
              )}
            </section>

            <CartaoFidelidade pizzas={perfil.pizzas} pontos={pontos} />

            {/* Pedidos recentes */}
            <section aria-labelledby="t-ped" className={CARTAO}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="t-ped" className={TITULO}>Pedidos recentes</h2>
                {pedidos.length > 0 && <span className="font-cond text-xs uppercase tracking-widest text-muted">{pedidos.length} {pedidos.length === 1 ? 'pedido' : 'pedidos'}</span>}
              </div>
              {pedidos.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Quando você enviar um pedido pelo WhatsApp, ele fica guardado aqui, só neste dispositivo.</p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {pedidos.slice(0, 5).map((p) => (
                    <li key={p.id} className="rounded-xl border border-line bg-bg p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold leading-snug text-ink">{p.itens.map((i) => `${i.qty}x ${i.title}`).join(' + ')}</p>
                          <p className="mt-0.5 text-xs text-muted">{dataCurta(p.quando)} · {p.modo === 'delivery' ? 'Entrega' : 'Retirada'}</p>
                        </div>
                        <span className="shrink-0 font-cond text-lg font-bold tabular-nums text-ink">{brl(p.total)}</span>
                      </div>
                      <button type="button" onClick={() => onRepetir(p)}
                              className={`mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-pill bg-accent text-sm font-semibold text-bg active:scale-[.98] ${ANEL}`}>
                        <IconeRepetir /> Pedir de novo
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[11px] leading-snug text-muted">O histórico registra o pedido ao tocar em “Enviar no WhatsApp”. A confirmação continua sendo pela conversa com a loja.</p>
            </section>

            {/* Endereços de entrega */}
            <section aria-labelledby="t-end" className={CARTAO}>
              <h2 id="t-end" className={TITULO}>Endereços de entrega</h2>
              {enderecos.length > 0 && (
                <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-bg">
                  {enderecos.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 p-3.5">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><IconeCasa /></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold text-ink">{e.apelido}</p>
                        <p className="truncate text-xs text-muted">{e.texto}</p>
                      </div>
                      <button type="button" aria-label={`Remover ${e.apelido}`} onClick={() => removerEndereco(e.id)}
                              className={`grid h-11 w-11 shrink-0 place-items-center rounded-pill text-muted hover:text-closed ${ANEL}`}>
                        <IconeLixo />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {novo ? (
                <form onSubmit={salvarEndereco} className="mt-3 space-y-2.5">
                  <input className={CAMPO} placeholder="Nome (Casa, Trabalho…)" value={novo.apelido} maxLength={30}
                         onChange={(e) => setNovo({ ...novo, apelido: e.target.value })} aria-label="Nome do endereço" />
                  <input className={CAMPO} placeholder="Rua, número e bairro" value={novo.texto} maxLength={160} required
                         onChange={(e) => setNovo({ ...novo, texto: e.target.value })} aria-label="Endereço" />
                  <div className="flex gap-2">
                    <button type="submit" className={`min-h-[44px] flex-1 rounded-pill bg-accent text-sm font-semibold text-bg ${ANEL}`}>Salvar</button>
                    <button type="button" onClick={() => setNovo(null)} className={`min-h-[44px] flex-1 rounded-pill border border-line text-sm font-semibold text-muted ${ANEL}`}>Cancelar</button>
                  </div>
                </form>
              ) : (
                <button type="button" onClick={() => setNovo({ apelido: '', texto: '' })}
                        className={`mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm font-semibold text-accent ${ANEL}`}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                  Adicionar endereço
                </button>
              )}
              <p className="mt-3 text-[11px] leading-snug text-muted">Os endereços ficam salvos apenas neste dispositivo.</p>
            </section>

            {/* Formas de pagamento */}
            <section aria-labelledby="t-pag" className={CARTAO}>
              <h2 id="t-pag" className={TITULO}>Formas de pagamento</h2>
              <p className="mt-1 text-sm text-muted">Escolha sua forma de pagamento preferida. A taxa de serviço de R$ 0,99 é calculada no pedido.</p>
              <div role="radiogroup" aria-label="Forma de pagamento preferida" className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-bg">
                {PAGAMENTOS.map((p) => {
                  const on = perfil.pagamento === p.id;
                  return (
                    <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => definirPagamentoPreferido(p.id)}
                            className={`flex min-h-[56px] w-full items-center gap-3 p-3.5 text-left ${ANEL}`}>
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-pill border-2 ${on ? 'border-accent' : 'border-line'}`}>
                        {on && <span className="h-2.5 w-2.5 rounded-pill bg-accent" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold text-ink">{p.nome}</span>
                        <span className="block text-xs text-muted">{p.nota}</span>
                      </span>
                      {on && <span className="rounded-pill bg-accent/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-accent">Preferido</span>}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Cupons usados neste dispositivo */}
            <section aria-labelledby="t-cupons" className={CARTAO}>
              <h2 id="t-cupons" className={TITULO}>Cupons usados</h2>
              <p className="mt-1 text-sm text-muted">Cupons de uso único já utilizados neste dispositivo. Cada um vale uma vez por aparelho.</p>
              {cuponsUsados.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Nenhum cupom de uso único foi usado aqui ainda.</p>
              ) : (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {cuponsUsados.map((codigo) => (
                    <li key={codigo} className="rounded-pill border border-line bg-bg px-3 py-1.5 font-cond text-xs uppercase tracking-widest text-muted">{codigo}</li>
                  ))}
                </ul>
              )}
            </section>

            {/* Privacidade e LGPD (Onda 2): o mesmo conteúdo da referência, agora
               com a Next: Supabase no servidor, feedback via Telegram, tudo do
               perfil só no aparelho e Mercado Pago só quando o online ligar. */}
            <details className={CARTAO}>
              <summary className={`cursor-pointer font-display text-sm uppercase tracking-wider text-ink ${ANEL}`}>
                Privacidade e LGPD
              </summary>
              <div className="mt-3 space-y-2 text-xs leading-relaxed text-muted">
                <p>
                  Seus dados de perfil, favoritos, endereços, histórico, pontos e cupons usados ficam
                  somente neste dispositivo. Nada disso sai do seu navegador, e apagar os dados do site
                  apaga tudo de uma vez.
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  <li><strong className="text-ink">Endereço e CEP:</strong> o CEP informado é consultado em <code>viacep.com.br</code>; se a consulta falhar, usamos <code>brasilapi.com.br</code> como alternativa para preencher o endereço.</li>
                  <li><strong className="text-ink">Mapas:</strong> os mapas carregam imagens de <code>tile.openstreetmap.org</code>, e a busca de endereço consulta <code>nominatim.openstreetmap.org</code>. Esses serviços recebem só o que é preciso para a consulta.</li>
                  <li><strong className="text-ink">Rotas:</strong> o cálculo de rota envia as coordenadas da pizzaria e do destino para <code>router.project-osrm.org</code>; se o serviço não responder, mostramos uma estimativa em linha direta.</li>
                  <li><strong className="text-ink">Sugestões e reclamações:</strong> vão direto para o Telegram da loja, sem gravação no banco do site.</li>
                  <li><strong className="text-ink">Pagamento online:</strong> quando habilitado, o pagamento acontece no ambiente do Mercado Pago. O site não vê nem guarda os dados do seu cartão.</li>
                </ul>
                <p>As respostas de CEP, endereço e rota ficam em cache temporário só na memória desta página e somem ao fechar ou recarregar.</p>
              </div>
            </details>

            <p className="px-2 text-center text-[11px] leading-relaxed text-muted">
              Seus dados de perfil, favoritos, endereços, histórico e cupons usados ficam somente neste navegador. Para apagá-los, limpe os dados do site no seu navegador. O envio de sugestões e reclamações é feito pelo Telegram da loja, sem gravação no banco do site.
            </p>
          </div>
        </div>
      </motion.div>

      <AnimatePresence>
        {fbOpen && <FeedbackModal key="feedback" onClose={() => setFbOpen(false)} />}
      </AnimatePresence>
    </MotionConfig>
  );
}
