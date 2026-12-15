// Gateway real de cotação: RPC fn_cotar_pedido_web no Supabase, somente no
// servidor, com SUPABASE_SERVICE_ROLE_KEY (nunca NEXT_PUBLIC_).
// A URL pode vir de SUPABASE_URL ou, por serem o mesmo projeto,
// NEXT_PUBLIC_SUPABASE_URL (contrato onda1/01 seção 7).

import {
  ErroCotacaoBloqueada,
  ErroCotacaoIndisponivel,
  type CotacaoGateway,
  type PedidoCheckoutValidado,
} from '@/lib/payments/tipos';

type FetchLike = (url: string, init?: unknown) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

export interface OpcoesCotacaoSupabase {
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
}

export class CotacaoSupabase implements CotacaoGateway {
  private readonly env: Record<string, string | undefined>;
  private readonly fetchImpl: FetchLike;

  constructor(opcoes: OpcoesCotacaoSupabase = {}) {
    this.env = opcoes.env ?? (process.env as Record<string, string | undefined>);
    this.fetchImpl =
      opcoes.fetchImpl ?? ((url, init) => globalThis.fetch(url, init as RequestInit));
  }

  async cotar(pedido: PedidoCheckoutValidado): Promise<Record<string, unknown>> {
    const baseUrl = (this.env.SUPABASE_URL || this.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(
      /\/+$/,
      '',
    );
    const chaveServidor = this.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!baseUrl || !chaveServidor) {
      throw new ErroCotacaoBloqueada();
    }

    let resp: Awaited<ReturnType<FetchLike>>;
    try {
      resp = await this.fetchImpl(`${baseUrl}/rest/v1/rpc/fn_cotar_pedido_web`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: chaveServidor,
          Authorization: `Bearer ${chaveServidor}`,
        },
        body: JSON.stringify({
          p_itens: pedido.itens.map((item) => ({
            produto_id: item.produtoId,
            quantidade: item.quantidade,
            selecoes: item.selecoes.map((s) => ({
              grupo_id: s.grupoId,
              opcao_id: s.opcaoId,
            })),
          })),
          p_modalidade: pedido.modalidade === 'delivery' ? 'ENTREGA' : 'RETIRADA',
          p_bairro_id: pedido.bairroId,
          p_cupom: pedido.cupom,
          p_agendamento: pedido.agendamento,
        }),
      });
    } catch {
      throw new ErroCotacaoIndisponivel();
    }

    // 5xx do Supabase é transitório para o cliente; 4xx indica configuração/schema.
    if (resp.status >= 500) throw new ErroCotacaoIndisponivel();
    if (!resp.ok) throw new ErroCotacaoBloqueada();

    const dados = (await resp.json().catch(() => null)) as unknown;
    const primeiro = Array.isArray(dados) ? dados[0] : dados;
    if (!primeiro || typeof primeiro !== 'object' || Array.isArray(primeiro)) {
      throw new ErroCotacaoBloqueada();
    }
    return primeiro as Record<string, unknown>;
  }
}
