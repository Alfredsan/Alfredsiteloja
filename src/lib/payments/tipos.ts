// Tipos do pagamento online (checkout PR A: tipos, adaptador e validação; sem rota, sem banco).
// Só servidor: nenhum módulo de src/lib/payments pode ser importado por componente cliente
// (garantido por tests/pagamento-seguranca.test.ts).
//
// As interfaces de persistência seguem as funções-ponte que já estão na main (migrations 20261215090001 e
// 20261216000001): o id do pedido vem do banco, o status do pagamento é por tentativa e o registro do evento já
// impede repetição sozinho (devolve false). A implementação real fica para o PR B.

/** Status da tentativa de pagamento (CHECK de catalogo.tentativas_pagamento). */
export type StatusPagamento =
  | 'pendente'
  | 'pago'
  | 'recusado'
  | 'cancelado'
  | 'expirado'
  | 'estornado'
  | 'em_analise';

/** Status do pedido (CHECK de catalogo.pedidos). */
export type StatusPedido =
  | 'aguardando_pagamento'
  | 'pago'
  | 'recusado'
  | 'cancelado'
  | 'expirado'
  | 'estornado';

/** Modalidade na API do checkout; no banco e na cotação é ENTREGA ou RETIRADA. */
export type ModalidadeCheckout = 'delivery' | 'retirada';
export type ModalidadeBanco = 'ENTREGA' | 'RETIRADA';

// ---------- Entrada do checkout (já validada; sem nenhum preço do cliente) ----------

export interface SelecaoValidada {
  grupoId: string;
  opcaoId: string;
}

export interface ItemPedidoValidado {
  produtoId: string;
  quantidade: number;
  selecoes: SelecaoValidada[];
}

export interface PedidoCheckoutValidado {
  itens: ItemPedidoValidado[];
  modalidade: ModalidadeCheckout;
  bairroId: string | null;
  cupom: string | null;
  agendamento: string | null;
  cliente: { nome: string };
  entrega: { endereco: string } | null;
}

// ---------- Cotação oficial (fn_cotar_pedido_web, só servidor) ----------

/** Cotação aceita: inteiros em centavos, soma conferida, taxa de serviço de 99 centavos. */
export interface CotacaoConferida {
  subtotalCentavos: number;
  descontoCentavos: number;
  /** Frete já líquido do desconto de frete (como a função devolve). */
  freteCentavos: number;
  descontoFreteCentavos: number;
  taxaServicoCentavos: number;
  totalCentavos: number;
  /** Sempre igual à taxa de serviço (CHECK de catalogo.pedidos). */
  marketplaceFeeCentavos: number;
  /** Hash do que pode mudar o total; gravado no pedido e reconferido na gravação (PR B). */
  versaoDados: string;
}

// ---------- Provedor de pagamento ----------

export interface ItemCobranca {
  titulo: string;
  quantidade: number;
  precoUnitarioCentavos: number;
}

/** Credencial do vendedor que recebe (MP-01). No MVP em sandbox, a pizzaria é o único vendedor. */
export interface CredencialVendedor {
  /** Token de acesso do vendedor. Só servidor; nunca em log, resposta ou erro. */
  accessToken: string;
  /** Conta do vendedor no provedor (collector_id). O pagamento consultado tem de ser dela. */
  collectorId: string;
  /**
   * true só quando o token é do vendedor obtido por OAuth em nome do marketplace (MP-01).
   * Sem isso a cobrança sai sem marketplace_fee: o token do próprio vendedor não divide nada.
   */
  marketplace: boolean;
}

export interface CobrancaServidor {
  externalReference: string;
  itens: ItemCobranca[];
  totalCentavos: number;
  /** Taxa de serviço (99 centavos). Só vira marketplace_fee com credencial de marketplace. */
  marketplaceFeeCentavos: number;
  urlRetorno: string;
  urlNotificacao: string;
  /** Fim da validade da cobrança (Pix e preferência). */
  expiraEm: Date;
  /** Chave de idempotência da criação no provedor (a mesma do checkout). */
  chaveIdempotencia: string;
}

export interface PreferenciaCriada {
  id: string;
  url: string;
}

export interface PagamentoConsultado {
  id: string;
  status: StatusPagamento;
  /** Status cru do provedor, para o registro do evento (nunca decide sozinho). */
  statusProvedor: string;
  externalReference: string | null;
  valorCentavos: number | null;
  moeda: string | null;
  collectorId: string | null;
  tipoPagamento: string | null;
  metodoPagamento: string | null;
  parcelas: number | null;
}

export interface RequisicaoWebhook {
  headers: Headers | Record<string, string | string[] | undefined>;
  rawBody: string;
  url?: URL;
  /** Relógio do servidor (injetável nos testes). */
  agora?: Date;
}

export type ResultadoWebhook =
  | { valido: true; pagamentoId: string; tipo: string }
  | { valido: false; motivo: MotivoWebhookInvalido };

export type MotivoWebhookInvalido =
  | 'segredo_nao_configurado'
  | 'cabecalhos_ausentes'
  | 'assinatura_malformada'
  | 'corpo_invalido'
  | 'pagamento_ausente'
  | 'id_divergente'
  | 'fora_da_janela'
  | 'assinatura_divergente';

export interface ProvedorPagamento {
  criarCheckout(cobranca: CobrancaServidor, vendedor: CredencialVendedor): Promise<PreferenciaCriada>;
  consultarPagamento(id: string, vendedor: CredencialVendedor): Promise<PagamentoConsultado>;
  validarWebhook(req: RequisicaoWebhook): ResultadoWebhook;
}

// ---------- Persistência (pontes do public, chamadas só com o service_role; implementação no PR B) ----------

export interface NovoPedido {
  lojaId: string;
  modalidade: ModalidadeBanco;
  /** uuid do bairro no catalogo (a cotação recebe o id do app; a conversão é do PR B). */
  bairroId: string | null;
  cupom: string | null;
  agendamento: string | null;
  clienteNome: string;
  clienteEndereco: string | null;
  cotacao: CotacaoConferida;
  /** Igual à chave de idempotência do checkout: o mesmo clique nunca cria dois pedidos. */
  externalReference: string;
  itens: Array<{
    indice: number;
    produtoId: string;
    quantidade: number;
    selecoes: SelecaoValidada[];
    unitarioCentavos: number;
    totalCentavos: number;
  }>;
}

export interface PedidoGravado {
  pedidoId: string;
  status: StatusPedido;
  totalCentavos: number;
  externalReference: string;
}

export interface EventoPagamento {
  /** Chave de repetição: ver chaveEvento() em regras.ts. */
  eventoId: string;
  tentativaId: string | null;
  tipo: string;
  /** Resumo sem dado pessoal e sem token (nada do corpo cru do aviso). */
  payload: Record<string, string | number | boolean | null>;
}

export interface PedidoRepository {
  /** public.criar_pedido: devolve o id gerado pelo banco. */
  criarPedido(novo: NovoPedido): Promise<{ pedidoId: string }>;
  /** public.registrar_tentativa_pagamento. */
  registrarTentativa(
    pedidoId: string,
    preferencia: PreferenciaCriada,
    totalCentavos: number,
    externalReference: string,
  ): Promise<{ tentativaId: string }>;
  /** public.registrar_evento_pagamento: true = evento novo; false = repetido (não aplicar de novo). */
  registrarEvento(evento: EventoPagamento): Promise<boolean>;
  /** public.atualizar_status_pagamento: por tentativa; o pedido acompanha pelo mapeamento do banco. */
  atualizarStatusPagamento(tentativaId: string, status: StatusPagamento, providerPaymentId: string): Promise<void>;
  /** public.ler_pedido_por_external_reference. */
  lerPorExternalReference(externalReference: string): Promise<PedidoGravado | null>;
}
