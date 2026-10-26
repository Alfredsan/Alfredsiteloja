'use client';

import { useEffect, useRef, useState, useMemo, type ReactNode } from 'react';
import { motion, AnimatePresence, useReducedMotion, type Variants } from 'framer-motion';
import type { Loja, Bairro, Cupom, Category } from '@/types/cardapio';
import type { LinhaCarrinho } from '@/types/cardapio';
import { useCart } from './CartProvider';
import { statusLoja, proximaAbertura, horariosAgendamento, rotuloAgendamento, hhmm, type Abertura } from '@/lib/hours';
import { calcularTotais, validarCupom, montarMensagem, linkWhatsApp, numeroWhatsApp, PAGAMENTOS } from '@/lib/checkout';
import { montarLinha } from '@/lib/pricing';
import { sugerirBebidas } from '@/lib/sugestoes';
import { brl } from '@/lib/format';
import { travarRolagem } from '@/lib/rolagem';
import { Foto } from '@/components/product/Foto';
import { Pizza } from '@/components/ui/Arte';
import { Icone } from './Icone';
import { ValorAnimado } from './ValorAnimado';
import { PassosCheckout } from './PassosCheckout';
import { ItemCarrinho } from './ItemCarrinho';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  loja: Loja;
  bairros: Bairro[];
  cupons: Cupom[];
  menu: Category[];
}

const PASSOS: [string, string][] = [['Itens', 'sacola'], ['Entrega', 'pino'], ['Pagamento', 'cartao']];

/* Movimento reduzido só vale depois de montar: no HTML do servidor não há como saber
   a preferência, então o primeiro render do cliente usa o mesmo estado do servidor. */
function useReducedMovimentoDepoisDeMontar() {
  const reduzido = useReducedMotion();
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  return montado && reduzido === true;
}

/* Curvas, molas e variantes copiadas da v5 (EASE, MOLA, MOLA_MACIA, grade, subir, gaveta e cupom). */
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const MOLA_MACIA = { type: 'spring', stiffness: 220, damping: 28 } as const;
const grade: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};
const subir: Variants = {
  hidden: { opacity: 0, y: 26, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease: EASE } },
};
const PAINEL = { type: 'spring', stiffness: 320, damping: 34 } as const;
const CUPOM = { type: 'spring', stiffness: 400, damping: 20 } as const;

export function CartDrawer({ open, onClose, loja, bairros, cupons, menu }: CartDrawerProps) {
  const { carrinho, adicionar, alterarQuantidade, remover, cupomPedido, pedirCupom, informarCupom } = useCart();
  const [step, setStep] = useState(0);
  const [modo, setModo] = useState<'delivery' | 'retirada'>('delivery');
  const [bairro, setBairro] = useState('');
  const [nome, setNome] = useState('');
  const [endereco, setEndereco] = useState('');
  const [pagamento, setPagamento] = useState('pix');
  const [troco, setTroco] = useState('');
  const [cupomInput, setCupomInput] = useState('');
  const [cupomErro, setCupomErro] = useState('');
  const [cupom, setCupom] = useState<Cupom | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [teclado, setTeclado] = useState<{ topo: number; altura: number } | null>(null);
  const [status, setStatus] = useState<{ aberta: boolean; texto: string } | null>(null);
  const [abertura, setAbertura] = useState<Abertura | null | undefined>(null);
  const [horario, setHorario] = useState('');
  const [copiado, setCopiado] = useState(false);
  const painelRef = useRef<HTMLElement>(null);
  const parado = useReducedMovimentoDepoisDeMontar();
  /* Resumo do total: aberto no computador, recolhido no celular (como na v5).
     Decidido depois de montar, para o HTML do servidor bater com o primeiro render. */
  const [resumoAberto, setResumoAberto] = useState(true);
  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(max-width: 767px)').matches) setResumoAberto(false);
  }, []);

  const bairrosAtivos = bairros.filter((b) => b.ativo !== false);
  const cuponsAtivos = cupons.filter((c) => c.ativo !== false);
  const porCidade = useMemo(() => {
    const mapa = new Map<string, Bairro[]>();
    bairrosAtivos.forEach((b) => {
      const cidade = b.cidade || 'Outros';
      if (!mapa.has(cidade)) mapa.set(cidade, []);
      mapa.get(cidade)!.push(b);
    });
    return Array.from(mapa.entries());
  }, [bairrosAtivos]);

  useEffect(() => {
    const atualizar = () => {
      const agora = new Date();
      setStatus(statusLoja(loja, agora));
      setAbertura(proximaAbertura(loja, agora));
    };
    atualizar();
    const interval = setInterval(atualizar, 60000);
    return () => clearInterval(interval);
  }, [loja]);

  useEffect(() => {
    if (!open) return;
    const handleResize = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const topo = window.innerHeight - vv.height;
      if (topo > 0) {
        setTeclado({ topo, altura: vv.height });
      } else {
        setTeclado(null);
      }
    };
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setStep(0);
      setEnviado(false);
      setCopiado(false);
      setTroco('');
      setCupomInput('');
      setCupomErro('');
      return;
    }
    return travarRolagem();
  }, [open]);

  const regiao = bairro && bairrosAtivos.find((b) => b.id === bairro);
  const totais = useMemo(() =>
    calcularTotais({ lines: carrinho, modo, regiao: regiao || null, cupom, cfg: loja }),
    [carrinho, modo, regiao, cupom, loja]);
  const { subtotal, descontoProdutos, freteFinal, servico, falta, total } = totais;

  /* Mínimo (005a-1): abaixo de R$ 15,00 o botão de avançar não libera, em nenhum passo. */
  const sugestoes = useMemo(() => sugerirBebidas(menu, carrinho), [menu, carrinho]);

  const podeAvancar = step === 0 ? carrinho.length > 0 && falta <= 0
    : step === 1 ? nome && (modo === 'retirada' || (bairro && endereco)) && falta <= 0
    : falta <= 0;
  const progressoMinimo = Number(loja.pedidoMinimo) > 0 ? Math.min(1, subtotal / Number(loja.pedidoMinimo)) : 1;
  const itens = carrinho.reduce((s, l) => s + l.qty, 0);

  /* Loja fechada: o pedido sai como agendado, no horário escolhido (padrão: a abertura). */
  const horarios = useMemo(() => (abertura ? horariosAgendamento(abertura) : []), [abertura]);
  const horarioEscolhido = horarios.includes(horario) ? horario : horarios[0];
  const agendamento = useMemo(() =>
    (abertura && horarioEscolhido ? { quando: abertura.quando, horario: horarioEscolhido } : null),
    [abertura, horarioEscolhido]);

  const mensagem = useMemo(() =>
    montarMensagem({ lines: carrinho, totais, cupom, modo, regiao: regiao || null, nome, endereco, pagamento, troco, cfg: loja, agendamento }),
    [carrinho, totais, cupom, modo, regiao, nome, endereco, pagamento, troco, loja, agendamento]);

  const copiarMensagem = () => {
    navigator.clipboard.writeText(mensagem)
      .then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2500); })
      .catch(() => {});
  };

  const aplicarCupom = () => {
    const resultado = validarCupom(cupomInput, cuponsAtivos, modo);
    if (!resultado) { setCupomErro(''); setCupom(null); return; }
    if (resultado.ok) { setCupom(resultado.cupom); setCupomErro(''); }
    else { setCupomErro(resultado.erro); if (resultado.limpar) setCupom(null); }
  };

  /* "Aplicar" na faixa de promoção: aplica o cupom como se fosse digitado aqui. */
  useEffect(() => {
    if (!cupomPedido) return;
    const resultado = validarCupom(cupomPedido, cuponsAtivos, modo);
    if (resultado && resultado.ok) { setCupom(resultado.cupom); setCupomErro(''); }
    pedirCupom(null);
  }, [cupomPedido, cuponsAtivos, modo, pedirCupom]);

  /* Conta para a faixa de promoção qual cupom está valendo. */
  useEffect(() => { informarCupom(cupom ? cupom.codigo : null); }, [cupom, informarCupom]);

  const zap = numeroWhatsApp(loja.whatsapp);

  return (
    <>
      <motion.div onClick={onClose} aria-hidden="true"
           initial={false}
           animate={{ opacity: open ? 1 : 0 }}
           transition={parado ? { duration: 0 } : { duration: 0.25 }}
           className={`fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] ${open ? '' : 'pointer-events-none'}`} />
      <motion.aside ref={painelRef} aria-label="Seu pedido" aria-hidden={!open}
             inert={!open}
             initial={false}
             animate={{ x: open ? '0%' : '105%' }}
             transition={parado ? { duration: 0 } : PAINEL}
             style={teclado ? { top: teclado.topo, bottom: 'auto', height: teclado.altura } : undefined}
             className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-line bg-bg shadow-card">
        <header className="relative shrink-0 overflow-hidden border-b border-line px-5 pb-4"
                style={{ paddingTop: teclado ? '0.75rem' : 'calc(1.25rem + env(safe-area-inset-top, 0px))' }}>
          <div aria-hidden="true" className="ember-field pointer-events-none absolute inset-0 opacity-60" />
          <div className="relative flex items-center justify-between gap-3">
            <div>
              <p className="font-cond text-[11px] uppercase tracking-[.22em] text-accent">{loja.nome}</p>
              <h2 className="font-display text-xl uppercase tracking-wide text-ink">
                Seu pedido
                {itens > 0 && <span className="ml-2 align-middle font-cond text-xs tracking-widest text-muted">{itens} {itens === 1 ? 'item' : 'itens'}</span>}
              </h2>
            </div>
            {/* text-sm leading-normal: na v5 o ✕ herda o font: 14px do invólucro do Artifact, que também zera o line-height (PEN-21). */}
            <motion.button type="button" onClick={onClose} aria-label="Fechar carrinho"
                    whileHover={parado ? undefined : { rotate: 90 }}
                    whileTap={parado ? undefined : { scale: 0.9 }}
                    transition={MOLA}
                    className="grid h-10 w-10 place-items-center rounded-pill border border-line bg-bg/60 text-sm leading-normal text-muted hover:text-ink">✕</motion.button>
          </div>
          {!enviado && carrinho.length > 0 && (
            <div className="relative">
              <PassosCheckout step={step} setStep={(i) => { setStep(i); setEnviado(false); }} passos={PASSOS} parado={parado} />
            </div>
          )}
        </header>

        <div className="sem-barra min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
          <motion.div key={`${open ? 'on' : 'off'}-${step}-${enviado}`}
                      initial={{ opacity: 0, x: 28 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={parado ? { duration: 0 } : { duration: 0.26, ease: EASE }}>
          {step === 0 && (
            carrinho.length === 0 ? (
              <div className="grid place-items-center gap-4 px-6 py-16 text-center">
                <motion.div animate={parado ? undefined : { rotate: 360 }} transition={{ duration: 24, ease: 'linear', repeat: Infinity }}>
                  <Pizza variant="pizza-classic" size={120} />
                </motion.div>
                <p className="font-display text-lg uppercase text-ink">Carrinho vazio</p>
                <p className="max-w-xs text-sm text-muted">Escolha uma pizza e monte com até dois sabores.</p>
                <motion.button type="button" onClick={onClose}
                        whileHover={parado ? undefined : { scale: 1.04 }} whileTap={parado ? undefined : { scale: 0.96 }} transition={MOLA}
                        className="rounded-pill bg-accent px-6 py-3 font-display text-sm uppercase tracking-[.1em] text-bg">
                  Ver o cardápio
                </motion.button>
              </div>
            ) : (
              <div className="p-4">
                {/* Barra do pedido mínimo */}
                <div className="mb-4 rounded-[var(--r-md)] border border-line bg-surface p-3.5">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className={falta > 0 ? 'text-muted' : 'text-ok'}>
                      {falta > 0
                        ? <>Faltam <strong className="tabular-nums text-ink">{brl(falta)}</strong> para o pedido mínimo</>
                        : <span className="inline-flex items-center gap-1.5"><Icone nome="check" size={14} /> Pedido mínimo atingido</span>}
                    </span>
                    <span className="tabular-nums text-muted">{brl(loja.pedidoMinimo)}</span>
                  </div>
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-pill bg-surface2">
                    <motion.div initial={false} animate={{ scaleX: progressoMinimo }} transition={parado ? { duration: 0 } : MOLA_MACIA}
                                className={`h-full origin-left rounded-pill ${falta > 0 ? 'bg-gradient-to-r from-hot2 to-accent' : 'bg-ok'}`} />
                  </div>
                </div>

                <ul>
                  <AnimatePresence initial={false}>
                    {carrinho.map((l) => l.uid && (
                      <ItemCarrinho key={l.uid} l={l} onQty={alterarQuantidade} onRemover={() => remover(l.uid!)} parado={parado} />
                    ))}
                  </AnimatePresence>
                </ul>
                <p className="mt-1 text-center text-[11px] text-muted/70 md:hidden">Arraste um item para a esquerda para remover</p>

                {/* Sugestões de bebida (regra da v5: as que não estão no pedido) */}
                {sugestoes.length > 0 && (
                  <div className="mt-6">
                    <p className="font-display text-sm uppercase tracking-wider text-ink">Que tal uma bebida?</p>
                    <motion.ul variants={parado ? undefined : grade} initial="hidden" animate="show"
                               className="rail -mx-4 mt-3 flex gap-2.5 overflow-x-auto px-4 pb-1">
                      {sugestoes.map((p) => (
                        <motion.li key={p.id} variants={parado ? undefined : subir} className="w-32 shrink-0">
                          <motion.button type="button" onClick={() => adicionar(montarLinha(p, {}, 1, ''))}
                                         whileHover={parado ? undefined : { y: -3 }} whileTap={parado ? undefined : { scale: 0.95 }} transition={MOLA}
                                         aria-label={`Adicionar ${p.title} por ${brl(p.basePrice)}`}
                                         className="anel group flex h-full w-full flex-col rounded-[var(--r-md)] border border-line bg-surface p-2 text-left">
                            <div className="h-20 overflow-hidden rounded-[10px] bg-surface2"><Foto item={p} size={64} /></div>
                            <span className="mt-2 line-clamp-2 text-xs leading-snug text-ink">{p.title}</span>
                            <span className="mt-auto flex items-center justify-between pt-2">
                              <span className="text-xs font-semibold tabular-nums text-accent">{brl(p.basePrice)}</span>
                              <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-pill bg-accent text-sm leading-none text-bg transition-transform group-hover:rotate-90">+</span>
                            </span>
                          </motion.button>
                        </motion.li>
                      ))}
                    </motion.ul>
                  </div>
                )}
              </div>
            )
          )}

          {step === 1 && (
            <div className="space-y-6 p-5">
              <fieldset>
                <legend className="font-display text-sm uppercase tracking-wider text-ink">Como você quer receber</legend>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {[['delivery', 'Entrega', `${loja.entregaMin || 30}–${loja.entregaMax || 60} min`],
                    ['retirada', 'Retirada', `até ${loja.retiradaMax || 30} min`]].map(([id, t, s]) => (
                    <label key={id as 'delivery' | 'retirada'} className={`cursor-pointer rounded-[var(--r-sm)] border p-3 transition ${
                      modo === id ? 'border-accent bg-accent/10' : 'border-line bg-surface hover:border-muted/40'}`}>
                      <input type="radio" name="modo" id={`modo-${id}`} value={id}
                             checked={modo === id} onChange={() => { setModo(id as typeof modo); setBairro(''); }}
                             className="sr-only" />
                      <span className="block font-display text-sm uppercase text-ink">{t}</span>
                      <span className="mt-0.5 block text-xs text-muted">{s}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <label htmlFor="nome" className="font-display text-sm uppercase tracking-wider text-ink">Seu nome</label>
                <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Como devemos chamar você"
                       className="mt-2 w-full rounded-[var(--r-sm)] border border-line bg-surface p-3 text-sm text-ink placeholder:text-muted/50 focus:border-accent focus:outline-none" />
              </div>

              {modo === 'delivery' && (
                <>
                  <div>
                    <label htmlFor="bairro" className="font-display text-sm uppercase tracking-wider text-ink">Bairro</label>
                    <p className="mt-0.5 text-xs text-muted">A taxa é por bairro cadastrado, não por distância.</p>
                    <select id="bairro" value={bairro} onChange={(e) => setBairro(e.target.value)}
                            className="mt-2 w-full rounded-[var(--r-sm)] border border-line bg-pop p-3 text-sm text-popink focus:border-accent focus:outline-none">
                      <option value="">Selecione o bairro</option>
                      {porCidade.map(([cidade, lista]) => (
                        <optgroup key={cidade} label={cidade}>
                          {lista.map((b) => <option key={b.id} value={b.id}>{b.nome} — {brl(b.taxa)}</option>)}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="end" className="font-display text-sm uppercase tracking-wider text-ink">Endereço</label>
                    <input id="end" value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Rua, número e complemento"
                           className="mt-2 w-full rounded-[var(--r-sm)] border border-line bg-surface p-3 text-sm text-ink placeholder:text-muted/50 focus:border-accent focus:outline-none" />
                  </div>
                </>
              )}
            </div>
          )}

          {step === 2 && enviado && (
            <div className="space-y-5 p-5">
              <div className="text-center">
                <p className="font-display text-xl uppercase tracking-wider text-accent">Pedido montado</p>
                <p className="mx-auto mt-1.5 max-w-xs text-sm text-muted">
                  {zap
                    ? 'Toque em “Enviar no WhatsApp”: a mensagem já vai preenchida, é só enviar.'
                    : 'Copie a mensagem e mande para a loja.'}
                </p>
                {agendamento && (
                  <p className="mt-3 inline-block rounded-pill border border-closed/50 bg-closed/15 px-4 py-1.5 font-cond text-xs uppercase tracking-widest text-closed">
                    Agendado · {rotuloAgendamento(agendamento, modo)}
                  </p>
                )}
              </div>
              <div className="space-y-3">
                {zap && (
                  <motion.a href={linkWhatsApp(zap, mensagem)}
                     target="_blank" rel="noopener noreferrer"
                     whileHover={parado ? undefined : { scale: 1.02 }}
                     whileTap={parado ? undefined : { scale: 0.97 }}
                     transition={MOLA}
                     className="flex w-full items-center justify-center gap-2 rounded-pill bg-accent py-4 font-display text-base uppercase tracking-[.1em] text-bg transition hover:brightness-110">
                    Enviar no WhatsApp
                  </motion.a>
                )}
                <button type="button" onClick={copiarMensagem}
                        className={`w-full rounded-pill border py-3.5 font-display text-sm uppercase tracking-[.1em] transition ${
                          copiado ? 'border-ok text-ok' : 'border-accent text-accent hover:bg-accent/10'}`}>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span key={copiado ? 'ok' : 'copiar'} className="inline-block"
                                 initial={{ opacity: 0, y: 6 }}
                                 animate={{ opacity: 1, y: 0 }}
                                 exit={parado ? undefined : { opacity: 0, y: -6 }}
                                 transition={parado ? { duration: 0 } : { duration: 0.15 }}>
                      {copiado ? 'Mensagem copiada ✓' : 'Copiar mensagem'}
                    </motion.span>
                  </AnimatePresence>
                </button>
              </div>
              <details className="rounded-[var(--r-sm)] border border-line bg-surface">
                <summary className="cursor-pointer px-4 py-3 font-cond text-xs uppercase tracking-widest text-muted">Ver a mensagem</summary>
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap border-t border-line p-3 text-[11px] leading-relaxed text-ink">{mensagem}</pre>
              </details>
              <button type="button" onClick={() => setEnviado(false)}
                      className="mx-auto block font-cond text-xs uppercase tracking-widest text-muted underline hover:text-ink">
                Voltar e editar o pedido
              </button>
            </div>
          )}

          {step === 2 && !enviado && (
            <div className="space-y-6 p-5">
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
                  <label htmlFor="horario" className="mt-3 block font-display text-sm uppercase tracking-wider text-ink">
                    Horário {modo === 'delivery' ? 'da entrega' : 'da retirada'} ({abertura.quando})
                  </label>
                  <select id="horario" value={horarioEscolhido} onChange={(e) => setHorario(e.target.value)}
                          className="mt-2 w-full rounded-[var(--r-sm)] border border-line bg-surface p-3 text-sm text-ink focus:border-accent focus:outline-none">
                    {horarios.map((h) => <option key={h} value={h}>{hhmm(h)}</option>)}
                  </select>
                </section>
              )}

              <fieldset>
                <legend className="font-display text-sm uppercase tracking-wider text-ink">Forma de pagamento</legend>
                <div className="mt-3 space-y-2">
                  {PAGAMENTOS.map((p) => (
                    <label key={p.id} className={`flex cursor-pointer items-center gap-3 rounded-[var(--r-sm)] border p-3 transition ${
                      pagamento === p.id ? 'border-accent bg-accent/10' : 'border-line bg-surface hover:border-muted/40'}`}>
                      <input type="radio" name="pgto" id={`pg-${p.id}`} value={p.id}
                             checked={pagamento === p.id} onChange={() => setPagamento(p.id)}
                             className="h-[18px] w-[18px] accent-[rgb(var(--c-accent))]" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-ink">{p.nome}</span>
                        <span className="block text-xs text-muted">{p.nota}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {pagamento === 'dinheiro' && (
                <div>
                  <label htmlFor="troco" className="font-display text-sm uppercase tracking-wider text-ink">Troco para</label>
                  <input id="troco" value={troco} onChange={(e) => setTroco(e.target.value)} inputMode="decimal" placeholder="R$ 100,00"
                         className="mt-2 w-full rounded-[var(--r-sm)] border border-line bg-surface p-3 text-sm text-ink placeholder:text-muted/50 focus:border-accent focus:outline-none" />
                </div>
              )}

              <div>
                <label htmlFor="cupom" className="font-display text-sm uppercase tracking-wider text-ink">Cupom</label>
                <div className="mt-2 flex gap-2">
                  <input id="cupom" value={cupomInput}
                         onChange={(e) => { setCupomInput(e.target.value); setCupomErro(''); }}
                         placeholder={cuponsAtivos[0]?.codigo || 'CUPOM'}
                         className="min-w-0 flex-1 rounded-[var(--r-sm)] border border-line bg-surface p-3 text-sm uppercase text-ink placeholder:text-muted/50 focus:border-accent focus:outline-none" />
                  <button type="button" onClick={aplicarCupom}
                          className="shrink-0 rounded-[var(--r-sm)] border border-accent px-4 font-cond text-sm uppercase tracking-widest text-accent hover:bg-accent/10">
                    Aplicar
                  </button>
                </div>
                {cupomErro && <p className="mt-2 text-xs text-closed">{cupomErro}</p>}
                {cupom && (
                  <motion.p key={cupom.codigo}
                            initial={{ opacity: 0, scale: 0.9, rotate: -2 }}
                            animate={{ opacity: 1, scale: 1, rotate: 0 }}
                            transition={parado ? { duration: 0 } : CUPOM}
                            className="mt-2 flex items-center gap-2 text-xs text-ok">
                    <span>✓ {cupom.codigo} — {cupom.rotulo}</span>
                    <button type="button" onClick={() => { setCupom(null); setCupomInput(''); }} className="text-muted underline">remover</button>
                  </motion.p>
                )}
              </div>

            </div>
          )}
          </motion.div>
        </div>

        {carrinho.length > 0 && !teclado && !enviado && (
          <motion.footer initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={parado ? { duration: 0 } : { duration: 0.22, ease: EASE }}
                  className="shrink-0 border-t border-line bg-surface px-5 pt-4"
                  style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}>
            <button type="button" onClick={() => setResumoAberto((v) => !v)} aria-expanded={resumoAberto}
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
                    <LinhaTotal label={modo === 'delivery' ? `Entrega${regiao ? ` · ${regiao.nome}` : ''}` : 'Retirada'}
                           value={modo === 'retirada' ? '—' : (regiao ? (freteFinal ? <ValorAnimado valor={freteFinal} /> : 'Grátis') : 'a calcular')}
                           tone={modo === 'delivery' && regiao && !freteFinal ? 'ok' : undefined} />
                    <LinhaTotal label="Taxa de serviço" value={brl(servico)} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Aviso de loja fechada só depois dos itens, como na v5 (o texto é da 005a-2b). */}
            {status && !status.aberta && step > 0 && !(step === 2 && abertura) && (
              <p className="mt-3 rounded-[var(--r-sm)] border border-closed/40 bg-closed/10 p-3 text-xs text-ink">
                <strong className="text-closed">Loja fechada.</strong> {status.texto}
                {abertura ? ' — dá para fazer o pedido agora como agendado.' : '.'}
              </p>
            )}

            {step < 2 ? (
              <motion.button type="button" onClick={() => { if (podeAvancar) setStep(step + 1); }}
                      aria-disabled={!podeAvancar}
                      whileTap={parado ? undefined : (podeAvancar ? { scale: 0.97 } : { x: [0, -6, 6, -4, 4, 0] })}
                      transition={podeAvancar ? MOLA : { duration: 0.35 }}
                      className={`relative mt-4 flex w-full items-center justify-center gap-2 overflow-hidden rounded-pill py-4 font-display text-sm uppercase tracking-[.1em] transition-colors ${
                        podeAvancar ? 'brilho-botao bg-accent text-bg' : 'bg-surface2 text-muted'}`}>
                {step === 0 ? (falta > 0 ? `Faltam ${brl(falta)}` : 'Continuar') : 'Ir para o pagamento'}
                {podeAvancar && (
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </motion.button>
            ) : (
              <button type="button" disabled={falta > 0} onClick={() => setEnviado(true)}
                      className={`w-full rounded-pill py-3.5 font-display text-sm uppercase tracking-[.1em] transition ${
                        falta > 0 ? 'bg-surface2 text-muted' : 'bg-accent text-bg hover:brightness-110'}`}>
                {agendamento ? 'Fechar pedido agendado' : 'Fechar pedido'}
              </button>
            )}
          </motion.footer>
        )}
      </motion.aside>
    </>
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
