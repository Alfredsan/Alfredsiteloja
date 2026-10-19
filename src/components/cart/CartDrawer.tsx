'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion';
import type { Loja, Bairro, Cupom, Category } from '@/types/cardapio';
import type { LinhaCarrinho } from '@/types/cardapio';
import { useCart } from './CartProvider';
import { statusLoja, proximaAbertura, horariosAgendamento, rotuloAgendamento, hhmm, type Abertura } from '@/lib/hours';
import { calcularTotais, validarCupom, montarMensagem, linkWhatsApp, numeroWhatsApp, PAGAMENTOS } from '@/lib/checkout';
import { montarLinha } from '@/lib/pricing';
import { sugerirBebidas } from '@/lib/sugestoes';
import { deveRemoverNoArraste, LIMITE_ARRASTE_PX } from '@/lib/arraste';
import { brl } from '@/lib/format';
import { travarRolagem } from '@/lib/rolagem';
import { Stepper } from '@/components/ui/Stepper';
import { Foto } from '@/components/product/Foto';
import { useReducedMovimentoDepoisDeMontar } from '@/components/useReducedMovimento';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  loja: Loja;
  bairros: Bairro[];
  cupons: Cupom[];
  menu: Category[];
}

const STEPS = ['Itens', 'Entrega', 'Pagamento'];

/* Curvas e molas copiadas da v5 (EASE, MOLA, gaveta e cupom). */
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const PAINEL = { type: 'spring', stiffness: 320, damping: 34 } as const;
const CUPOM = { type: 'spring', stiffness: 400, damping: 20 } as const;

interface LinhaDoCarrinhoProps {
  linha: LinhaCarrinho;
  onAlterar: (quantidade: number) => void;
  onRemover: () => void;
}

/* Arrastar para a esquerda remove a linha (005a-1, 3.3). Enquanto a linha é puxada, o fundo
   "Remover" aparece atrás dela, com opacidade ligada ao deslocamento (sem re-render por quadro). */
function LinhaDoCarrinho({ linha: l, onAlterar, onRemover }: LinhaDoCarrinhoProps) {
  const parado = useReducedMovimentoDepoisDeMontar();
  const x = useMotionValue(0);
  const fundo = useTransform(x, [-LIMITE_ARRASTE_PX, 0], [1, 0]);
  const rotuloEscala = useTransform(x, [-LIMITE_ARRASTE_PX, 0], [1.08, 0.92]);
  const rotuloOpacidade = useTransform(x, [-LIMITE_ARRASTE_PX, 0], [1, 0.4]);
  return (
    <div className="relative overflow-hidden">
      <motion.div aria-hidden="true" style={{ opacity: fundo }}
                  className="absolute inset-0 flex items-center justify-end bg-closed px-5 font-cond text-[11px] uppercase tracking-widest text-bg">
        <motion.span style={{ scale: parado ? 1 : rotuloEscala, opacity: parado ? 1 : rotuloOpacidade }}>Remover</motion.span>
      </motion.div>
      <motion.div drag="x" style={{ x }} dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0.7, right: 0 }}
                  dragSnapToOrigin
                  dragDirectionLock
                  onDragEnd={(_e, info) => { if (deveRemoverNoArraste(info.offset.x, info.velocity.x)) onRemover(); }}
                  className="relative flex touch-pan-y gap-3 bg-bg p-5">
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[var(--r-sm)] bg-surface2">
          <Foto item={l} size={44} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm uppercase leading-tight tracking-wide text-ink">{l.title}</p>
          {l.choices.length > 0 && (
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {l.choices.map((c) => c.fraction || c.title).join(' · ')}
            </p>
          )}
          {l.note && <p className="mt-1 text-xs italic text-muted">"{l.note}"</p>}
          <div className="mt-2.5 flex items-center gap-3">
            <Stepper qty={l.qty} onChange={onAlterar} small />
            <motion.button type="button" onClick={onRemover}
                           whileTap={parado ? undefined : { scale: 0.97 }}
                           className="font-cond text-[11px] uppercase tracking-widest text-closed hover:underline">Remover</motion.button>
          </div>
        </div>
        <span className="shrink-0 text-sm text-ink tabular-nums">{brl(l.unitPrice * l.qty)}</span>
      </motion.div>
    </div>
  );
}

export function CartDrawer({ open, onClose, loja, bairros, cupons, menu }: CartDrawerProps) {
  const { carrinho, adicionar, alterarQuantidade, remover, cupomPedido, pedirCupom, informarCupom } = useCart();
  const [step, setStep] = useState(0);
  const [direcao, setDirecao] = useState<1 | -1>(1);
  const irPara = (novo: number) => { setDirecao(novo > step ? 1 : -1); setStep(novo); };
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
           className={`fixed inset-0 z-40 bg-black/65 ${open ? '' : 'pointer-events-none'}`} />
      <motion.aside ref={painelRef} aria-label="Seu pedido" aria-hidden={!open}
             inert={!open}
             initial={false}
             animate={{ x: open ? '0%' : '105%' }}
             transition={parado ? { duration: 0 } : PAINEL}
             style={teclado ? { top: teclado.topo, bottom: 'auto', height: teclado.altura } : undefined}
             className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-line bg-bg">
        <header className="shrink-0 border-b border-line px-5 pb-3"
                style={{ paddingTop: teclado ? '0.75rem' : 'calc(1.25rem + env(safe-area-inset-top, 0px))' }}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg uppercase tracking-wide text-ink">Seu pedido</h2>
            <motion.button type="button" onClick={onClose} aria-label="Fechar carrinho"
                    whileHover={parado ? undefined : { rotate: 90 }}
                    whileTap={parado ? undefined : { scale: 0.9 }}
                    transition={MOLA}
                    className="grid h-9 w-9 place-items-center rounded-pill border border-line text-muted hover:text-ink">✕</motion.button>
          </div>
          <ol className="mt-4 flex items-center gap-2">
            {STEPS.map((s, i) => (
              <li key={s} className="flex flex-1 items-center gap-2">
                <button type="button" onClick={() => { if (i < step) { irPara(i); setEnviado(false); } }}
                        className={`flex-1 rounded-pill px-2 py-1.5 font-cond text-[11px] uppercase tracking-widest transition ${
                          i === step ? 'bg-accent text-bg' : i < step ? 'bg-surface2 text-ink' : 'text-muted'}`}>
                  {i + 1}. {s}
                </button>
              </li>
            ))}
          </ol>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <motion.div key={`${open ? 'on' : 'off'}-${step}-${enviado}`}
                      initial={{ opacity: 0, x: 28 * direcao }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={parado ? { duration: 0 } : { duration: 0.26, ease: EASE }}>
          {step === 0 && (
            carrinho.length === 0 ? (
              <div className="grid place-items-center gap-4 px-6 py-16 text-center">
                <p className="font-display text-base uppercase text-ink">Carrinho vazio</p>
                <p className="max-w-xs text-sm text-muted">Escolha uma pizza e monte com até dois sabores.</p>
                <button type="button" onClick={onClose}
                        className="rounded-pill border border-accent px-5 py-2.5 font-cond text-sm uppercase tracking-widest text-accent">
                  Ver o cardápio
                </button>
              </div>
            ) : (
              <>
              <ul className="divide-y divide-line">
                <AnimatePresence initial={false}>
                {carrinho.filter((l) => l.uid).map((l) => (
                  <motion.li key={l.uid} layout="position"
                             initial={parado ? false : { opacity: 0, y: -8 }}
                             animate={{ opacity: 1, y: 0 }}
                             exit={parado ? { opacity: 0 } : { opacity: 0, x: -24 }}
                             transition={parado ? { duration: 0 } : { duration: 0.2, ease: EASE }}>
                    <LinhaDoCarrinho linha={l}
                                     onAlterar={(q) => alterarQuantidade(l.uid!, q)}
                                     onRemover={() => remover(l.uid!)} />
                  </motion.li>
                ))}
                </AnimatePresence>
              </ul>

              <AnimatePresence initial={false}>
              {sugestoes.length > 0 && (
                <motion.section key="sugestoes"
                                initial={parado ? false : { opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={parado ? { opacity: 0 } : { opacity: 0, y: 8 }}
                                transition={parado ? { duration: 0 } : { duration: 0.2, ease: EASE }}
                                className="space-y-3 border-t border-line p-5" aria-label="Sugestões de bebida">
                  <p className="font-display text-sm uppercase tracking-wider text-ink">Que tal uma bebida?</p>
                  <ul className="space-y-2">
                    {sugestoes.map((p) => (
                      <li key={p.id} className="flex items-center gap-3">
                        <span className="min-w-0 flex-1 truncate text-sm text-ink">{p.title}</span>
                        <span className="shrink-0 text-xs text-muted tabular-nums">{brl(p.basePrice)}</span>
                        <motion.button type="button" onClick={() => adicionar(montarLinha(p, {}, 1, ''))}
                                       whileTap={parado ? undefined : { scale: 0.97 }}
                                       className="shrink-0 rounded-pill border border-accent px-3 py-1 font-cond text-[11px] uppercase tracking-widest text-accent hover:bg-accent/10">
                          Adicionar
                        </motion.button>
                      </li>
                    ))}
                  </ul>
                </motion.section>
              )}
              </AnimatePresence>
              </>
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
                  className="shrink-0 space-y-3 border-t border-line bg-surface p-5"
                  style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}>
            <motion.div className="space-y-1.5"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={parado ? { duration: 0 } : { duration: 0.5, ease: EASE, delay: 0.6 }}>
              <LinhaTotal label="Subtotal" value={brl(subtotal)} />
              {descontoProdutos > 0 && cupom && <LinhaTotal label={`Cupom ${cupom.codigo}`} value={`− ${brl(descontoProdutos)}`} tone="ok" />}
              <LinhaTotal label={modo === 'delivery' ? `Entrega${regiao ? ` · ${regiao.nome}` : ''}` : 'Retirada'}
                     value={modo === 'retirada' ? '—' : (regiao ? (freteFinal ? brl(freteFinal) : 'Grátis') : 'a calcular')}
                     tone={modo === 'delivery' && regiao && !freteFinal ? 'ok' : undefined} />
              <LinhaTotal label="Taxa de serviço" value={brl(servico)} />
              <div className="border-t border-line pt-2"><LinhaTotal label="Total" value={brl(total)} strong /></div>
            </motion.div>

            <AnimatePresence initial={false}>
              {falta > 0 && (
                <motion.p key="minimo"
                          initial={parado ? false : { opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={parado ? { opacity: 0 } : { opacity: 0, y: -4 }}
                          transition={parado ? { duration: 0 } : { duration: 0.2, ease: EASE }}
                          className="rounded-[var(--r-sm)] bg-closed/15 p-3 text-xs text-closed">
                  Faltam <strong className="tabular-nums">{brl(falta)}</strong> para o pedido mínimo de {brl(loja.pedidoMinimo)}.
                </motion.p>
              )}
            </AnimatePresence>

            {status && !status.aberta && !(step === 2 && abertura) && (
              <p className="rounded-[var(--r-sm)] border border-closed/40 bg-closed/10 p-3 text-xs text-ink">
                <strong className="text-closed">Loja fechada.</strong> {status.texto}
                {abertura ? ' — dá para fazer o pedido agora como agendado.' : '.'}
              </p>
            )}

            {step < 2 ? (
              <motion.button type="button" disabled={!podeAvancar} onClick={() => irPara(step + 1)}
                      whileTap={parado ? undefined : { scale: podeAvancar ? 0.97 : 0.98 }}
                      transition={podeAvancar ? MOLA : { duration: 0.35, ease: EASE }}
                      className={`w-full rounded-pill py-3.5 font-display text-sm uppercase tracking-[.1em] transition ${
                        podeAvancar ? 'bg-accent text-bg hover:brightness-110' : 'bg-surface2 text-muted'}`}>
                {step === 0 ? 'Continuar' : 'Ir para o pagamento'}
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

function LinhaTotal({ label, value, tone, strong }: { label: string; value: string; tone?: 'ok'; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between text-sm ${strong ? 'font-bold' : ''} ${tone === 'ok' ? 'text-ok' : 'text-ink'}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
