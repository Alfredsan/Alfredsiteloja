/* Cliente do checkout online (Onda 1, contrato §6).
   O navegador conhece apenas `POST /api/checkout`: nada de SDK, provedor,
   token ou cálculo de preço. O corpo leva somente IDs, quantidades e seleções;
   preços, frete, taxa e total ficam no servidor. A interface visível do
   pagamento nasce desligada (o componente PagamentoOnline só aparece com
   `habilitado`), e o WhatsApp continua sendo o caminho padrão. */
import type { Cupom, LinhaCarrinho, Modo } from '@/types/cardapio';

export interface PedidoCheckout {
  itens: Array<{ produtoId: string; quantidade: number; selecoes: Array<{ grupoId: string; opcaoId: string }> }>;
  modalidade: 'delivery' | 'retirada';
  bairroId: string | null;
  cupom: string | null;
  agendamento: string | null; // ISO 8601
  cliente: { nome: string };
  entrega: { endereco: string } | null;
}

export type ResultadoCheckout =
  | { ok: true; pedidoId: string; status: 'aguardando_pagamento'; redirectUrl: string }
  | { ok: false; codigo: string; mensagem: string };

export type EstadoCheckout = 'idle' | 'processando' | 'redirecionando' | 'erro' | 'indisponivel';

export type ValidacaoCheckout = { ok: true } | { ok: false; codigo: string; mensagem: string };

/** Resposta mínima que o cliente precisa ler (permite `fetch` falso nos testes). */
export interface RespostaHttpCheckout {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export type FetchCheckout = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<RespostaHttpCheckout>;

const MENSAGENS: Record<string, string> = {
  CHECKOUT_DESATIVADO: 'Pagamento online indisponível no momento.',
  PROVEDOR_NAO_CONFIGURADO: 'Pagamento online indisponível no momento.',
  COTACAO_INDISPONIVEL: 'Não consegui calcular o pedido agora. Tente de novo em instantes.',
  CHECKOUT_INDISPONIVEL: 'Não consegui abrir o pagamento agora. Tente de novo ou peça pelo WhatsApp.',
  COTACAO_BLOQUEADA: 'Não consegui calcular o pedido agora. Fale com a loja pelo WhatsApp.',
  FALHA_NO_PROVEDOR: 'Não consegui abrir o pagamento. Tente de novo ou peça pelo WhatsApp.',
  ENTRADA_INVALIDA: 'Confira os dados do pedido e tente de novo.',
  CORPO_MUITO_GRANDE: 'O pedido ficou grande demais para o pagamento online.',
  LIMITE: 'Muitas tentativas. Aguarde um instante e tente de novo.',
  PEDIDO_MINIMO: 'O pedido ainda não atingiu o mínimo da loja.',
  LOJA_FECHADA: 'A loja está fechada para este pedido.',
  MODALIDADE_INDISPONIVEL: 'Esta forma de receber não está disponível agora.',
  BAIRRO_INVALIDO: 'O bairro escolhido não está atendendo.',
  CUPOM_INVALIDO: 'Este cupom não vale para o pedido.',
  PRODUTO_ESGOTADO: 'Um dos itens esgotou. Revise o carrinho.',
  PRODUTO_INEXISTENTE: 'Um dos itens não está mais no cardápio.',
  RESPOSTA_INVALIDA: 'O servidor devolveu uma resposta inesperada.',
  FALHA_DE_REDE: 'Não consegui falar com o servidor. Confira a conexão e tente de novo.',
  SEM_REDE: 'Não consegui falar com o servidor. Confira a conexão e tente de novo.',
  FALHA_CHECKOUT: 'Não consegui iniciar o pagamento online. Tente de novo ou peça pelo WhatsApp.',
};

export function mensagemDoErro(codigo: string, mensagem?: unknown): string {
  if (!codigo) return MENSAGENS.FALHA_CHECKOUT;
  const propria = MENSAGENS[codigo];
  if (propria) return propria;
  if (typeof mensagem === 'string' && mensagem.trim()) return mensagem.trim().slice(0, 200);
  return MENSAGENS.FALHA_CHECKOUT;
}

/** Só HTTPs e endereço absoluto podem redirecionar o navegador. */
export function validarUrlRedirecionamento(valor: unknown): string | null {
  if (typeof valor !== 'string' || !valor.trim()) return null;
  try {
    const url = new URL(valor.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Monta o corpo do contrato a partir do carrinho — sem preços nem totais. */
export function montarPedidoCheckout(args: {
  linhas: LinhaCarrinho[];
  modalidade: Modo;
  bairroId?: string | null;
  cupom?: string | Cupom | null;
  agendamento?: string | null;
  nome: string;
  endereco?: string | null;
}): PedidoCheckout {
  const codigoCupom = typeof args.cupom === 'string' ? args.cupom : args.cupom?.codigo ?? null;
  return {
    itens: args.linhas.map((l) => ({
      produtoId: l.productId,
      quantidade: l.qty,
      selecoes: (l.choices || []).map((c) => ({ grupoId: c.groupId, opcaoId: c.optionId })),
    })),
    modalidade: args.modalidade,
    bairroId: args.modalidade === 'delivery' ? (args.bairroId || null) : null,
    cupom: codigoCupom ? String(codigoCupom).trim().slice(0, 40) || null : null,
    agendamento: args.agendamento || null,
    cliente: { nome: String(args.nome || '').trim().slice(0, 120) },
    entrega: args.modalidade === 'delivery' ? { endereco: String(args.endereco || '').trim().slice(0, 300) } : null,
  };
}

const AGENDAMENTO_VALIDO = (valor: unknown): boolean =>
  typeof valor === 'string' && valor.trim().length > 0 && !Number.isNaN(Date.parse(valor));

/** Regras locais antes de chamar a rota: itens, entrega, nome e loja fechada
 *  (só pedido agendado). Não substitui a cotação do servidor. */
export function validarPedidoCheckout(
  pedido: PedidoCheckout,
  opcoes: { lojaAberta?: boolean } = {},
): ValidacaoCheckout {
  if (!Array.isArray(pedido.itens) || pedido.itens.length < 1 || pedido.itens.length > 30) {
    return { ok: false, codigo: 'ENTRADA_INVALIDA', mensagem: MENSAGENS.ENTRADA_INVALIDA };
  }
  const itensValidos = pedido.itens.every((i) =>
    Boolean(i && typeof i.produtoId === 'string' && i.produtoId.trim()) &&
    Number.isInteger(i.quantidade) && i.quantidade >= 1 && i.quantidade <= 20 &&
    Array.isArray(i.selecoes));
  if (!itensValidos) return { ok: false, codigo: 'ENTRADA_INVALIDA', mensagem: MENSAGENS.ENTRADA_INVALIDA };
  if (pedido.cliente.nome.trim().length < 2) {
    return { ok: false, codigo: 'ENTRADA_INVALIDA', mensagem: 'Diga como devemos chamar você.' };
  }
  if (pedido.modalidade === 'delivery') {
    if (!pedido.bairroId) return { ok: false, codigo: 'BAIRRO_INVALIDO', mensagem: 'Escolha o bairro da entrega.' };
    if (!pedido.entrega || pedido.entrega.endereco.trim().length < 5) {
      return { ok: false, codigo: 'ENTRADA_INVALIDA', mensagem: 'Informe rua, número e complemento.' };
    }
  }
  if (opcoes.lojaAberta === false && !AGENDAMENTO_VALIDO(pedido.agendamento)) {
    return { ok: false, codigo: 'LOJA_FECHADA', mensagem: MENSAGENS.LOJA_FECHADA };
  }
  if (pedido.agendamento !== null && !AGENDAMENTO_VALIDO(pedido.agendamento)) {
    return { ok: false, codigo: 'AGENDAMENTO_INVALIDO', mensagem: 'Escolha um horário válido para o pedido.' };
  }
  return { ok: true };
}

/** Chama somente `POST /api/checkout` e valida a resposta antes de devolver. */
export async function iniciarCheckout(
  pedido: PedidoCheckout,
  opcoes: { fetchImpl?: FetchCheckout; lojaAberta?: boolean } = {},
): Promise<ResultadoCheckout> {
  const validacao = validarPedidoCheckout(pedido, { lojaAberta: opcoes.lojaAberta });
  if (!validacao.ok) return validacao;

  const executar: FetchCheckout = opcoes.fetchImpl ?? ((url, init) => fetch(url, init));

  let resposta: RespostaHttpCheckout;
  try {
    resposta = await executar('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(pedido),
    });
  } catch {
    return { ok: false, codigo: 'FALHA_DE_REDE', mensagem: MENSAGENS.FALHA_DE_REDE };
  }

  let corpo: unknown = null;
  try {
    corpo = await resposta.json();
  } catch {
    corpo = null;
  }
  const dados = corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? (corpo as Record<string, unknown>) : null;

  if (!resposta.ok || !dados || dados.ok !== true) {
    const codigo = typeof dados?.codigo === 'string' && dados.codigo ? dados.codigo : 'FALHA_CHECKOUT';
    return { ok: false, codigo, mensagem: mensagemDoErro(codigo, dados?.mensagem) };
  }

  const pedidoId = dados.pedidoId;
  const url = validarUrlRedirecionamento(dados.redirectUrl);
  if (typeof pedidoId !== 'string' || !pedidoId || !url || dados.status !== 'aguardando_pagamento') {
    return { ok: false, codigo: 'RESPOSTA_INVALIDA', mensagem: MENSAGENS.RESPOSTA_INVALIDA };
  }

  return { ok: true, pedidoId, status: 'aguardando_pagamento', redirectUrl: url };
}

/** Redirecionamento externo (não abre janela em branco). Devolve `false` se o
 *  endereço não for HTTPs ou se não houver navegador. */
export function redirecionarParaCheckout(url: string): boolean {
  const destino = validarUrlRedirecionamento(url);
  if (!destino || typeof window === 'undefined' || !window.location?.assign) return false;
  window.location.assign(destino);
  return true;
}
