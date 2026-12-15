/* Leitura do retorno do Checkout Pro na URL da home (Onda 2, decisão aprovada:
   modal/sheet na home que reutiliza o CartDrawer, sem rota dedicada).
   O Mercado Pago apensa os parâmetros do pagamento na back_url; aqui só há
   interpretação e limpeza dos parâmetros. O retorno visual NÃO confirma
   pagamento: ele apenas classifica o que o próprio Mercado Pago devolveu,
   sempre com o aviso de que a confirmação final é o webhook no servidor. */

export type SituacaoRetorno = 'aprovado' | 'pendente' | 'nao_concluido';

export interface RetornoPagamento { pedidoId: string; situacao: SituacaoRetorno }

/** `collection_status` (Checkout Pro antigo) ou `status` (novo), nessa ordem. */
export function situacaoDoRetorno(valor: string | null | undefined): SituacaoRetorno | null {
  const v = String(valor || '').trim().toLowerCase();
  if (!v) return null;
  if (['approved', 'aprovado'].includes(v)) return 'aprovado';
  if (['pending', 'in_process', 'in_mediation', 'authorized', 'pendente', 'em_analise'].includes(v)) return 'pendente';
  if (['rejected', 'failure', 'failed', 'cancelled', 'canceled', 'recusado', 'reprovado', 'null', ''].includes(v.replace(/\s/g, ''))) {
    return 'nao_concluido';
  }
  if (v === 'null') return 'nao_concluido';
  /* Status desconhecido não vira estado visual (nada a prometer). */
  return null;
}

/** Só monta o retorno quando há pedido nosso (external_reference) e uma
 *  situação reconhecida. Qualquer outra combinação volta null: nada aparece. */
export function lerRetornoDoPagamento(search: string): RetornoPagamento | null {
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const pedidoId = String(params.get('external_reference') || '').trim();
    if (!pedidoId) return null;
    const situacao = situacaoDoRetorno(params.get('collection_status') || params.get('status'));
    if (!situacao) return null;
    return { pedidoId: pedidoId.slice(0, 80), situacao };
  } catch {
    return null;
  }
}

const PARAMETROS_RETORNO = [
  'external_reference', 'collection_status', 'status', 'collection_id', 'payment_id',
  'preference_id', 'payment_type', 'merchant_order_id', 'processing_mode', 'intent',
];

/** Tira os parâmetros do retorno da barra de endereço, sem recarregar e sem
 *  mexer em hash: um F5 depois do retorno abre a home limpa, sem reexibir. */
export function limparParametrosDeRetorno(): boolean {
  if (typeof window === 'undefined' || !window.location?.search) return false;
  try {
    const params = new URLSearchParams(window.location.search);
    let mudou = false;
    PARAMETROS_RETORNO.forEach((p) => { if (params.has(p)) { params.delete(p); mudou = true; } });
    if (!mudou) return false;
    const restante = params.toString();
    const destino = window.location.pathname + (restante ? `?${restante}` : '') + (window.location.hash || '');
    window.history.replaceState(null, '', destino);
    return true;
  } catch {
    return false;
  }
}
