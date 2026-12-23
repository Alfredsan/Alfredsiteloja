// Regras do aviso de pagamento (PR A): chave de repetição, conferência do pagamento consultado e transição de status.
// Funções puras. O corpo do aviso nunca decide nada: só o pagamento consultado no provedor, conferido aqui.

import type { PagamentoConsultado, StatusPagamento, StatusPedido } from '@/lib/payments/tipos';

/** Máximo de parcelas no crédito por faixa do total cobrado (ADR-085). 1x existe sempre; os juros são do comprador. */
const FAIXAS_PARCELAS = [
  { ateCentavos: 15000, maximo: 3 },
  { ateCentavos: 30000, maximo: 5 },
  { ateCentavos: Infinity, maximo: 6 },
];

/** Valor mínimo de cada parcela, em centavos. PENDENTE de decisão do Alfredo (ADR-085): null = sem mínimo. */
export const PARCELA_MINIMA_CENTAVOS: number | null = null;

/**
 * Máximo de parcelas para o total efetivamente cobrado (itens, frete e taxa, menos descontos), sem os juros.
 * A criação da cobrança e a conferência do pagamento usam esta mesma função. Total inválido fica só com 1x.
 */
export function parcelasMaximas(totalCentavos: number, minimaCentavos: number | null = PARCELA_MINIMA_CENTAVOS): number {
  if (!Number.isSafeInteger(totalCentavos) || totalCentavos <= 0) return 1;
  const { maximo } = FAIXAS_PARCELAS.find((f) => totalCentavos <= f.ateCentavos)!;
  if (minimaCentavos === null) return maximo;
  return Math.max(1, Math.min(maximo, Math.floor(totalCentavos / minimaCentavos)));
}

/**
 * Chave de repetição do evento (eventos_pagamento.evento_id, única no banco).
 * É formada pelo pagamento e pelo status REAL consultado, não pelo x-request-id: o provedor reenvia o mesmo aviso
 * com outro x-request-id, e a chave antiga deixava o reenvio passar. Com o status na chave, o reenvio é recusado
 * pelo banco, e uma mudança de verdade (pendente → pago → estornado) gera um evento novo.
 */
export function chaveEvento(pagamentoId: string, status: StatusPagamento): string {
  return `mp:payment:${pagamentoId}:${status}`;
}

export interface Esperado {
  externalReference: string;
  totalCentavos: number;
  collectorId: string;
}

export type MotivoDivergencia =
  | 'referencia'
  | 'valor_ausente'
  | 'valor'
  | 'moeda'
  | 'vendedor'
  | 'meio_de_pagamento'
  | 'parcelas';

/**
 * Confere o pagamento consultado contra o pedido. Campo ausente é divergência (antes, valor ausente passava).
 * Meio aceito online: Pix (bank_transfer/pix) ou crédito até o máximo da faixa. Débito, boleto, saldo e outros: divergência.
 */
export function conferirPagamento(pag: PagamentoConsultado, esperado: Esperado): MotivoDivergencia[] {
  const motivos: MotivoDivergencia[] = [];
  if (pag.externalReference !== esperado.externalReference) motivos.push('referencia');
  if (pag.valorCentavos === null) motivos.push('valor_ausente');
  else if (pag.valorCentavos !== esperado.totalCentavos) motivos.push('valor');
  if (pag.moeda !== 'BRL') motivos.push('moeda');
  if (pag.collectorId === null || pag.collectorId !== esperado.collectorId) motivos.push('vendedor');
  // O meio só se confere quando o pagamento foi feito; um pagamento recusado ou pendente pode vir sem ele.
  if (pag.status === 'pago' || pag.status === 'estornado') {
    const pix = pag.tipoPagamento === 'bank_transfer' && pag.metodoPagamento === 'pix';
    const credito = pag.tipoPagamento === 'credit_card';
    if (!pix && !credito) motivos.push('meio_de_pagamento');
    if (credito && (pag.parcelas === null || pag.parcelas < 1 || pag.parcelas > parcelasMaximas(esperado.totalCentavos))) motivos.push('parcelas');
  }
  return motivos;
}

export type Decisao =
  | { aplicar: false; motivo: 'sem_mudanca' | 'aguardando' | 'ja_pago' | 'final' }
  /** Pago num pedido já encerrado (expirado, cancelado, recusado): não vira pago sozinho; vai para o painel. */
  | { aplicar: false; motivo: 'pago_em_pedido_final'; atencao: true }
  | { aplicar: true; status: StatusPagamento; atencao: boolean };

/**
 * O que fazer com o status real, dado o status atual do pedido.
 * - pago: confirma só um pedido aguardando pagamento.
 * - estornado (refunded ou charged_back) depois de pago: aplica e pede atenção (MP-02: reembolso e contestação
 *   têm fluxo próprio; o painel mostra). Antes, era ignorado.
 * - recusado, cancelado, expirado: só sobre pedido aguardando; nunca desfazem um pago.
 * - pendente e em análise: não mudam nada.
 * - Pedido já em estado final (recusado, cancelado, expirado, estornado): nada muda. Pago depois disso não reabre o
 *   pedido sozinho e pede atenção: o dinheiro entrou num pedido que não será feito (devolver ou retomar é decisão
 *   humana, MP-02).
 */
export function decidirTransicao(atual: StatusPedido, real: StatusPagamento): Decisao {
  if (real === 'pendente' || real === 'em_analise') return { aplicar: false, motivo: 'aguardando' };
  if (atual === 'aguardando_pagamento') {
    if (real === 'estornado') return { aplicar: true, status: 'estornado', atencao: true };
    return { aplicar: true, status: real, atencao: false };
  }
  if (atual === 'pago') {
    if (real === 'pago') return { aplicar: false, motivo: 'sem_mudanca' };
    if (real === 'estornado') return { aplicar: true, status: 'estornado', atencao: true };
    return { aplicar: false, motivo: 'ja_pago' };
  }
  if (real === 'pago') return { aplicar: false, motivo: 'pago_em_pedido_final', atencao: true };
  return { aplicar: false, motivo: 'final' };
}
