// Tipos e interfaces internas do pagamento online (contrato onda1/01 seções 3-5).
// Somente servidor: nenhum módulo sob src/lib/payments/** pode ser importado
// por componente cliente.

export type StatusPagamento =
  | 'pendente'
  | 'pago'
  | 'recusado'
  | 'cancelado'
  | 'expirado'
  | 'estornado'
  | 'em_analise';

export interface ItemCobranca {
  titulo: string;
  quantidade: number;
  precoUnitarioCentavos: number;
}

export interface CobrancaServidor {
  pedidoId: string;
  externalReference: string;
  itens: ItemCobranca[];
  totalCentavos: number;
  /** Sempre igual à taxa de serviço da cotação (99 centavos na Onda 1). */
  marketplaceFeeCentavos: number;
  urlRetorno: string;
  urlNotificacao: string;
  expiraEm?: Date;
}

export interface PreferenciaCriada {
  id: string;
  url: string;
}

export interface PagamentoConsultado {
  id: string;
  status: StatusPagamento;
  externalReference?: string;
  valorCentavos?: number;
}

export interface RequisicaoWebhook {
  headers: Headers | Record<string, string | string[] | undefined>;
  rawBody: string;
  url?: URL;
}

export type ResultadoWebhook =
  | { valido: true; eventoId: string; pagamentoId: string; tipo: string }
  | { valido: false; motivo: string };

export interface ProvedorPagamento {
  criarCheckout(cobranca: CobrancaServidor): Promise<PreferenciaCriada>;
  consultarPagamento(id: string): Promise<PagamentoConsultado>;
  validarWebhook(req: RequisicaoWebhook): ResultadoWebhook;
}

// ---------- Pedido validado (entrada do checkout, já sem preços) ----------

export interface ItemPedidoValidado {
  produtoId: string;
  quantidade: number;
  selecoes: Array<{ grupoId: string; opcaoId: string }>;
}

export interface PedidoCheckoutValidado {
  itens: ItemPedidoValidado[];
  modalidade: 'delivery' | 'retirada';
  bairroId: string | null;
  cupom: string | null;
  agendamento: string | null;
  cliente: { nome: string };
  entrega: { endereco: string } | null;
}

// ---------- Cotação oficial ----------

export interface CotacaoGateway {
  /** Chama a RPC fn_cotar_pedido_web no Supabase (somente servidor). */
  cotar(pedido: PedidoCheckoutValidado): Promise<Record<string, unknown>>;
}

/** Falha transitória (rede/5xx) ao cotar: cliente recebe 503 COTACAO_INDISPONIVEL. */
export class ErroCotacaoIndisponivel extends Error {
  constructor() {
    super('cotacao indisponivel');
    this.name = 'ErroCotacaoIndisponivel';
  }
}

/** Erro de configuração/permissão/schema na cotação: cliente recebe 500 COTACAO_BLOQUEADA. */
export class ErroCotacaoBloqueada extends Error {
  constructor() {
    super('cotacao bloqueada');
    this.name = 'ErroCotacaoBloqueada';
  }
}

// ---------- Persistência de pedidos/tentativas (Etapa B liga o real) ----------

export interface NovoPedido {
  pedidoId: string;
  itens: ItemPedidoValidado[];
  modalidade: 'delivery' | 'retirada';
  bairroId: string | null;
  cupom: string | null;
  agendamento: string | null;
  cliente: { nome: string };
  entrega: { endereco: string } | null;
  subtotalCentavos: number;
  descontoCentavos: number;
  freteCentavos: number;
  /** Desconto de frete da cotação (já abatido em freteCentavos); null/ausente = 0. */
  descontoFreteCentavos?: number;
  taxaServicoCentavos: number;
  totalCentavos: number;
  marketplaceFeeCentavos: number;
  versaoDados?: unknown;
  /** Linhas cotadas no servidor (preço unitário/total por item), para persistência; ausente em fakes antigos. */
  itensCobranca?: Array<{
    indice: number;
    produtoId: string;
    quantidade: number;
    unitarioCentavos: number;
    totalCentavos: number;
  }>;
  status: 'aguardando_pagamento';
  provedor: string;
}

export interface PedidoResumo {
  pedidoId: string;
  totalCentavos: number;
  status: string;
}

export interface EventoWebhookRegistrado {
  eventoId: string;
  providerPaymentId: string;
  pedidoId: string | null;
  statusReal: StatusPagamento | null;
  valorCentavos?: number;
  resultado: 'aplicado' | 'divergente' | 'sem_confirmacao';
}

export interface PedidoRepository {
  criarPedido(novo: NovoPedido): Promise<{ pedidoId: string }>;
  salvarPreferencia(pedidoId: string, preferenciaId: string, redirectUrl: string): Promise<void>;
  marcarTentativaFalha(pedidoId: string): Promise<void>;
  buscarPorId(pedidoId: string): Promise<PedidoResumo | null>;
  eventoWebhookJaRegistrado(eventoId: string): Promise<boolean>;
  registrarEventoWebhook(evento: EventoWebhookRegistrado): Promise<void>;
  atualizarStatus(pedidoId: string, status: string): Promise<void>;
}
