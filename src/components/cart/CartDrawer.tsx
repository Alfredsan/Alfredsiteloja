'use client';

import { useEffect, useRef, useState, useMemo, type RefObject } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import type { Loja, Bairro, Cupom, Category, LinhaCarrinho } from '@/types/cardapio';
import { useCart } from './CartProvider';
import { statusLoja, proximaAbertura, horariosAgendamento, type Abertura } from '@/lib/hours';
import {
  calcularTotais, validarCupom, montarMensagem, numeroWhatsApp, meiosPagamentoDisponiveis, corrigirPagamento,
} from '@/lib/checkout';
import { montarPedidoCheckout, iniciarCheckout, redirecionarParaCheckout, type EstadoCheckout } from '@/lib/checkoutClient';
import { consultarDisponibilidade } from '@/lib/checkoutDisponibilidade';
import { isoDoAgendamento } from '@/lib/agendamentoIso';
import { montarEndereco } from '@/lib/mapa/geo';
import type { RetornoPagamento as TipoRetornoPagamento } from '@/lib/checkoutRetorno';
import { montarLinha } from '@/lib/pricing';
import { sugerirBebidas } from '@/lib/sugestoes';
import { travarRolagem } from '@/lib/rolagem';
import { useCuponsUsados, marcarCupomUsado } from '@/lib/local/cupons';
import { registrarPedidoLocal } from '@/lib/local/perfil';
import { PassosCheckout } from './PassosCheckout';
import { PassoItens } from './PassoItens';
import { PassoEntrega } from './PassoEntrega';
import { PassoPagamento } from './PassoPagamento';
import { PedidoPronto } from './PedidoPronto';
import { RetornoPagamento } from './RetornoPagamento';
import { RodapeCarrinho } from './RodapeCarrinho';

export type GatilhoCarrinho = 'cabecalho' | 'flutuante';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Retorno do Mercado Pago (Onda 2): a gaveta abre como sheet de resultado. */
  retorno?: TipoRetornoPagamento | null;
  /** Chamado quando o resultado do retorno sai da tela (fechar ou tentar de novo). */
  aoConsumirRetorno?: () => void;
  gatilhoRef?: RefObject<GatilhoCarrinho>;
  /** DES-41b: verdadeiro quando o gatilho foi acionado pelo teclado; a gaveta consome o valor ao abrir. */
  tecladoRef?: RefObject<boolean>;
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

/* Curvas e molas copiadas da v5 (EASE, MOLA, MOLA_MACIA e PAINEL). O conteúdo
   de cada passo mora em componentes próprios (PassoItens, PassoEntrega,
   PassoPagamento, PedidoPronto e RodapeCarrinho); aqui fica só o estado, os
   efeitos de foco/Esc/rolagem e a composição da gaveta. */
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const MOLA_MACIA = { type: 'spring', stiffness: 220, damping: 28 } as const;
const PAINEL = { type: 'spring', stiffness: 320, damping: 34 } as const;

export function CartDrawer({ open, onClose, retorno = null, aoConsumirRetorno, gatilhoRef, tecladoRef, loja, bairros, cupons, menu }: CartDrawerProps) {
  const { carrinho, adicionar, alterarQuantidade, remover, restaurar, cupomPedido, pedirCupom, informarCupom } = useCart();
  const cuponsUsados = useCuponsUsados();
  const [step, setStep] = useState(0);
  const [modo, setModo] = useState<'delivery' | 'retirada'>('delivery');
  const [bairro, setBairro] = useState('');
  const [nome, setNome] = useState('');
  const [endereco, setEndereco] = useState('');
  /* Entrega por CEP (Onda 2): cep, número e complemento somam ao endereço final. */
  const [cep, setCep] = useState('');
  const [numero, setNumero] = useState('');
  const [complemento, setComplemento] = useState('');
  const [manual, setManual] = useState(false);
  /* Checkout online (Onda 2, contrato §6): estados do PagamentoOnline. */
  const [estadoCheckout, setEstadoCheckout] = useState<EstadoCheckout>('idle');
  const [erroCheckout, setErroCheckout] = useState<string | null>(null);
  const [pagamentoOnlineDisponivel, setPagamentoOnlineDisponivel] = useState(false);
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
  const [verMensagem, setVerMensagem] = useState(false);
  /* Lista de bairros aberta: o rodapé sai, senão cobriria a parte de baixo da lista (v5). */
  const [listaAberta, setListaAberta] = useState(false);
  /* Campos que a pessoa já visitou: o erro só aparece depois de sair dele,
     ou quando ela tenta avançar sem preencher (v5). */
  const [tocados, setTocados] = useState<Record<string, boolean>>({});
  const [tentou, setTentou] = useState(false);
  const tocar = (k: string) => setTocados((t) => (t[k] ? t : { ...t, [k]: true }));
  /* "Desfazer" ao remover um item: guarda a linha e a posição original por 5 segundos. */
  const [desfazer, setDesfazer] = useState<{ linha: LinhaCarrinho; indice: number } | null>(null);
  const desfazerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      setVerMensagem(false);
      setTroco('');
      setCupomInput('');
      setCupomErro('');
      setDesfazer(null);
      setEstadoCheckout('idle');
      setErroCheckout(null);
      setPagamentoOnlineDisponivel(false);
      if (desfazerTimer.current) { clearTimeout(desfazerTimer.current); desfazerTimer.current = null; }
      return;
    }
    return travarRolagem();
  }, [open]);

  useEffect(() => () => { if (desfazerTimer.current) clearTimeout(desfazerTimer.current); }, []);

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

  /* DES-41b: aberta pelo teclado (Enter ou Espaço no gatilho), o foco entra na gaveta: vai para o próprio painel "Seu pedido"
     (`tabIndex={-1}`: recebe foco só por código, não vira parada do Tab), e o Tab seguinte cai no ✕. Pelo mouse ou toque, o foco
     fica onde estava. Sem rolar a página. Ao fechar, a DES-41a devolve o foco ao gatilho (o painel está dentro da gaveta). */
  useEffect(() => {
    if (!open || !tecladoRef?.current) return;
    tecladoRef.current = false;
    painelRef.current?.focus({ preventScroll: true });
  }, [open, tecladoRef]);

  /* DES-41c: Esc fecha a gaveta aberta (a v5 não fecha); o foco volta ao gatilho pelo efeito da DES-41a.
     Não fecha quando (1) a lista de bairros está aberta (o Esc é dela) ou (2) há outro diálogo por cima
     (modal do produto, folha "em breve": `role="dialog"` com `aria-modal`), que fecha sozinho com o mesmo Esc.
     Ouvinte na CAPTURA do window: roda antes do Esc do modal (ouvinte no document); na bolha, o React já teria
     tirado o modal do DOM (microtarefas entre ouvintes) e a gaveta fecharia junto. */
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

  /* O servidor decide se o pagamento online aparece: o bloco só é oferecido
     quando GET /api/checkout/disponibilidade devolve habilitado = true. */
  useEffect(() => {
    if (!open || step !== 2) return;
    let vivo = true;
    setPagamentoOnlineDisponivel(false);
    consultarDisponibilidade().then((ok) => { if (vivo) setPagamentoOnlineDisponivel(ok); });
    return () => { vivo = false; };
  }, [open, step]);
  const totais = useMemo(() =>
    calcularTotais({ lines: carrinho, modo, regiao: regiao || null, cupom, cfg: loja }),
    [carrinho, modo, regiao, cupom, loja]);
  const { subtotal, falta, total } = totais;

  /* Mínimo (005a-1): abaixo de R$ 15,00 o botão de avançar não libera, em nenhum passo. */
  const sugestoes = useMemo(() => sugerirBebidas(menu, carrinho), [menu, carrinho]);

  const podeAvancar = step === 0 ? carrinho.length > 0 && falta <= 0
    : step === 1 ? Boolean(nome.trim()) && (modo === 'retirada' || (bairro && endereco.trim() && numero.trim())) && falta <= 0
    : falta <= 0;

  /* Erros de cada campo do passo de entrega (usados aqui só para levar o foco ao primeiro campo com problema). */
  const erros = {
    nome: !nome.trim() ? 'Diga como devemos chamar você.' : '',
    bairro: modo === 'delivery' && !bairro ? 'Escolha o bairro da entrega.' : '',
    endereco: modo === 'delivery' && !endereco.trim() ? 'Informe a rua.' : '',
    numero: modo === 'delivery' && !numero.trim() ? 'Informe o número (ou S/N).' : '',
  };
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
        const primeiro = erros.nome ? 'nome'
          : modo === 'delivery' && erros.bairro && !manual ? 'cep'
          : modo === 'delivery' && erros.bairro && manual ? 'bairro'
          : erros.endereco ? 'end'
          : erros.numero ? 'num'
          : null;
        const el = primeiro && document.getElementById(primeiro);
        if (el) el.focus();
      }
      return;
    }
    if (step < 2) setStep(step + 1); else setEnviado(true);
  };

  const progressoMinimo = Number(loja.pedidoMinimo) > 0 ? Math.min(1, subtotal / Number(loja.pedidoMinimo)) : 1;
  const itens = carrinho.reduce((s, l) => s + l.qty, 0);

  /* Loja fechada: o pedido sai como agendado, no horário escolhido (padrão: a abertura). */
  const horarios = useMemo(() => (abertura ? horariosAgendamento(abertura) : []), [abertura]);
  const horarioEscolhido = horarios.includes(horario) ? horario : horarios[0];
  const agendamento = useMemo(() =>
    (abertura && horarioEscolhido ? { quando: abertura.quando, horario: horarioEscolhido } : null),
    [abertura, horarioEscolhido]);

  /* Loja fechada: só PIX, crédito e débito (lojaAberta fica true enquanto o status ainda não foi medido). */
  const lojaAberta = status ? status.aberta : true;
  const pagamentosDisponiveis = useMemo(() => meiosPagamentoDisponiveis(lojaAberta), [lojaAberta]);
  useEffect(() => {
    if (lojaAberta === false) setPagamento((atual) => corrigirPagamento(atual, false));
  }, [lojaAberta]);

  /* Endereço de entrega em uma linha (rua + número + complemento), como a v5
     monta para a mensagem do WhatsApp e para o corpo do checkout online. */
  const enderecoCompleto = useMemo(() => montarEndereco(endereco, numero, complemento), [endereco, numero, complemento]);

  const mensagem = useMemo(() =>
    montarMensagem({ lines: carrinho, totais, cupom, modo, regiao: regiao || null, nome, endereco: enderecoCompleto, pagamento, troco, cfg: loja, agendamento }),
    [carrinho, totais, cupom, modo, regiao, nome, enderecoCompleto, pagamento, troco, loja, agendamento]);

  const copiarMensagem = () => {
    navigator.clipboard.writeText(mensagem)
      .then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2500); })
      .catch(() => {});
  };

  const aplicarCupom = () => {
    const resultado = validarCupom(cupomInput, cuponsAtivos, modo, cuponsUsados);
    if (!resultado) { setCupomErro(''); setCupom(null); return; }
    if (resultado.ok) { setCupom(resultado.cupom); setCupomErro(''); }
    else { setCupomErro(resultado.erro); if (resultado.limpar) setCupom(null); }
  };

  const removerCupom = () => { setCupom(null); setCupomInput(''); setCupomErro(''); };

  /* "Aplicar" na faixa de promoção: aplica o cupom como se fosse digitado aqui.
     TODO(P3): sem quem chame desde a P1b (a faixa agora só copia o código; a pessoa cola no campo de cupom daqui).
     Remover junto com o pedirCupom do CartProvider na P3. */
  useEffect(() => {
    if (!cupomPedido) return;
    const resultado = validarCupom(cupomPedido, cuponsAtivos, modo, cuponsUsados);
    if (resultado && resultado.ok) { setCupom(resultado.cupom); setCupomErro(''); }
    pedirCupom(null);
  }, [cupomPedido, cuponsAtivos, modo, pedirCupom, cuponsUsados]);

  /* Conta para a faixa de promoção qual cupom está valendo. */
  useEffect(() => { informarCupom(cupom ? cupom.codigo : null); }, [cupom, informarCupom]);

  const removerComDesfazer = (linha: LinhaCarrinho, indice: number) => {
    if (!linha.uid) return;
    if (desfazerTimer.current) clearTimeout(desfazerTimer.current);
    remover(linha.uid);
    setDesfazer({ linha, indice });
    desfazerTimer.current = setTimeout(() => setDesfazer(null), 5000);
  };

  const desfazerRemocao = () => {
    if (!desfazer) return;
    restaurar(desfazer.linha, desfazer.indice);
    if (desfazerTimer.current) clearTimeout(desfazerTimer.current);
    desfazerTimer.current = null;
    setDesfazer(null);
  };

  /* Fim do pedido por WhatsApp: guarda no histórico local (só neste dispositivo)
     e marca o cupom de uso único assim que o pedido é enviado. */
  const finalizarWhatsApp = () => {
    registrarPedidoLocal({ linhas: carrinho, total, modo, cupom: cupom?.codigo ?? null, pagamento, chave: mensagem });
    if (cupom && (cupom as Cupom & { usoUnico?: boolean }).usoUnico !== false) marcarCupomUsado(cupom.codigo);
  };

  /* Pagamento online (Onda 2, contrato §6): só IDs, quantidades e seleções no
     corpo; preços e totais ficam no servidor. O cupom de uso único é marcado
     assim que o pagamento começa. Sucesso = redirecionamento externo HTTPS. */
  const pagarOnline = async () => {
    if (estadoCheckout === 'processando' || estadoCheckout === 'redirecionando') return;
    if (carrinho.length === 0) return;
    setEstadoCheckout('processando');
    setErroCheckout(null);
    if (cupom && (cupom as Cupom & { usoUnico?: boolean }).usoUnico !== false) marcarCupomUsado(cupom.codigo);
    const pedido = montarPedidoCheckout({
      linhas: carrinho,
      modalidade: modo,
      bairroId: modo === 'delivery' ? bairro : null,
      cupom,
      agendamento: isoDoAgendamento(agendamento, loja.fuso),
      nome,
      endereco: modo === 'delivery' ? enderecoCompleto : null,
    });
    const resultado = await iniciarCheckout(pedido, { lojaAberta });
    if (resultado.ok) {
      setEstadoCheckout('redirecionando');
      redirecionarParaCheckout(resultado.redirectUrl);
      return;
    }
    setErroCheckout(resultado.mensagem);
    setEstadoCheckout(
      ['CHECKOUT_DESATIVADO', 'PROVEDOR_NAO_CONFIGURADO', 'CHECKOUT_INDISPONIVEL'].includes(resultado.codigo)
        ? 'indisponivel' : 'erro',
    );
  };

  const zap = numeroWhatsApp(loja.whatsapp);

  return (
    <>
      <motion.div onClick={onClose} aria-hidden="true"
           initial={false}
           animate={{ opacity: open ? 1 : 0 }}
           transition={parado ? { duration: 0 } : { duration: 0.25 }}
           className={`fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] ${open ? '' : 'pointer-events-none'}`} />
      <motion.aside ref={painelRef} aria-label="Seu pedido" aria-hidden={!open}
             inert={!open} tabIndex={-1}
             initial={false}
             animate={{ x: open ? '0%' : '105%' }}
             transition={parado ? { duration: 0 } : PAINEL}
             style={teclado ? { top: teclado.topo, bottom: 'auto', height: teclado.altura } : undefined}
             className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-line bg-bg shadow-card focus:outline-none">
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
          {!retorno && !enviado && carrinho.length > 0 && (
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
            {!retorno && step === 0 && (
              <PassoItens
                carrinho={carrinho}
                loja={loja}
                parado={parado}
                progressoMinimo={progressoMinimo}
                falta={falta}
                sugestoes={sugestoes}
                onFechar={onClose}
                onQty={alterarQuantidade}
                onRemover={removerComDesfazer}
                onAddBebida={(p) => adicionar(montarLinha(p, {}, 1, ''))}
              />
            )}

            {/* text-sm leading-normal nas raízes de Entrega, Pagamento e Pronto: na v5 o que não tem tamanho
                herda o font: 14px do invólucro do Artifact, que também zera o line-height (PEN-21). */}
            {!retorno && step === 1 && (
              <PassoEntrega
                loja={loja}
                bairros={bairrosAtivos}
                modo={modo}
                onChangeModo={(m) => { setModo(m); setBairro(''); }}
                nome={nome}
                setNome={setNome}
                cep={cep}
                setCep={setCep}
                endereco={endereco}
                setEndereco={setEndereco}
                numero={numero}
                setNumero={setNumero}
                complemento={complemento}
                setComplemento={setComplemento}
                manual={manual}
                setManual={setManual}
                bairro={bairro}
                setBairro={setBairro}
                regiao={regiao || undefined}
                porCidade={porCidade}
                onListaAberta={setListaAberta}
                parado={parado}
                tentou={tentou}
                tocados={tocados}
                tocar={tocar}
              />
            )}

            {retorno && !enviado && (
              <RetornoPagamento
                parado={parado}
                retorno={retorno}
                zap={zap}
                onFechar={onClose}
                onTentarNovamente={() => { aoConsumirRetorno?.(); setEnviado(false); setStep(2); }}
              />
            )}

            {!retorno && carrinho.length > 0 && enviado && (
              <PedidoPronto
                parado={parado}
                agendamento={agendamento}
                modo={modo}
                status={status}
                itens={itens}
                total={total}
                mensagem={mensagem}
                verMensagem={verMensagem}
                onVerMensagem={setVerMensagem}
                zap={zap}
                copiado={copiado}
                onCopiar={copiarMensagem}
                onEnviarWhatsApp={finalizarWhatsApp}
                onVoltarEditar={() => setEnviado(false)}
              />
            )}

            {!retorno && step === 2 && !enviado && (
              <PassoPagamento
                modo={modo}
                abertura={abertura}
                status={status}
                horarios={horarios}
                horarioEscolhido={horarioEscolhido || ''}
                onHorario={setHorario}
                pagamentos={pagamentosDisponiveis}
                pagamento={pagamento}
                onPagamento={setPagamento}
                troco={troco}
                onTroco={setTroco}
                cuponsAtivos={cuponsAtivos}
                cupomInput={cupomInput}
                onCupomInput={(v) => { setCupomInput(v); setCupomErro(''); }}
                cupomErro={cupomErro}
                cupom={cupom}
                onAplicarCupom={aplicarCupom}
                onRemoverCupom={removerCupom}
                parado={parado}
                pagamentoOnline={{ disponivel: pagamentoOnlineDisponivel, estado: estadoCheckout, erro: erroCheckout }}
                onPagarOnline={pagarOnline}
                onFinalizarWhatsApp={avancar}
              />
            )}
          </motion.div>
        </div>

        {/* Aviso de "Desfazer" depois de remover um item (referência: 5 segundos, na posição original). */}
        <AnimatePresence>
          {desfazer && (
            <motion.div key="desfazer" role="status"
                        initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }}
                        transition={parado ? { duration: 0 } : MOLA_MACIA}
                        className="z-20 mx-4 mb-3 flex shrink-0 items-center justify-between gap-3 rounded-pill border border-line bg-surface2 py-2 pl-4 pr-2 shadow-card">
              <span className="min-w-0 truncate text-sm text-ink">{desfazer.linha.title} removido</span>
              <button type="button" onClick={desfazerRemocao}
                      className="shrink-0 rounded-pill bg-accent px-4 py-2 font-cond text-xs uppercase tracking-widest text-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                Desfazer
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
        {!retorno && carrinho.length > 0 && !teclado && !listaAberta && !enviado && (
          <RodapeCarrinho
            key="rodape"
            ocultarCta={Boolean(pagamentoOnlineDisponivel) && step === 2}
            parado={parado}
            step={step}
            modo={modo}
            resumoAberto={resumoAberto}
            onToggleResumo={() => setResumoAberto((v) => !v)}
            totais={totais}
            cupom={cupom}
            regiao={regiao || undefined}
            status={status}
            abertura={abertura}
            agendamento={agendamento}
            podeAvancar={Boolean(podeAvancar)}
            onAvancar={avancar}
            loja={loja}
          />
        )}
        </AnimatePresence>
      </motion.aside>
    </>
  );
}
