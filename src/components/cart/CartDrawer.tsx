'use client';

import { useEffect, useRef, useState, useMemo, type ReactNode, type RefObject } from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'framer-motion';
import type { Loja, Bairro, Cupom, Category } from '@/types/cardapio';
import type { LinhaCarrinho } from '@/types/cardapio';
import { useCart } from './CartProvider';
import { statusLoja, proximaAbertura, horariosAgendamento, rotuloAgendamento, quandoAgendado, hhmm, type Abertura } from '@/lib/hours';
import { calcularTotais, validarCupom, montarMensagem, linkWhatsApp, numeroWhatsApp, PAGAMENTOS } from '@/lib/checkout';
import { montarLinha } from '@/lib/pricing';
import { sugerirBebidas } from '@/lib/sugestoes';
import { brl } from '@/lib/format';
import { travarRolagem } from '@/lib/rolagem';
import { Pizza } from '@/components/ui/Arte';
import { Icone } from './Icone';
import { ValorAnimado } from './ValorAnimado';
import { PassosCheckout } from './PassosCheckout';
import { ItemCarrinho } from './ItemCarrinho';
import { TrilhoBebidas } from './TrilhoBebidas';
import { SeletorBairro } from './SeletorBairro';
import { CheckDesenhado } from './CheckDesenhado';
import { MapaEntrega } from '@/components/MapaEntrega';
import { consultarCep, normalizarTextoEndereco } from '@/lib/entrega';

export type GatilhoCarrinho = 'cabecalho' | 'flutuante';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  gatilhoRef?: RefObject<GatilhoCarrinho>;
  loja: Loja;
  bairros: Bairro[];
  cupons: Cupom[];
  menu: Category[];
}

const PASSOS: [string, string][] = [['Itens', 'sacola'], ['Entrega', 'pino'], ['Pagamento', 'cartao']];
const ICONE_PG: Record<string, string> = { pix: 'pix', dinheiro: 'dinheiro', credito: 'cartao', debito: 'cartao', picpay: 'celular' };

/* Movimento reduzido só vale depois de montar: no HTML do servidor não há como saber
   a preferência, então o primeiro render do cliente usa o mesmo estado do servidor. */
function useReducedMovimentoDepoisDeMontar() {
  const reduzido = useReducedMotion();
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  return montado && reduzido === true;
}

/* Curvas, molas e variantes copiadas da v5 (EASE, MOLA, MOLA_MACIA, gaveta e cupom; `grade` e `subir` agora moram no TrilhoBebidas). */
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const MOLA_MACIA = { type: 'spring', stiffness: 220, damping: 28 } as const;
const PAINEL = { type: 'spring', stiffness: 320, damping: 34 } as const;
const CUPOM = { type: 'spring', stiffness: 400, damping: 20 } as const;

export function CartDrawer({ open, onClose, gatilhoRef, loja, bairros, cupons, menu }: CartDrawerProps) {
  const { carrinho, adicionar, alterarQuantidade, remover, cupomPedido, pedirCupom, informarCupom } = useCart();
  const [step, setStep] = useState(0);
  const [modo, setModo] = useState<'delivery' | 'retirada'>('delivery');
  const [bairro, setBairro] = useState('');
  const [nome, setNome] = useState('');
  const [endereco, setEndereco] = useState('');
  const [cep, setCep] = useState('');
  const [numero, setNumero] = useState('');
  const [complemento, setComplemento] = useState('');
  const [erroCep, setErroCep] = useState('');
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
  const [infinitePayLoading, setInfinitePayLoading] = useState(false);
  const [infinitePayError, setInfinitePayError] = useState('');
  const infinitePayRequestId = useRef<string | null>(null);
  const [verMensagem, setVerMensagem] = useState(false);
  /* Lista de bairros aberta: o rodapé sai, senão cobriria a parte de baixo da lista (v5). */
  const [listaAberta, setListaAberta] = useState(false);
  /* Campos que a pessoa já visitou: o erro só aparece depois de sair dele,
     ou quando ela tenta avançar sem preencher (v5). */
  const [tocados, setTocados] = useState<Record<string, boolean>>({});
  const [tentou, setTentou] = useState(false);
  const tocar = (k: string) => setTocados((t) => (t[k] ? t : { ...t, [k]: true }));
  const painelRef = useRef<HTMLElement>(null);
  /* Cabeçalho compacto (porte de referencia.html:3405-3425 e 3443-3447). Encolhe só quando sobra rolagem de
     verdade (mais que ENCOLHE + 32 px), com histerese (liga em 24 px, desliga em 8 px): sem isso o cabeçalho
     encolhia, a rolagem quase acabava num passo curto e o estado oscilava. O ouvinte é passivo. */
  const ENCOLHE = 72;
  const [rolou, setRolou] = useState(false);
  const rolagemRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rolagemRef.current;
    if (!el) return;
    const aoRolar = () => {
      const y = el.scrollTop;
      const sobra = el.scrollHeight - el.clientHeight;
      setRolou((r) => (r ? y > 8 : y > 24 && sobra > ENCOLHE + 32));
    };
    el.addEventListener('scroll', aoRolar, { passive: true });
    return () => el.removeEventListener('scroll', aoRolar);
  }, []);
  const parado = useReducedMovimentoDepoisDeMontar();
  /* Resumo do total: aberto no computador, recolhido no celular (como na v5).
     Decidido depois de montar, para o HTML do servidor bater com o primeiro render. */
  const [resumoAberto, setResumoAberto] = useState(true);
  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(max-width: 767px)').matches) setResumoAberto(false);
  }, []);

  const bairrosAtivos = useMemo(() => bairros.filter((b) => b.ativo !== false), [bairros]);
  useEffect(() => {
    const digitos = cep.replace(/\D/g, '');
    if (digitos.length !== 8) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const resultado = await consultarCep(digitos, controller.signal);
      if (!resultado) { setErroCep('CEP não encontrado. Confira o número digitado.'); return; }
      if (resultado.uf !== 'ES' || !['cariacica', 'vila velha', 'vitoria'].includes(normalizarTextoEndereco(resultado.localidade))) { setErroCep('Atendemos Cariacica, Vila Velha e Vitória (ES).'); return; }
      setErroCep('');
      const encontrado = bairrosAtivos.find((item) => normalizarTextoEndereco(item.nome) === normalizarTextoEndereco(resultado.bairro) && (!item.cidade || normalizarTextoEndereco(item.cidade) === normalizarTextoEndereco(resultado.localidade)));
      if (encontrado) setBairro(encontrado.id);
      if (resultado.logradouro) setEndereco(resultado.logradouro);
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [cep, bairrosAtivos]);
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
      setVerMensagem(false);
      setTroco('');
      setCupomInput('');
      setCupomErro('');
      return;
    }
    return travarRolagem();
  }, [open]);

  /* DES-41a: ao fechar, devolve o foco ao gatilho que abriu (ou a outro gatilho visível). Só age se o foco ficou na gaveta
     ou se perdeu no body; se já foi para outro lugar, não rouba. Sem rolar a página. */
  useEffect(() => {
    if (!open) return;
    const painel = painelRef.current;
    return () => {
      const ativo = document.activeElement;
      if (ativo && ativo !== document.body && !painel?.contains(ativo)) return;
      const visiveis = [...document.querySelectorAll<HTMLElement>('[data-gatilho-carrinho]')].filter((e) => e.getClientRects().length > 0);
      const alvo = visiveis.find((e) => e.dataset.gatilhoCarrinho === gatilhoRef?.current) ?? visiveis[0];
      alvo?.focus({ preventScroll: true });
    };
  }, [open, gatilhoRef]);

  /* DES-41c: Esc fecha a gaveta aberta (a v5 não fecha); o foco volta ao gatilho pelo efeito da DES-41a.
     Não fecha quando (1) a lista de bairros está aberta (o Esc é dela) ou (2) há outro diálogo por cima
     (modal do produto, folha "em breve": `role="dialog"` com `aria-modal`), que fecha sozinho com o mesmo Esc.
     Dentro de um campo de texto o Esc segue fechando a gaveta. Ouvinte na CAPTURA do window: roda antes do Esc do modal
     (ouvinte no document); na bolha, o React já teria tirado o modal do DOM (microtarefas entre ouvintes) e a gaveta fecharia junto. */
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const listaAbertaRef = useRef(listaAberta);
  listaAbertaRef.current = listaAberta;
  useEffect(() => {
    if (!open) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      if (listaAbertaRef.current || (e.target instanceof Element && e.target.closest('[role="listbox"]'))) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      onCloseRef.current();
    };
    window.addEventListener('keydown', aoTeclar, true);
    return () => window.removeEventListener('keydown', aoTeclar, true);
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

  /* Erros de cada campo do passo de entrega (textos da v5). */
  const erros = {
    nome: !nome.trim() ? 'Diga como devemos chamar você.' : '',
    bairro: modo === 'delivery' && !bairro ? 'Escolha o bairro da entrega.' : '',
    endereco: modo === 'delivery' && !endereco.trim() ? 'Informe rua, número e complemento.' : '',
  };
  const mostraErro = (k: keyof typeof erros) => ((tentou || tocados[k]) && erros[k]) || '';
  useEffect(() => { setTentou(false); }, [step]);
  /* Cada passo começa do topo, com o cabeçalho inteiro. */
  useEffect(() => {
    if (rolagemRef.current) rolagemRef.current.scrollTop = 0;
    setRolou(false);
  }, [step, enviado, open]);

  const avancar = () => {
    if (!podeAvancar) {
      setTentou(true);
      /* Leva o foco ao primeiro campo com problema. */
      if (step === 1) {
        const primeiro = ['nome', 'bairro', 'end'].find((id) =>
          (id === 'nome' && erros.nome) || (id === 'bairro' && erros.bairro) || (id === 'end' && erros.endereco));
        const el = primeiro && document.getElementById(primeiro);
        if (el) el.focus();
      }
      return;
    }
    if (step < 2) setStep(step + 1); else setEnviado(true);
  };

  const campoCls = (erro: string | boolean) =>
    `mt-2 w-full rounded-[12px] border bg-surface p-3.5 text-sm text-ink placeholder:text-muted/70 transition-colors focus:outline-none ${
      erro ? 'border-closed focus:border-closed' : 'border-[rgb(var(--c-field))] focus:border-accent focus:ring-2 focus:ring-accent/30'}`;
  const erro = (id: string, texto: string) => (
    <AnimatePresence initial={false}>
      {texto && (
        <motion.p key={id} id={id} role="alert" initial={{ opacity: 0, y: -4, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -4, height: 0 }} transition={parado ? { duration: 0 } : { duration: 0.18 }}
                  className="mt-1.5 overflow-hidden text-xs text-closed">{texto}</motion.p>
      )}
    </AnimatePresence>
  );
  const progressoMinimo = Number(loja.pedidoMinimo) > 0 ? Math.min(1, subtotal / Number(loja.pedidoMinimo)) : 1;
  const itens = carrinho.reduce((s, l) => s + l.qty, 0);

  /* Loja fechada: o pedido sai como agendado, no horário escolhido (padrão: a abertura). */
  const horarios = useMemo(() => (abertura ? horariosAgendamento(abertura) : []), [abertura]);
  const horarioEscolhido = horarios.includes(horario) ? horario : horarios[0];
  const agendamento = useMemo(() =>
    (abertura && horarioEscolhido ? { quando: abertura.quando, horario: horarioEscolhido } : null),
    [abertura, horarioEscolhido]);

  const mensagem = useMemo(() =>
    montarMensagem({ lines: carrinho, totais, cupom, modo, regiao: regiao || null, nome, endereco: [endereco, numero, complemento].filter(Boolean).join(', '), pagamento, troco, cfg: loja, agendamento }),
    [carrinho, totais, cupom, modo, regiao, nome, endereco, numero, complemento, pagamento, troco, loja, agendamento]);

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

  /* "Aplicar" na faixa de promoção: aplica o cupom como se fosse digitado aqui.
     TODO(P3): sem quem chame desde a P1b (a faixa agora só copia o código; a pessoa cola no campo de cupom daqui).
     Remover junto com o pedirCupom do CartProvider na P3. */
  useEffect(() => {
    if (!cupomPedido) return;
    const resultado = validarCupom(cupomPedido, cuponsAtivos, modo);
    if (resultado && resultado.ok) { setCupom(resultado.cupom); setCupomErro(''); }
    pedirCupom(null);
  }, [cupomPedido, cuponsAtivos, modo, pedirCupom]);

  /* Conta para a faixa de promoção qual cupom está valendo. */
  useEffect(() => { informarCupom(cupom ? cupom.codigo : null); }, [cupom, informarCupom]);

  const zap = numeroWhatsApp(loja.whatsapp);
  const pagamentosDisponiveis = PAGAMENTOS.filter((p) =>
    !['dinheiro', 'picpay'].includes(p.id) || status?.aberta === true);
  useEffect(() => {
    if (status?.aberta === false && ['dinheiro', 'picpay'].includes(pagamento)) setPagamento('pix');
  }, [status, pagamento]);
  const pagarOnline = async () => {
    if (infinitePayLoading || !['pix', 'credito'].includes(pagamento)) return;
    const requestPayload = {
      paymentMethod: pagamento,
      mode: modo,
      bairroId: modo === 'delivery' ? bairro : undefined,
      couponCode: cupom?.codigo,
      lines: carrinho.map((line) => ({
        productId: line.productId,
        qty: line.qty,
        choices: line.choices.map(({ groupId, optionId }) => ({ groupId, optionId })),
      })),
    };
    const fingerprint = JSON.stringify({
      mode: requestPayload.mode,
      bairroId: requestPayload.bairroId,
      couponCode: requestPayload.couponCode,
      lines: requestPayload.lines,
    });
    try {
      const previous = sessionStorage.getItem('pcp:infinitepay:attempt');
      const parsed = previous ? JSON.parse(previous) as { fingerprint?: string; requestId?: string } : null;
      infinitePayRequestId.current = parsed?.fingerprint === fingerprint ? parsed.requestId || null : null;
      infinitePayRequestId.current ||= crypto.randomUUID();
      sessionStorage.setItem('pcp:infinitepay:attempt', JSON.stringify({ fingerprint, requestId: infinitePayRequestId.current }));
    } catch {
      infinitePayRequestId.current ||= crypto.randomUUID();
    }
    setInfinitePayError('');
    setInfinitePayLoading(true);
    try {
      const response = await fetch('/api/infinitepay/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ ...requestPayload, requestId: infinitePayRequestId.current }),
      });
      const result = await response.json();
      if (!response.ok || typeof result.checkoutUrl !== 'string') throw new Error(result.error || 'Não foi possível iniciar o pagamento online.');
      window.location.assign(result.checkoutUrl);
    } catch (error) {
      setInfinitePayError(error instanceof Error ? error.message : 'Não foi possível iniciar o pagamento online.');
    } finally {
      setInfinitePayLoading(false);
    }
  };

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
        <header className={`relative z-10 shrink-0 overflow-hidden border-b border-line bg-bg px-5 ${parado ? '' : 'transition-[padding,box-shadow] duration-300'} ${
                  rolou ? 'pb-2.5 shadow-card' : 'pb-4'}`}
                style={{ paddingTop: teclado ? '0.75rem' : `calc(${rolou ? '0.75rem' : '1.25rem'} + env(safe-area-inset-top, 0px))` }}>
          <div aria-hidden="true" className="ember-field pointer-events-none absolute inset-0 opacity-60" />
          <div className="relative min-h-10 pr-14">
            <h2 className={`font-display uppercase tracking-wide text-ink ${parado ? '' : 'transition-[font-size,line-height] duration-300'} ${
                  rolou ? 'text-base leading-10' : 'text-xl leading-10'}`}>
              Seu pedido
              {itens > 0 && <span className="ml-2 align-middle font-cond text-xs tracking-widest text-muted">{itens} {itens === 1 ? 'item' : 'itens'}</span>}
            </h2>
          </div>
          {/* text-sm leading-normal: na v5 o ✕ herda o font: 14px do invólucro do Artifact, que também zera o line-height (PEN-21). */}
          <motion.button type="button" onClick={onClose} aria-label="Fechar carrinho"
                  whileHover={parado ? undefined : { rotate: 90 }}
                  whileTap={parado ? undefined : { scale: 0.9 }}
                  transition={MOLA}
                  style={{ top: teclado ? '0.75rem' : `calc(${rolou ? '0.75rem' : '1.25rem'} + env(safe-area-inset-top, 0px))` }}
                  className={`absolute right-4 z-10 grid h-10 w-10 place-items-center rounded-pill border border-line bg-bg/80 text-sm leading-normal text-muted backdrop-blur hover:text-ink ${parado ? '' : 'transition-[top] duration-300'}`}>✕</motion.button>
          {!enviado && carrinho.length > 0 && (
            <div className="relative">
              <PassosCheckout step={step} setStep={(i) => { setStep(i); setEnviado(false); }} passos={PASSOS} parado={parado} compacto={rolou} />
            </div>
          )}
        </header>

        <div ref={rolagemRef} className="sem-barra min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
          <motion.div key={enviado ? 'pronto' : (carrinho.length ? step : 'vazio')}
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
                <div className="mb-4 px-1 py-1">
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
                    <TrilhoBebidas ofertas={sugestoes} onAdd={(p) => adicionar(montarLinha(p, {}, 1, ''))} parado={parado} />
                  </div>
                )}
              </div>
            )
          )}

          {/* text-sm leading-normal nas raízes de Entrega, Pagamento e Pronto: na v5 o que não tem tamanho
              herda o font: 14px do invólucro do Artifact, que também zera o line-height (PEN-21). */}
          {step === 1 && (
            <div className="space-y-6 p-5 text-sm leading-normal">
              <fieldset>
                <legend className="font-display text-sm uppercase tracking-wider text-ink">Como você quer receber</legend>
                <LayoutGroup id="modo">
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    {([['delivery', 'Entrega', `${loja.entregaMin || 30}–${loja.entregaMax || 60} min`, 'moto'],
                      ['retirada', 'Retirada', `até ${loja.retiradaMax || 30} min`, 'loja']] as const).map(([id, t, s, ic]) => (
                      <label key={id} className={`relative cursor-pointer rounded-[var(--r-md)] border p-4 transition-colors ${
                        modo === id ? 'border-accent' : 'border-[rgb(var(--c-field))] bg-surface hover:border-muted/60'}`}>
                        {modo === id && (
                          <motion.span layoutId="modo-fundo" aria-hidden="true" transition={parado ? { duration: 0 } : MOLA}
                                       className="absolute inset-0 rounded-[var(--r-md)] bg-accent/10" />
                        )}
                        <input type="radio" name="modo" id={`modo-${id}`} value={id}
                               checked={modo === id} onChange={() => { setModo(id); setBairro(''); }} className="sr-only" />
                        <span className="relative flex items-center justify-between">
                          <span className={`grid h-10 w-10 place-items-center rounded-[12px] ${modo === id ? 'bg-accent text-bg' : 'bg-surface2 text-accent'}`}>
                            <Icone nome={ic} />
                          </span>
                          <span className={`grid h-5 w-5 place-items-center rounded-pill border-2 ${modo === id ? 'border-accent bg-accent text-bg' : 'border-line'}`}>
                            {modo === id && <Icone nome="check" size={12} />}
                          </span>
                        </span>
                        <span className="relative mt-3 block font-display text-base uppercase text-ink">{t}</span>
                        <span className="relative mt-0.5 block text-xs text-muted">{s}</span>
                      </label>
                    ))}
                  </div>
                </LayoutGroup>
              </fieldset>

              <div>
                <label htmlFor="nome" className="font-display text-sm uppercase tracking-wider text-ink">Seu nome</label>
                <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} onBlur={() => tocar('nome')}
                       autoComplete="name" placeholder="Como devemos chamar você"
                       aria-invalid={Boolean(mostraErro('nome'))} aria-describedby="erro-nome"
                       className={campoCls(mostraErro('nome'))} />
                {erro('erro-nome', mostraErro('nome'))}
              </div>

              <AnimatePresence initial={false}>
                {modo === 'delivery' && (
                  <motion.div key="entrega" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }} transition={parado ? { duration: 0 } : { duration: 0.25, ease: EASE }}
                              className="space-y-6">
                    <div onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) tocar('bairro'); }}>
                      <label htmlFor="bairro" className="font-display text-sm uppercase tracking-wider text-ink">Bairro</label>
                      <p className="mt-0.5 text-xs text-muted">A taxa é por bairro cadastrado, não por distância.</p>
                      <SeletorBairro id="bairro" value={bairro} onChange={setBairro} grupos={porCidade} onAberto={setListaAberta} parado={parado} />
                      {erro('erro-bairro', mostraErro('bairro'))}
                      <AnimatePresence>
                        {regiao && (
                          <motion.p key={regiao.id} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                                    transition={parado ? { duration: 0 } : undefined}
                                    className="mt-2 inline-flex items-center gap-2 rounded-pill bg-accent/10 px-3 py-1.5 text-xs text-accent">
                            <Icone nome="moto" size={14} /> Entrega em {regiao.nome}: <strong className="tabular-nums">{brl(regiao.taxa)}</strong>
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </div>
                    <div className="space-y-3">
                      <div>
                        <label htmlFor="cep-entrega" className="font-display text-sm uppercase tracking-wider text-ink">CEP</label>
                        <input id="cep-entrega" inputMode="numeric" autoComplete="postal-code" value={cep}
                          onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 8); setCep(d.length > 5 ? `${d.slice(0,5)}-${d.slice(5)}` : d); setErroCep(''); }}
                          placeholder="00000-000" className={campoCls(false)} />
                        {erroCep && <p role="alert" className="mt-1 text-xs text-closed">{erroCep}</p>}
                      </div>
                      {!cep.replace(/\D/g, '') && <button type="button" onClick={() => navigator.geolocation?.getCurrentPosition(async ({coords}) => { try { const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.latitude}&lon=${coords.longitude}&zoom=18&addressdetails=1`); const d = await r.json(); const a = d.address || {}; const cepBruto = String(a.postcode || '').replace(/\D/g, ''); if (cepBruto.length === 8) setCep(`${cepBruto.slice(0,5)}-${cepBruto.slice(5)}`); setEndereco([a.road, a.house_number].filter(Boolean).join(', ')); if (a.suburb) { const b = bairrosAtivos.find((item) => normalizarTextoEndereco(item.nome) === normalizarTextoEndereco(a.suburb)); if (b) setBairro(b.id); } } catch { setErroCep('Não foi possível obter seu endereço.'); } }, () => setErroCep('Permita a localização ou informe o CEP.'))} className="inline-flex items-center gap-2 rounded-pill border border-line px-3 py-2 text-xs text-muted hover:text-accent">◎ Usar minha localização</button>}
                      <div>
                        <label htmlFor="end" className="font-display text-sm uppercase tracking-wider text-ink">Rua</label>
                        <input id="end" value={endereco} onChange={(e) => setEndereco(e.target.value)} onBlur={() => tocar('endereco')} autoComplete="address-line1" placeholder="Rua e logradouro" aria-invalid={Boolean(mostraErro('endereco'))} aria-describedby="erro-end" className={campoCls(mostraErro('endereco'))} />
                        {erro('erro-end', mostraErro('endereco'))}
                      </div>
                      <div className="grid grid-cols-2 gap-3"><div><label htmlFor="numero-entrega" className="font-display text-sm uppercase tracking-wider text-ink">Número</label><input id="numero-entrega" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Nº" className={campoCls(false)} /></div><div><label htmlFor="complemento-entrega" className="font-display text-sm uppercase tracking-wider text-ink">Complemento</label><input id="complemento-entrega" value={complemento} onChange={(e) => setComplemento(e.target.value)} placeholder="Apto, referência" className={campoCls(false)} /></div></div>
                      <MapaEntrega endereco={[endereco, numero, (regiao ? regiao.nome : '')].filter(Boolean).join(', ')} cep={cep} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              {modo === 'retirada' && <MapaEntrega retirada />}
            </div>
          )}

          {/* ── PEDIDO PRONTO (porte da v5; agendado: título e selo da exceção do agendamento) ── */}
          {carrinho.length > 0 && enviado && (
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
                  <button type="button" onClick={() => setVerMensagem((v) => !v)} aria-expanded={verMensagem}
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
                              target="_blank" rel="noopener noreferrer"
                              whileHover={parado ? undefined : { scale: 1.02 }} whileTap={parado ? undefined : { scale: 0.97 }} transition={MOLA}
                              className="brilho-botao relative flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-pill bg-ok py-4 font-display text-sm uppercase tracking-[.1em] text-bg">
                      <Icone nome="zap" size={20} /> Enviar no WhatsApp
                    </motion.a>
                  )}
                  <button type="button" onClick={copiarMensagem}
                          className="w-full rounded-pill border border-accent py-3 font-cond text-sm uppercase tracking-widest text-accent hover:bg-accent/10">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={copiado ? 's' : 'n'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                                   transition={parado ? { duration: 0 } : { duration: 0.15 }} className="inline-block">
                        {copiado ? 'Copiado ✓' : 'Copiar mensagem'}
                      </motion.span>
                    </AnimatePresence>
                  </button>
                  <div className="flex items-center justify-between gap-3">
                    {modo === 'retirada' && <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('Pizzaria Chefe Paulista, Bela Aurora, Cariacica - ES')}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-pill border border-line px-3 py-2 font-cond text-[11px] uppercase tracking-wider text-muted hover:text-accent"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="#4285F4" d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Z"/><circle cx="12" cy="9" r="2.5" fill="#FBBC04"/></svg>Ver rota no Google Maps</a>}
                    <button type="button" onClick={() => setEnviado(false)} className="py-2 font-cond text-xs uppercase tracking-widest text-muted hover:text-ink">← Voltar e editar</button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}

          {step === 2 && !enviado && (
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
                <p className="mt-0.5 text-xs text-muted">Pix e crédito podem ser pagos online pela InfinitePay. As demais formas são finalizadas pelo WhatsApp.</p>
                <LayoutGroup id="pgto">
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    {pagamentosDisponiveis.map((p, i) => (
                      <label key={p.id} className={`relative cursor-pointer rounded-[var(--r-md)] border p-3.5 transition-colors ${
                        i === pagamentosDisponiveis.length - 1 && pagamentosDisponiveis.length % 2 ? 'col-span-2' : ''} ${
                        pagamento === p.id ? 'border-accent' : 'border-[rgb(var(--c-field))] bg-surface hover:border-muted/60'}`}>
                        {pagamento === p.id && (
                          <motion.span layoutId="pgto-fundo" aria-hidden="true" transition={parado ? { duration: 0 } : MOLA}
                                       className="absolute inset-0 rounded-[var(--r-md)] bg-accent/10" />
                        )}
                        <input type="radio" name="pgto" id={`pg-${p.id}`} value={p.id}
                               checked={pagamento === p.id} onChange={() => setPagamento(p.id)} className="sr-only" />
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

              <div className="space-y-2">
                <button type="button" onClick={pagarOnline}
                        disabled={infinitePayLoading || !['pix', 'credito'].includes(pagamento)}
                        className="flex w-full items-center justify-center gap-2 rounded-pill bg-ink py-3.5 font-display text-sm uppercase tracking-wider text-bg transition-opacity disabled:cursor-not-allowed disabled:opacity-50">
                  {infinitePayLoading ? 'Preparando pagamento…' : pagamento === 'pix' ? 'Pagar com InfinitePay · Pix' : pagamento === 'credito' ? 'Pagar com InfinitePay · crédito' : 'Pagar com InfinitePay'}
                </button>
                {['pix', 'credito'].includes(pagamento) ? (
                  <>
                    <p className="text-center text-xs text-muted">Pix ou crédito (Visa, Mastercard, Elo e American Express), até 12x no crédito.</p>
                  </>
                ) : <p className="text-center text-xs text-muted">Débito, dinheiro e PicPay são pagos na entrega, no balcão ou pelo WhatsApp.</p>}
                <p className="text-center text-[11px] leading-relaxed text-muted">Vales Visa (como Flash/Caju) somente como crédito à vista na maquininha, quando aplicável. Não aceitamos Alelo, Pluxee/Sodexo, Ticket, VR, cartões sociais ou de transporte.</p>
                {infinitePayError && <p role="alert" className="text-center text-xs text-closed">{infinitePayError}</p>}
              </div>

              <AnimatePresence initial={false}>
                {pagamento === 'dinheiro' && (
                  <motion.div key="troco" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }} transition={parado ? { duration: 0 } : { duration: 0.22 }} className="overflow-hidden">
                    <label htmlFor="troco" className="font-display text-sm uppercase tracking-wider text-ink">Troco para</label>
                    <input id="troco" value={troco} onChange={(e) => setTroco(e.target.value)} inputMode="decimal" placeholder="R$ 100,00"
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
                      <button type="button" onClick={() => { setCupom(null); setCupomInput(''); }}
                              className="rounded-pill border border-bg/40 px-3 py-1.5 font-cond text-[11px] uppercase tracking-widest hover:bg-bg/10">
                        Remover
                      </button>
                    </motion.div>
                  ) : (
                    <motion.div key="campo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                                transition={parado ? { duration: 0 } : undefined}
                                className="mt-2 flex gap-2">
                      <input id="cupom" value={cupomInput}
                             onChange={(e) => { setCupomInput(e.target.value); setCupomErro(''); }}
                             onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); aplicarCupom(); } }}
                             placeholder={cuponsAtivos[0]?.codigo || 'CUPOM'}
                             aria-invalid={Boolean(cupomErro)} aria-describedby="erro-cupom"
                             className={`${campoCls(cupomErro)} mt-0 min-w-0 flex-1 uppercase`} />
                      <motion.button type="button" onClick={aplicarCupom} whileTap={parado ? undefined : { scale: 0.95 }} transition={MOLA}
                              className="shrink-0 rounded-[12px] border border-accent px-4 font-cond text-sm uppercase tracking-widest text-accent hover:bg-accent/10">
                        Aplicar
                      </motion.button>
                    </motion.div>
                  )}
                </AnimatePresence>
                {erro('erro-cupom', cupomErro)}
              </div>

            </div>
          )}
          </motion.div>
        </div>

        <AnimatePresence initial={false}>
        {carrinho.length > 0 && !teclado && !listaAberta && !enviado && (
          <motion.footer key="rodape" initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}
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
                    {/* No passo Itens ainda não há endereço: a linha da entrega só aparece a partir do passo Entrega (v5, 4243). */}
                    {step > 0 && (
                      <LinhaTotal label={modo === 'delivery' ? `Entrega${regiao ? ` · ${regiao.nome}` : ''}` : 'Retirada'}
                             value={modo === 'retirada' ? '—' : (regiao ? (freteFinal ? <ValorAnimado valor={freteFinal} /> : 'Grátis') : 'a calcular')}
                             tone={modo === 'delivery' && regiao && !freteFinal ? 'ok' : undefined} />
                    )}
                    <LinhaTotal label="Taxa de serviço" value={brl(servico)} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Aviso de loja fechada depois dos itens (v5). Agendável: texto da mudança combinada do
                agendamento; o horário vem de proximaAbertura. No pagamento o aviso fica no bloco do horário. */}
            {status && !status.aberta && step > 0 && !(step === 2 && abertura) && (
              <p className="mt-3 rounded-[var(--r-sm)] border border-line bg-surface2 p-2.5 text-[11px] text-muted">
                {abertura
                  ? `A loja está fechada agora. Seu pedido será agendado para ${quandoAgendado({ quando: abertura.quando, horario: abertura.inicio })}, quando a loja abre.`
                  : `A loja está fechada. ${status.texto} — dá para montar o pedido agora e enviar na abertura.`}
              </p>
            )}

            <motion.button type="button" onClick={avancar}
                    aria-disabled={!podeAvancar}
                    whileTap={parado ? undefined : (podeAvancar ? { scale: 0.97 } : { x: [0, -6, 6, -4, 4, 0] })}
                    transition={podeAvancar ? MOLA : { duration: 0.35 }}
                    className={`relative mt-4 flex w-full items-center justify-center gap-2 overflow-hidden rounded-pill py-4 font-display text-sm uppercase tracking-[.1em] transition-colors ${
                      podeAvancar ? 'brilho-botao bg-accent text-bg' : 'bg-surface2 text-muted'}`}>
              {step === 0 ? (falta > 0 ? `Faltam ${brl(falta)}` : 'Continuar')
                : step === 1 ? 'Ir para o pagamento'
                : (agendamento ? 'Fechar pedido agendado' : 'Fechar pedido')}
              {podeAvancar && (
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </motion.button>
          </motion.footer>
        )}
        </AnimatePresence>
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
