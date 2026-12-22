// Validação do checkout (PR A): entrada estrita, chave de idempotência, cotação oficial e chave do limitador.
// Funções puras, sem rede e sem banco. Nenhum preço vindo do cliente é aceito: o esquema nem tem campo de preço.

import { createHash } from 'node:crypto';
import type {
  CotacaoConferida,
  ModalidadeBanco,
  ModalidadeCheckout,
  PedidoCheckoutValidado,
} from '@/lib/payments/tipos';

export const LIMITE_CORPO_CHECKOUT_BYTES = 64 * 1024;
export const TAXA_SERVICO_CENTAVOS = 99;
/** Mínimo da cobrança online (ADR-032, D4): R$ 1,00. */
export const TOTAL_MINIMO_CENTAVOS = 100;
export const MAX_ITENS = 30;
export const MAX_QUANTIDADE = 20;
export const MAX_SELECOES = 50;

const CAMPOS_TOPO = new Set(['itens', 'modalidade', 'bairroId', 'cupom', 'agendamento', 'cliente', 'entrega']);
const CAMPOS_ITEM = new Set(['produtoId', 'quantidade', 'selecoes']);
const CAMPOS_SELECAO = new Set(['grupoId', 'opcaoId']);

/** Mensagens ao cliente para os códigos da cotação; código fora da lista = bloqueio genérico. */
export const MENSAGENS_COTACAO: Readonly<Record<string, string>> = {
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

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
}

function somenteCampos(obj: Record<string, unknown>, permitidos: Set<string>): boolean {
  return Object.keys(obj).every((chave) => permitidos.has(chave));
}

/** Esquema estrito v1: devolve o pedido normalizado ou null (entrada inválida). */
export function validarPedidoCheckout(corpo: unknown): PedidoCheckoutValidado | null {
  const entrada = objeto(corpo);
  if (!entrada || !somenteCampos(entrada, CAMPOS_TOPO)) return null;

  if (!Array.isArray(entrada.itens) || entrada.itens.length < 1 || entrada.itens.length > MAX_ITENS) return null;
  const itens: PedidoCheckoutValidado['itens'] = [];
  for (const bruto of entrada.itens) {
    const item = objeto(bruto);
    if (!item || !somenteCampos(item, CAMPOS_ITEM)) return null;
    const produtoId = textoNaoVazio(item.produtoId, 80);
    if (!produtoId) return null;
    const quantidade = item.quantidade;
    if (typeof quantidade !== 'number' || !Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > MAX_QUANTIDADE) {
      return null;
    }
    const selecoesBrutas = item.selecoes === undefined ? [] : item.selecoes;
    if (!Array.isArray(selecoesBrutas) || selecoesBrutas.length > MAX_SELECOES) return null;
    const selecoes: PedidoCheckoutValidado['itens'][number]['selecoes'] = [];
    for (const brutoSelecao of selecoesBrutas) {
      const selecao = objeto(brutoSelecao);
      if (!selecao || !somenteCampos(selecao, CAMPOS_SELECAO)) return null;
      const grupoId = textoNaoVazio(selecao.grupoId, 80);
      const opcaoId = textoNaoVazio(selecao.opcaoId, 80);
      if (!grupoId || !opcaoId) return null;
      selecoes.push({ grupoId, opcaoId });
    }
    itens.push({ produtoId, quantidade, selecoes });
  }

  const modalidade = entrada.modalidade;
  if (modalidade !== 'delivery' && modalidade !== 'retirada') return null;

  let bairroId: string | null = null;
  if (entrada.bairroId !== undefined && entrada.bairroId !== null) {
    bairroId = textoNaoVazio(entrada.bairroId, 80);
    if (!bairroId) return null;
  }
  if (modalidade === 'delivery' && !bairroId) return null;

  let cupom: string | null = null;
  if (entrada.cupom !== undefined && entrada.cupom !== null) {
    if (typeof entrada.cupom !== 'string' || entrada.cupom.trim().length > 40) return null;
    const cortado = entrada.cupom.trim();
    cupom = cortado.length > 0 ? cortado : null;
  }

  let agendamento: string | null = null;
  if (entrada.agendamento !== undefined && entrada.agendamento !== null) {
    if (typeof entrada.agendamento !== 'string') return null;
    const texto = entrada.agendamento.trim();
    const isoComFuso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(texto);
    if (!isoComFuso || Number.isNaN(Date.parse(texto))) return null;
    agendamento = texto;
  }

  const clienteBruto = objeto(entrada.cliente);
  if (!clienteBruto || !somenteCampos(clienteBruto, new Set(['nome']))) return null;
  const nome = typeof clienteBruto.nome === 'string' ? clienteBruto.nome.trim() : '';
  if (nome.length < 2 || nome.length > 120) return null;

  let entrega: PedidoCheckoutValidado['entrega'] = null;
  if (modalidade === 'delivery') {
    const e = objeto(entrada.entrega);
    if (!e || !somenteCampos(e, new Set(['endereco']))) return null;
    const endereco = typeof e.endereco === 'string' ? e.endereco.trim() : '';
    if (endereco.length < 5 || endereco.length > 300) return null;
    entrega = { endereco };
  } else if (entrada.entrega !== undefined && entrada.entrega !== null) {
    return null;
  }

  return { itens, modalidade, bairroId, cupom, agendamento, cliente: { nome }, entrega };
}

export function modalidadeBanco(m: ModalidadeCheckout): ModalidadeBanco {
  return m === 'delivery' ? 'ENTREGA' : 'RETIRADA';
}

/**
 * Chave de idempotência do checkout (cabeçalho Idempotency-Key): UUID v4 gerado pelo navegador uma vez por
 * tentativa de compra. Dois envios com a mesma chave são o mesmo pedido (vira o external_reference).
 */
export function validarChaveIdempotencia(valor: string | null | undefined): string | null {
  if (typeof valor !== 'string') return null;
  const v = valor.trim().toLowerCase();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v) ? v : null;
}

function inteiroNaoNegativo(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0 ? valor : null;
}

export type ResultadoCotacao =
  | { tipo: 'ok'; cotacao: CotacaoConferida }
  | { tipo: 'recusada'; codigo: string; mensagem: string }
  | { tipo: 'bloqueada' };

/**
 * Confere a resposta da fn_cotar_pedido_web. Qualquer forma inesperada bloqueia (nunca cobra um valor duvidoso).
 * Soma: total = subtotal - desconto + frete (já líquido) + taxa; taxa = 99; total >= R$ 1,00; versao_dados presente.
 */
export function conferirCotacao(dados: unknown): ResultadoCotacao {
  const d = objeto(dados);
  if (!d) return { tipo: 'bloqueada' };
  if (d.ok !== true) {
    const codigo = typeof d.codigo === 'string' ? d.codigo : '';
    // só chave própria da lista: '__proto__' e afins não podem virar "recusa conhecida"
    const mensagem = Object.hasOwn(MENSAGENS_COTACAO, codigo) ? MENSAGENS_COTACAO[codigo] : undefined;
    return d.ok === false && typeof mensagem === 'string' ? { tipo: 'recusada', codigo, mensagem } : { tipo: 'bloqueada' };
  }
  const subtotal = inteiroNaoNegativo(d.subtotal_centavos);
  const desconto = inteiroNaoNegativo(d.desconto_centavos);
  const frete = inteiroNaoNegativo(d.frete_centavos);
  const descontoFrete = inteiroNaoNegativo(d.desconto_frete_centavos);
  const taxa = inteiroNaoNegativo(d.taxa_servico_centavos);
  const total = inteiroNaoNegativo(d.total_centavos);
  const versao = typeof d.versao_dados === 'string' && /^[0-9a-f]{64}$/.test(d.versao_dados) ? d.versao_dados : null;
  if (subtotal === null || desconto === null || frete === null || descontoFrete === null || taxa === null || total === null || !versao) {
    return { tipo: 'bloqueada' };
  }
  if (taxa !== TAXA_SERVICO_CENTAVOS) return { tipo: 'bloqueada' };
  if (desconto > subtotal) return { tipo: 'bloqueada' };
  if (total !== subtotal - desconto + frete + taxa) return { tipo: 'bloqueada' };
  if (total < TOTAL_MINIMO_CENTAVOS) return { tipo: 'bloqueada' };
  return {
    tipo: 'ok',
    cotacao: {
      subtotalCentavos: subtotal,
      descontoCentavos: desconto,
      freteCentavos: frete,
      descontoFreteCentavos: descontoFrete,
      taxaServicoCentavos: taxa,
      totalCentavos: total,
      marketplaceFeeCentavos: taxa,
      versaoDados: versao,
    },
  };
}

function cabecalho(headers: Headers | Record<string, string | string[] | undefined>, nome: string): string | undefined {
  if (typeof (headers as Headers).get === 'function') return (headers as Headers).get(nome) ?? undefined;
  const r = headers as Record<string, string | string[] | undefined>;
  const bruto = r[nome] ?? r[nome.toLowerCase()];
  return Array.isArray(bruto) ? bruto[0] : bruto;
}

/**
 * Chave do limitador (p_chave de fn_limite_cotacao): SHA-256 do IP, nunca o IP em claro.
 * Só confia nos cabeçalhos que a Vercel escreve (x-vercel-forwarded-for, depois x-real-ip). O x-forwarded-for não
 * é lido: o primeiro valor dele pode vir do próprio cliente. Sem IP confiável devolve null, e quem chama usa a
 * chave do balde comum (mais restritivo), nunca "sem limite".
 */
export function chaveLimitador(headers: Headers | Record<string, string | string[] | undefined>): Buffer | null {
  const bruto = cabecalho(headers, 'x-vercel-forwarded-for') ?? cabecalho(headers, 'x-real-ip');
  if (!bruto) return null;
  const ip = bruto.split(',')[0]?.trim() ?? '';
  if (!/^[0-9a-fA-F:.]{2,45}$/.test(ip)) return null;
  return createHash('sha256').update(`checkout:${ip.toLowerCase()}`).digest();
}
