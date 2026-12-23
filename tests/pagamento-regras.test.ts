/* Checkout PR A — regras do aviso: chave de repetição, conferência do pagamento e transição de status.
   Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chaveEvento, conferirPagamento, decidirTransicao, parcelasMaximas, TOTAL_MINIMO_PARCELAR_CENTAVOS } from '../src/lib/payments/regras';
import type { PagamentoConsultado, StatusPagamento, StatusPedido } from '../src/lib/payments/tipos';

const ESPERADO = { externalReference: 'ref-1', totalCentavos: 5299, collectorId: '123456' };

function pag(over: Partial<PagamentoConsultado> = {}): PagamentoConsultado {
  return {
    id: '1', status: 'pago', statusProvedor: 'approved', externalReference: 'ref-1', valorCentavos: 5299, moeda: 'BRL',
    collectorId: '123456', tipoPagamento: 'bank_transfer', metodoPagamento: 'pix', parcelas: 1, ...over,
  };
}

test('chave do evento: mesma para o mesmo pagamento e status; muda quando o status real muda', () => {
  assert.equal(chaveEvento('987', 'pago'), chaveEvento('987', 'pago'));
  assert.notEqual(chaveEvento('987', 'pendente'), chaveEvento('987', 'pago'));
  assert.notEqual(chaveEvento('987', 'pago'), chaveEvento('987', 'estornado'));
  assert.doesNotMatch(chaveEvento('987', 'pago'), /req/);
});

// ---------- parcelamento por valor (ADR-085) ----------

const FRONTEIRAS: Array<[totalCentavos: number, maximo: number]> = [
  [100, 1],
  [4999, 1],
  [5000, 3],
  [5299, 3],
  [15000, 3],
  [15001, 5],
  [30000, 5],
  [30001, 6],
  [1000000, 6],
];

test('parcelas: abaixo de R$ 50,00 só 1x; até R$ 150,00, 3x; de R$ 150,01 a R$ 300,00, 5x; acima, 6x', () => {
  for (const [total, maximo] of FRONTEIRAS) assert.equal(parcelasMaximas(total), maximo, `total ${total}`);
});

test('parcelas: total inválido fica só com 1x', () => {
  for (const total of [0, -1, 15000.5, NaN, Infinity]) assert.equal(parcelasMaximas(total), 1, `total ${total}`);
});

test('parcelas: o total mínimo para parcelar é R$ 50,00 (provisório, ADR-085)', () => {
  assert.equal(TOTAL_MINIMO_PARCELAR_CENTAVOS, 5000);
});

test('conferência: Pix e crédito até o máximo da faixa, com tudo batendo, não têm divergência', () => {
  assert.deepEqual(conferirPagamento(pag(), ESPERADO), []);
  for (const [total, maximo] of FRONTEIRAS) {
    for (const parcelas of [1, maximo]) {
      const p = pag({ tipoPagamento: 'credit_card', metodoPagamento: 'master', valorCentavos: total, parcelas });
      assert.deepEqual(conferirPagamento(p, { ...ESPERADO, totalCentavos: total }), [], `total ${total} em ${parcelas}x`);
    }
  }
});

test('conferência: uma parcela acima do máximo da faixa é divergência', () => {
  for (const [total, maximo] of FRONTEIRAS) {
    const p = pag({ tipoPagamento: 'credit_card', metodoPagamento: 'master', valorCentavos: total, parcelas: maximo + 1 });
    assert.deepEqual(conferirPagamento(p, { ...ESPERADO, totalCentavos: total }), ['parcelas'], `total ${total}`);
  }
});

test('conferência: 2x só vale a partir do total mínimo para parcelar', () => {
  const em2x = (total: number) => conferirPagamento(
    pag({ tipoPagamento: 'credit_card', metodoPagamento: 'visa', valorCentavos: total, parcelas: 2 }), { ...ESPERADO, totalCentavos: total });
  assert.deepEqual(em2x(4999), ['parcelas']);
  assert.deepEqual(em2x(5000), []);
});

test('conferência: a faixa é a do total do pedido, não a do valor que o provedor informou', () => {
  const p = pag({ tipoPagamento: 'credit_card', metodoPagamento: 'visa', valorCentavos: 30001, parcelas: 6 });
  assert.deepEqual(conferirPagamento(p, ESPERADO), ['valor', 'parcelas']);
});

test('conferência: valor ausente, valor, moeda, vendedor e referência divergentes são apontados (antes o valor ausente passava)', () => {
  assert.deepEqual(conferirPagamento(pag({ valorCentavos: null }), ESPERADO), ['valor_ausente']);
  assert.deepEqual(conferirPagamento(pag({ valorCentavos: 5298 }), ESPERADO), ['valor']);
  assert.deepEqual(conferirPagamento(pag({ moeda: null }), ESPERADO), ['moeda']);
  assert.deepEqual(conferirPagamento(pag({ moeda: 'USD' }), ESPERADO), ['moeda']);
  assert.deepEqual(conferirPagamento(pag({ collectorId: null }), ESPERADO), ['vendedor']);
  assert.deepEqual(conferirPagamento(pag({ collectorId: '999' }), ESPERADO), ['vendedor']);
  assert.deepEqual(conferirPagamento(pag({ externalReference: null }), ESPERADO), ['referencia']);
});

test('conferência: débito, boleto, saldo e crédito acima do máximo (ou sem parcelas, ou com zero) são divergência', () => {
  assert.deepEqual(conferirPagamento(pag({ tipoPagamento: 'debit_card', metodoPagamento: 'debvisa' }), ESPERADO), ['meio_de_pagamento']);
  assert.deepEqual(conferirPagamento(pag({ tipoPagamento: 'ticket', metodoPagamento: 'bolbradesco' }), ESPERADO), ['meio_de_pagamento']);
  assert.deepEqual(conferirPagamento(pag({ tipoPagamento: 'account_money', metodoPagamento: 'account_money' }), ESPERADO), ['meio_de_pagamento']);
  assert.deepEqual(conferirPagamento(pag({ tipoPagamento: 'bank_transfer', metodoPagamento: 'ted' }), ESPERADO), ['meio_de_pagamento']);
  assert.deepEqual(conferirPagamento(pag({ tipoPagamento: 'credit_card', metodoPagamento: 'visa', parcelas: 4 }), ESPERADO), ['parcelas']);
  assert.deepEqual(conferirPagamento(pag({ tipoPagamento: 'credit_card', metodoPagamento: 'visa', parcelas: 0 }), ESPERADO), ['parcelas']);
  assert.deepEqual(conferirPagamento(pag({ tipoPagamento: 'credit_card', metodoPagamento: 'visa', parcelas: null }), ESPERADO), ['parcelas']);
  assert.deepEqual(conferirPagamento(pag({ status: 'recusado', tipoPagamento: null, metodoPagamento: null }), ESPERADO), [],
    'pagamento recusado sem meio não é divergência de meio');
});

test('transição: só pago confirma pedido aguardando; pendente e em análise não mudam nada', () => {
  assert.deepEqual(decidirTransicao('aguardando_pagamento', 'pago'), { aplicar: true, status: 'pago', atencao: false });
  assert.deepEqual(decidirTransicao('aguardando_pagamento', 'pendente'), { aplicar: false, motivo: 'aguardando' });
  assert.deepEqual(decidirTransicao('aguardando_pagamento', 'em_analise'), { aplicar: false, motivo: 'aguardando' });
  for (const s of ['recusado', 'cancelado', 'expirado'] as StatusPagamento[]) {
    assert.deepEqual(decidirTransicao('aguardando_pagamento', s), { aplicar: true, status: s, atencao: false });
  }
});

test('transição: estorno ou contestação depois de pago é aplicado e pede atenção (MP-02); nada desfaz um pago', () => {
  assert.deepEqual(decidirTransicao('pago', 'estornado'), { aplicar: true, status: 'estornado', atencao: true });
  assert.deepEqual(decidirTransicao('pago', 'pago'), { aplicar: false, motivo: 'sem_mudanca' });
  for (const s of ['recusado', 'cancelado', 'expirado'] as StatusPagamento[]) {
    assert.deepEqual(decidirTransicao('pago', s), { aplicar: false, motivo: 'ja_pago' });
  }
});

test('transição: pago chegando para pedido encerrado não o reabre e pede atenção', () => {
  for (const atual of ['expirado', 'cancelado', 'recusado', 'estornado'] as StatusPedido[]) {
    assert.deepEqual(decidirTransicao(atual, 'pago'), { aplicar: false, motivo: 'pago_em_pedido_final', atencao: true });
    assert.deepEqual(decidirTransicao(atual, 'cancelado'), { aplicar: false, motivo: 'final' });
  }
});
