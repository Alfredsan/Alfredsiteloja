// Repositório real de pedidos/pagamentos (Etapa B) — somente servidor.
// Fala com as funções SECURITY DEFINER do schema `catalogo` da homologação
// (criar_pedido, registrar_tentativa_pagamento, registrar_evento_pagamento,
// atualizar_status_pagamento) via PostgREST RPC com a service_role key,
// que vive só em variável de ambiente do servidor. Sem SDK.
//
// Limites conhecidos do schema atual (registrados no relatório da Etapa B):
// - O schema catalogo precisa estar exposto no PostgREST (406 PGRST106 sem
//   isso) OU a frente de Dados publica funções-ponte em public: nesse caso,
//   SUPABASE_RPC_SCHEMA=public troca o perfil das chamadas (mesmos nomes).
//   Sem um dos dois, toda escrita falha de forma controlada (503).
// - Não há função de leitura de pedido por external_reference: o índice
//   em memória resolve pedidoId -> uuids nesta instância do servidor.
// - atualizar_status_pagamento atualiza a TENTATIVA; pedidos.status não é
//   atualizado por nenhuma função do schema.

import type {
  EventoWebhookRegistrado,
  NovoPedido,
  PedidoRepository,
  PedidoResumo,
} from '@/lib/payments/tipos';

type FetchLike = (url: string, init?: unknown) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

export interface OpcoesRepositorioSupabase {
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
}

interface IndicePedido {
  pedidoUuid: string;
  tentativaUuid: string | null;
  totalCentavos: number;
  status: string;
  providerPaymentId: string | null;
}

function erroRepositorio(): Error {
  // Genérico: nunca inclui corpo da resposta, URL com segredo ou a chave.
  return new Error('repositorio indisponivel');
}

export class RepositorioSupabase implements PedidoRepository {
  private readonly env: Record<string, string | undefined>;
  private readonly fetchImpl: FetchLike;
  private readonly indice = new Map<string, IndicePedido>();
  private readonly eventos = new Set<string>();
  private lojaUuidCache: string | null = null;

  constructor(opcoes: OpcoesRepositorioSupabase = {}) {
    this.env = opcoes.env ?? (process.env as Record<string, string | undefined>);
    this.fetchImpl =
      opcoes.fetchImpl ?? ((url, init) => globalThis.fetch(url, init as RequestInit));
  }

  /** Schema das RPCs/leituras: 'catalogo' (padrão) ou 'public' (funções-ponte do Dado). */
  private schemaRpc(): string {
    return this.env.SUPABASE_RPC_SCHEMA === 'public' ? 'public' : 'catalogo';
  }

  private baseUrl(): string {
    const base = (this.env.SUPABASE_URL || this.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
    if (!base || !this.env.SUPABASE_SERVICE_ROLE_KEY) throw erroRepositorio();
    return base;
  }

  private headers(): Record<string, string> {
    const chave = this.env.SUPABASE_SERVICE_ROLE_KEY as string;
    return {
      'Content-Type': 'application/json',
      apikey: chave,
      Authorization: `Bearer ${chave}`,
      'Accept-Profile': this.schemaRpc(),
      'Content-Profile': this.schemaRpc(),
    };
  }

  private async rpcCatalogo(nome: string, corpo: Record<string, unknown>): Promise<unknown> {
    let resp: Awaited<ReturnType<FetchLike>>;
    try {
      resp = await this.fetchImpl(`${this.baseUrl()}/rest/v1/rpc/${nome}`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(corpo),
      });
    } catch {
      throw erroRepositorio();
    }
    if (!resp.ok) throw erroRepositorio();
    return resp.json().catch(() => null);
  }

  private async resolverLojaId(): Promise<string> {
    if (this.lojaUuidCache) return this.lojaUuidCache;
    const envId = this.env.SUPABASE_LOJA_ID_CATALOGO;
    if (envId) {
      this.lojaUuidCache = envId;
      return envId;
    }
    let resp: Awaited<ReturnType<FetchLike>>;
    try {
      resp = await this.fetchImpl(
        `${this.baseUrl()}/rest/v1/lojas?select=id&codigo=eq.CP-MATRIZ&limit=1`,
        { method: 'GET', headers: this.headers() },
      );
    } catch {
      throw erroRepositorio();
    }
    if (!resp.ok) throw erroRepositorio();
    const dados = (await resp.json().catch(() => null)) as Array<{ id?: unknown }> | null;
    const id = Array.isArray(dados) ? dados[0]?.id : undefined;
    if (typeof id !== 'string' || !id) throw erroRepositorio();
    this.lojaUuidCache = id;
    return id;
  }

  /** Bairro do app (código legado, ex.: 'r1') -> uuid em catalogo.bairros; sem leitura, null (FK anulável). */
  private async resolverBairroId(codigo: string | null): Promise<string | null> {
    if (!codigo) return null;
    try {
      const resp = await this.fetchImpl(
        `${this.baseUrl()}/rest/v1/bairros?select=id&codigo=eq.${encodeURIComponent(codigo)}&limit=1`,
        { method: 'GET', headers: this.headers() },
      );
      if (!resp.ok) return null;
      const dados = (await resp.json().catch(() => null)) as Array<{ id?: unknown }> | null;
      const id = Array.isArray(dados) ? dados[0]?.id : undefined;
      return typeof id === 'string' && id ? id : null;
    } catch {
      return null;
    }
  }

  async criarPedido(novo: NovoPedido): Promise<{ pedidoId: string }> {
    const linhas = novo.itensCobranca;
    if (!linhas || linhas.length !== novo.itens.length) throw erroRepositorio();
    const lojaId = await this.resolverLojaId();
    const bairroUuid = await this.resolverBairroId(novo.bairroId);
    const itens = linhas.map((it, i) => ({
      indice: it.indice ?? i,
      produto_id: it.produtoId,
      quantidade: it.quantidade,
      selecoes: novo.itens[i]?.selecoes ?? [],
      unitario_centavos: it.unitarioCentavos,
      total_centavos: it.totalCentavos,
    }));
    const retorno = await this.rpcCatalogo('criar_pedido', {
      p_loja_id: lojaId,
      p_modalidade: novo.modalidade === 'delivery' ? 'ENTREGA' : 'RETIRADA',
      p_bairro_id: bairroUuid,
      p_cupom: novo.cupom,
      p_agendamento: novo.agendamento,
      p_cliente_nome: novo.cliente.nome,
      p_cliente_endereco: novo.entrega?.endereco ?? null,
      p_subtotal_centavos: novo.subtotalCentavos,
      p_desconto_centavos: novo.descontoCentavos,
      p_frete_centavos: novo.freteCentavos,
      p_desconto_frete_centavos: novo.descontoFreteCentavos ?? 0,
      p_taxa_servico_centavos: novo.taxaServicoCentavos,
      p_total_centavos: novo.totalCentavos,
      p_marketplace_fee_centavos: novo.marketplaceFeeCentavos,
      p_versao_dados: novo.versaoDados === undefined ? '' : String(novo.versaoDados),
      p_external_reference: novo.pedidoId,
      p_itens: itens,
    });
    const pedidoUuid = typeof retorno === 'string' ? retorno : null;
    if (!pedidoUuid) throw erroRepositorio();
    this.indice.set(novo.pedidoId, {
      pedidoUuid,
      tentativaUuid: null,
      totalCentavos: novo.totalCentavos,
      status: 'aguardando_pagamento',
      providerPaymentId: null,
    });
    return { pedidoId: novo.pedidoId };
  }

  async salvarPreferencia(pedidoId: string, preferenciaId: string, redirectUrl: string): Promise<void> {
    const indice = this.indice.get(pedidoId);
    if (!indice) throw erroRepositorio();
    const retorno = await this.rpcCatalogo('registrar_tentativa_pagamento', {
      p_pedido_id: indice.pedidoUuid,
      p_preference_id: preferenciaId,
      p_preference_url: redirectUrl,
      p_total_centavos: indice.totalCentavos,
      p_external_reference: pedidoId,
    });
    if (typeof retorno === 'string' && retorno) indice.tentativaUuid = retorno;
  }

  async marcarTentativaFalha(_pedidoId: string): Promise<void> {
    // A preferência não chegou a existir: nenhuma tentativa é gravada e o
    // pedido permanece 'aguardando_pagamento' (sem função de falha no schema).
    return;
  }

  async buscarPorId(pedidoId: string): Promise<PedidoResumo | null> {
    const indice = this.indice.get(pedidoId);
    if (indice) {
      return { pedidoId, totalCentavos: indice.totalCentavos, status: indice.status };
    }
    // Reserva (instância nova/sem índice): lê o pedido persistido pela
    // external_reference via ler_pedido_por_external_reference (ponte public
    // da migration 090002; no perfil catalogo a função também existe lá).
    // Qualquer falha/ausência vira null — o webhook trata sem confirmar.
    try {
      const dados = await this.rpcCatalogo('ler_pedido_por_external_reference', {
        p_external_reference: pedidoId,
      });
      if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return null;
      const pedido = (dados as Record<string, unknown>).pedido;
      if (!pedido || typeof pedido !== 'object' || Array.isArray(pedido)) return null;
      const p = pedido as Record<string, unknown>;
      const total = typeof p.total_centavos === 'number' ? p.total_centavos : Number(p.total_centavos);
      const status = typeof p.status === 'string' ? p.status : '';
      if (!Number.isInteger(total) || total < 0 || !status) return null;
      return { pedidoId, totalCentavos: total, status };
    } catch {
      return null;
    }
  }

  async eventoWebhookJaRegistrado(eventoId: string): Promise<boolean> {
    return this.eventos.has(eventoId);
  }

  async registrarEventoWebhook(evento: EventoWebhookRegistrado): Promise<void> {
    const indice = evento.pedidoId ? this.indice.get(evento.pedidoId) : undefined;
    if (indice) indice.providerPaymentId = evento.providerPaymentId;
    // A função é idempotente por evento_id (retorna false se já existe);
    // o retorno false também é sucesso para este método (nada a aplicar).
    await this.rpcCatalogo('registrar_evento_pagamento', {
      p_evento_id: evento.eventoId,
      p_tentativa_id: indice?.tentativaUuid ?? null,
      p_tipo: 'payment',
      p_payload: {
        provider_payment_id: evento.providerPaymentId,
        status_real: evento.statusReal,
        valor_centavos: evento.valorCentavos ?? null,
        resultado: evento.resultado,
      },
    });
    this.eventos.add(evento.eventoId);
  }

  async atualizarStatus(pedidoId: string, status: string): Promise<void> {
    const indice = this.indice.get(pedidoId);
    if (!indice?.tentativaUuid) throw erroRepositorio();
    await this.rpcCatalogo('atualizar_status_pagamento', {
      p_tentativa_id: indice.tentativaUuid,
      p_status: status,
      p_provider_payment_id: indice.providerPaymentId,
    });
    indice.status = status;
  }
}
