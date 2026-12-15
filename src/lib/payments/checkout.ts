// POST /api/checkout — orquestração no servidor (contrato onda1/01 seção 3).
// Fluxo por interfaces injetáveis; nenhum preço vindo do cliente é usado.
// A flag PAGAMENTO_ONLINE_HABILITADO só liga com o valor exato 'true' e é
// conferida antes de qualquer leitura externa (banco/provedor).

import { randomUUID } from 'node:crypto';
import { erroApi, tamanhoBytes, type EnvelopeErro } from '@/lib/server/http';
import {
  ErroCotacaoBloqueada,
  ErroCotacaoIndisponivel,
  type CobrancaServidor,
  type CotacaoGateway,
  type PedidoCheckoutValidado,
  type PedidoRepository,
  type ProvedorPagamento,
} from '@/lib/payments/tipos';

export const LIMITE_CORPO_CHECKOUT_BYTES = 64 * 1024;
const TAXA_SERVICO_ESPERADA_CENTAVOS = 99;

export interface EntradaCheckout {
  method: string;
  rawBody: string;
  env?: Record<string, string | undefined>;
  cotacao?: CotacaoGateway;
  repositorio?: PedidoRepository;
  provedor?: ProvedorPagamento;
  gerarId?: () => string;
}

export type SaidaCheckout =
  | { status: 200; json: { ok: true; pedidoId: string; status: 'aguardando_pagamento'; redirectUrl: string } }
  | { status: number; json: EnvelopeErro };

const CAMPOS_TOPO = new Set([
  'itens',
  'modalidade',
  'bairroId',
  'cupom',
  'agendamento',
  'cliente',
  'entrega',
]);
const CAMPOS_ITEM = new Set(['produtoId', 'quantidade', 'selecoes']);
const CAMPOS_SELECAO = new Set(['grupoId', 'opcaoId']);

export const CODIGOS_COTACAO_CLIENTE: Record<string, string> = {
  PEDIDO_MINIMO: 'Pedido abaixo do valor mínimo.',
  PRODUTO_ESGOTADO: 'Produto esgotado no momento.',
  OPCAO_ESGOTADA: 'Opção esgotada no momento.',
  PRODUTO_INEXISTENTE: 'Produto não encontrado.',
  GRUPO_INVALIDO: 'Grupo de opções inválido.',
  OPCAO_INEXISTENTE: 'Opção não encontrada.',
  CATEGORIAS_MISTURADAS: 'Combinação de categorias inválida.',
  SABORES_ACIMA_DO_LIMITE: 'Quantidade de sabores acima do limite.',
  SELECAO_INVALIDA: 'Seleção inválida.',
  OPCAO_REPETIDA: 'Opção repetida.',
  ITENS_DEMAIS: 'Itens demais no pedido.',
  QUANTIDADE_INVALIDA: 'Quantidade inválida.',
  SELECOES_DEMAIS: 'Seleções demais no item.',
  BAIRRO_INVALIDO: 'Bairro inválido.',
  MODALIDADE_INDISPONIVEL: 'Modalidade indisponível no momento.',
  LOJA_FECHADA: 'Loja fechada no momento.',
  AGENDAMENTO_INVALIDO: 'Agendamento inválido.',
  CUPOM_INVALIDO: 'Cupom inválido.',
  CUPOM_PEDIDO_MINIMO: 'Cupom exige pedido maior.',
  PRECO_AUSENTE: 'Preço indisponível no momento.',
  PRECO_DUPLICADO: 'Preço duplicado no momento.',
};

function textoNaoVazio(valor: unknown, maximo: number): string | null {
  if (typeof valor !== 'string') return null;
  const cortado = valor.trim();
  if (cortado.length === 0 || cortado.length > maximo) return null;
  return cortado;
}

function somenteCampos(objeto: Record<string, unknown>, permitidos: Set<string>): boolean {
  return Object.keys(objeto).every((chave) => permitidos.has(chave));
}

/** Valida o esquema estrito v1; devolve o pedido normalizado ou null (400). */
export function validarPedidoCheckout(corpo: unknown): PedidoCheckoutValidado | null {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return null;
  const entrada = corpo as Record<string, unknown>;
  if (!somenteCampos(entrada, CAMPOS_TOPO)) return null;

  // itens: 1..30, cada um { produtoId, quantidade, selecoes? }
  if (!Array.isArray(entrada.itens) || entrada.itens.length < 1 || entrada.itens.length > 30) {
    return null;
  }
  const itens: PedidoCheckoutValidado['itens'] = [];
  for (const bruto of entrada.itens) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
    const item = bruto as Record<string, unknown>;
    if (!somenteCampos(item, CAMPOS_ITEM)) return null;
    const produtoId = textoNaoVazio(item.produtoId, 80);
    if (!produtoId) return null;
    const quantidade = item.quantidade;
    if (
      typeof quantidade !== 'number' ||
      !Number.isSafeInteger(quantidade) ||
      quantidade < 1 ||
      quantidade > 20
    ) {
      return null;
    }
    const selecoesBrutas = item.selecoes === undefined ? [] : item.selecoes;
    if (!Array.isArray(selecoesBrutas) || selecoesBrutas.length > 50) return null;
    const selecoes: PedidoCheckoutValidado['itens'][number]['selecoes'] = [];
    for (const brutoSelecao of selecoesBrutas) {
      if (!brutoSelecao || typeof brutoSelecao !== 'object' || Array.isArray(brutoSelecao)) {
        return null;
      }
      const selecao = brutoSelecao as Record<string, unknown>;
      if (!somenteCampos(selecao, CAMPOS_SELECAO)) return null;
      const grupoId = textoNaoVazio(selecao.grupoId, 80);
      const opcaoId = textoNaoVazio(selecao.opcaoId, 80);
      if (!grupoId || !opcaoId) return null;
      selecoes.push({ grupoId, opcaoId });
    }
    itens.push({ produtoId, quantidade, selecoes });
  }

  const modalidade = entrada.modalidade;
  if (modalidade !== 'delivery' && modalidade !== 'retirada') return null;

  // bairroId: obrigatório não vazio em delivery; null/ausente permitido em retirada.
  let bairroId: string | null = null;
  if (entrada.bairroId !== undefined && entrada.bairroId !== null) {
    bairroId = textoNaoVazio(entrada.bairroId, 80);
    if (!bairroId) return null;
  }
  if (modalidade === 'delivery' && !bairroId) return null;

  // cupom: opcional, trim, máx. 40; null/'' = sem cupom.
  let cupom: string | null = null;
  if (entrada.cupom !== undefined && entrada.cupom !== null) {
    if (typeof entrada.cupom !== 'string' || entrada.cupom.trim().length > 40) return null;
    const cortado = entrada.cupom.trim();
    cupom = cortado.length > 0 ? cortado : null;
  }

  // agendamento: ISO 8601 com fuso, ou null/ausente.
  let agendamento: string | null = null;
  if (entrada.agendamento !== undefined && entrada.agendamento !== null) {
    if (typeof entrada.agendamento !== 'string') return null;
    const isoComFuso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(
      entrada.agendamento.trim(),
    );
    if (!isoComFuso || Number.isNaN(Date.parse(entrada.agendamento))) return null;
    agendamento = entrada.agendamento.trim();
  }

  // cliente: exatamente { nome }, trim 2..120.
  if (!entrada.cliente || typeof entrada.cliente !== 'object' || Array.isArray(entrada.cliente)) {
    return null;
  }
  const clienteBruto = entrada.cliente as Record<string, unknown>;
  if (!somenteCampos(clienteBruto, new Set(['nome']))) return null;
  const nome = typeof clienteBruto.nome === 'string' ? clienteBruto.nome.trim() : '';
  if (nome.length < 2 || nome.length > 120) return null;

  // entrega: exatamente { endereco } em delivery; null/ausente em retirada.
  let entrega: PedidoCheckoutValidado['entrega'] = null;
  const entregaBruta = entrada.entrega;
  if (modalidade === 'delivery') {
    if (!entregaBruta || typeof entregaBruta !== 'object' || Array.isArray(entregaBruta)) {
      return null;
    }
    const e = entregaBruta as Record<string, unknown>;
    if (!somenteCampos(e, new Set(['endereco']))) return null;
    const endereco = typeof e.endereco === 'string' ? e.endereco.trim() : '';
    if (endereco.length < 5 || endereco.length > 300) return null;
    entrega = { endereco };
  } else if (entregaBruta !== undefined && entregaBruta !== null) {
    return null;
  }

  return {
    itens,
    modalidade,
    bairroId,
    cupom,
    agendamento,
    cliente: { nome },
    entrega,
  };
}

interface CotacaoConferida {
  subtotalCentavos: number;
  descontoCentavos: number;
  freteCentavos: number;
  descontoFreteCentavos: number;
  taxaServicoCentavos: number;
  totalCentavos: number;
  marketplaceFeeCentavos: number;
  versaoDados?: unknown;
  itensCobranca?: Array<{
    indice: number;
    produtoId: string;
    quantidade: number;
    unitarioCentavos: number;
    totalCentavos: number;
  }>;
}

/** Linhas cotadas (preço por item) para persistência; ausentes/malformadas = undefined (fakes antigos). */
function linhasDaCotacao(dados: Record<string, unknown>): CotacaoConferida['itensCobranca'] {
  if (!Array.isArray(dados.linhas)) return undefined;
  const linhas: NonNullable<CotacaoConferida['itensCobranca']> = [];
  for (const [i, bruto] of dados.linhas.entries()) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return undefined;
    const l = bruto as Record<string, unknown>;
    const indice = inteiroNaoNegativo(l.indice) ?? i;
    const quantidade = inteiroNaoNegativo(l.quantidade);
    const unitario = inteiroNaoNegativo(l.unitario_centavos);
    const total = inteiroNaoNegativo(l.total_centavos);
    if (typeof l.produto_id !== 'string' || !l.produto_id || quantidade === null || unitario === null || total === null) {
      return undefined;
    }
    linhas.push({ indice, produtoId: l.produto_id, quantidade, unitarioCentavos: unitario, totalCentavos: total });
  }
  return linhas;
}

function inteiroNaoNegativo(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0 ? valor : null;
}

/** Confere a cotação oficial; null = bloquear como COTACAO_BLOQUEADA (500). */
function conferirCotacao(dados: Record<string, unknown>): CotacaoConferida | null {
  const subtotal = inteiroNaoNegativo(dados.subtotal_centavos);
  const desconto = inteiroNaoNegativo(dados.desconto_centavos);
  const frete = inteiroNaoNegativo(dados.frete_centavos);
  const taxa = inteiroNaoNegativo(dados.taxa_servico_centavos);
  const total = inteiroNaoNegativo(dados.total_centavos);
  if (subtotal === null || desconto === null || frete === null || taxa === null || total === null) {
    return null;
  }
  if (taxa !== TAXA_SERVICO_ESPERADA_CENTAVOS) return null;
  if (total !== subtotal - desconto + frete + taxa) return null;
  const descontoFreteBruto = dados.desconto_frete_centavos === undefined ? 0 : inteiroNaoNegativo(dados.desconto_frete_centavos);
  if (descontoFreteBruto === null) return null;
  return {
    subtotalCentavos: subtotal,
    descontoCentavos: desconto,
    freteCentavos: frete,
    descontoFreteCentavos: descontoFreteBruto,
    taxaServicoCentavos: taxa,
    totalCentavos: total,
    marketplaceFeeCentavos: taxa,
    versaoDados: dados.versao_dados,
    itensCobranca: linhasDaCotacao(dados),
  };
}

function urlHttpsValida(valor: string | undefined): string | null {
  if (!valor) return null;
  try {
    const url = new URL(valor);
    return url.protocol === 'https:' ? valor.replace(/\/+$/, '') : null;
  } catch {
    return null;
  }
}

export async function processarCheckout(entrada: EntradaCheckout): Promise<SaidaCheckout> {
  const env = entrada.env ?? (process.env as Record<string, string | undefined>);
  const gerarId = entrada.gerarId ?? (() => randomUUID());

  if (entrada.method !== 'POST') {
    return {
      status: 405,
      json: erroApi('METODO_NAO_PERMITIDO', 'Método não permitido. Use POST.'),
    };
  }

  if (tamanhoBytes(entrada.rawBody) > LIMITE_CORPO_CHECKOUT_BYTES) {
    return { status: 413, json: erroApi('CORPO_MUITO_GRANDE', 'Pedido muito grande.') };
  }

  // Flag antes de qualquer leitura externa: somente 'true' exato liga.
  if (env.PAGAMENTO_ONLINE_HABILITADO !== 'true') {
    return {
      status: 503,
      json: erroApi('CHECKOUT_DESATIVADO', 'Pagamento online indisponível no momento.'),
    };
  }

  const appUrl = urlHttpsValida(env.APP_URL);
  if (env.PAYMENT_PROVIDER !== 'mercadopago' || !entrada.provedor || !appUrl) {
    return {
      status: 503,
      json: erroApi('PROVEDOR_NAO_CONFIGURADO', 'Pagamento online indisponível no momento.'),
    };
  }
  if (!entrada.cotacao || !entrada.repositorio) {
    return {
      status: 503,
      json: erroApi('CHECKOUT_INDISPONIVEL', 'Pagamento online indisponível no momento.'),
    };
  }

  let corpo: unknown;
  try {
    corpo = JSON.parse(entrada.rawBody);
  } catch {
    return { status: 400, json: erroApi('ENTRADA_INVALIDA', 'Corpo JSON inválido.') };
  }
  const pedido = validarPedidoCheckout(corpo);
  if (!pedido) {
    return { status: 400, json: erroApi('ENTRADA_INVALIDA', 'Entrada inválida.') };
  }

  // Cotação oficial no servidor; nenhum valor do cliente participa do cálculo.
  let dadosCotacao: Record<string, unknown>;
  try {
    dadosCotacao = await entrada.cotacao.cotar(pedido);
  } catch (e) {
    if (e instanceof ErroCotacaoIndisponivel) {
      return {
        status: 503,
        json: erroApi('COTACAO_INDISPONIVEL', 'Pagamento online indisponível no momento.'),
      };
    }
    return {
      status: 500,
      json: erroApi('COTACAO_BLOQUEADA', 'Não foi possível concluir o pagamento online.'),
    };
  }

  if (dadosCotacao.ok !== true) {
    const codigo =
      typeof dadosCotacao.codigo === 'string' ? dadosCotacao.codigo : '';
    const mensagem = CODIGOS_COTACAO_CLIENTE[codigo];
    if (dadosCotacao.ok === false && mensagem) {
      return { status: 422, json: erroApi(codigo, mensagem) };
    }
    return {
      status: 500,
      json: erroApi('COTACAO_BLOQUEADA', 'Não foi possível concluir o pagamento online.'),
    };
  }

  const cotacao = conferirCotacao(dadosCotacao);
  if (!cotacao) {
    return {
      status: 500,
      json: erroApi('COTACAO_BLOQUEADA', 'Não foi possível concluir o pagamento online.'),
    };
  }

  const pedidoId = gerarId();
  try {
    await entrada.repositorio.criarPedido({
      pedidoId,
      itens: pedido.itens,
      modalidade: pedido.modalidade,
      bairroId: pedido.bairroId,
      cupom: pedido.cupom,
      agendamento: pedido.agendamento,
      cliente: pedido.cliente,
      entrega: pedido.entrega,
      subtotalCentavos: cotacao.subtotalCentavos,
      descontoCentavos: cotacao.descontoCentavos,
      freteCentavos: cotacao.freteCentavos,
      descontoFreteCentavos: cotacao.descontoFreteCentavos,
      itensCobranca: cotacao.itensCobranca,
      taxaServicoCentavos: cotacao.taxaServicoCentavos,
      totalCentavos: cotacao.totalCentavos,
      marketplaceFeeCentavos: cotacao.marketplaceFeeCentavos,
      versaoDados: cotacao.versaoDados,
      status: 'aguardando_pagamento',
      provedor: 'mercadopago',
    });
  } catch (e) {
    if (e instanceof ErroCotacaoBloqueada) {
      return {
        status: 500,
        json: erroApi('COTACAO_BLOQUEADA', 'Não foi possível concluir o pagamento online.'),
      };
    }
    return {
      status: 503,
      json: erroApi('CHECKOUT_INDISPONIVEL', 'Pagamento online indisponível no momento.'),
    };
  }

  const cobranca: CobrancaServidor = {
    pedidoId,
    externalReference: pedidoId,
    itens: [
      {
        titulo: 'Pedido Pizzaria Chefe Paulista',
        quantidade: 1,
        precoUnitarioCentavos: cotacao.totalCentavos,
      },
    ],
    totalCentavos: cotacao.totalCentavos,
    marketplaceFeeCentavos: cotacao.marketplaceFeeCentavos,
    // Etapa B: retorno na raiz da home (sheet no CartDrawer lê os parâmetros
    // do provedor na URL); sem rota /checkout/retorno.
    urlRetorno: `${appUrl}/`,
    urlNotificacao: `${appUrl}/api/payments/webhook`,
  };

  let preferencia;
  try {
    preferencia = await entrada.provedor.criarCheckout(cobranca);
  } catch {
    await entrada.repositorio.marcarTentativaFalha(pedidoId).catch(() => undefined);
    return {
      status: 502,
      json: erroApi('FALHA_NO_PROVEDOR', 'Não foi possível iniciar o pagamento online.'),
    };
  }

  try {
    await entrada.repositorio.salvarPreferencia(pedidoId, preferencia.id, preferencia.url);
  } catch {
    return {
      status: 503,
      json: erroApi('CHECKOUT_INDISPONIVEL', 'Pagamento online indisponível no momento.'),
    };
  }

  return {
    status: 200,
    json: { ok: true, pedidoId, status: 'aguardando_pagamento', redirectUrl: preferencia.url },
  };
}
