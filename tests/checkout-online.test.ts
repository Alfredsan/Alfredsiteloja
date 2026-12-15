import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { consultarDisponibilidade } from '@/lib/checkoutDisponibilidade';
import { lerRetornoDoPagamento, situacaoDoRetorno } from '@/lib/checkoutRetorno';
import { isoDoAgendamento } from '@/lib/agendamentoIso';

describe('checkoutDisponibilidade', () => {
  const resposta = (dados: unknown, ok = true) => ({ ok, json: async () => dados });

  it('só o literal habilitado:true liga', async () => {
    assert.equal(await consultarDisponibilidade(async () => resposta({ habilitado: true })), true);
  });

  it('habilitado:false desliga', async () => {
    assert.equal(await consultarDisponibilidade(async () => resposta({ habilitado: false })), false);
  });

  it('flag como string não liga (comparação estrita)', async () => {
    assert.equal(await consultarDisponibilidade(async () => resposta({ habilitado: 'true' })), false);
  });

  it('JSON malformado desliga', async () => {
    assert.equal(await consultarDisponibilidade(async () => resposta(null)), false);
  });

  it('rota 404 (backend sem o endpoint ainda) desliga', async () => {
    assert.equal(await consultarDisponibilidade(async () => ({ ok: false, json: async () => ({}) })), false);
  });

  it('falha de rede desliga sem estourar', async () => {
    assert.equal(await consultarDisponibilidade(async () => { throw new Error('rede'); }), false);
  });
});

describe('checkoutRetorno', () => {
  it('classifica os status do Mercado Pago', () => {
    assert.equal(situacaoDoRetorno('approved'), 'aprovado');
    assert.equal(situacaoDoRetorno('pending'), 'pendente');
    assert.equal(situacaoDoRetorno('in_process'), 'pendente');
    assert.equal(situacaoDoRetorno('rejected'), 'nao_concluido');
    assert.equal(situacaoDoRetorno('failure'), 'nao_concluido');
    assert.equal(situacaoDoRetorno(''), null);
    assert.equal(situacaoDoRetorno('status_estranho'), null);
    assert.equal(situacaoDoRetorno(null), null);
  });

  it('monta o retorno com external_reference + status reconhecido', () => {
    const r = lerRetornoDoPagamento('?external_reference=a1b2c3d4-5678&collection_status=approved&payment_id=999');
    assert.deepEqual(r, { pedidoId: 'a1b2c3d4-5678', situacao: 'aprovado' });
  });

  it('status moderno também funciona', () => {
    const r = lerRetornoDoPagamento('?external_reference=x&status=pending');
    assert.equal(r?.situacao, 'pendente');
  });

  it('sem external_reference não abre a folha', () => {
    assert.equal(lerRetornoDoPagamento('?collection_status=approved'), null);
  });

  it('status desconhecido não abre a folha (nada a prometer)', () => {
    assert.equal(lerRetornoDoPagamento('?external_reference=x&status=whatever'), null);
  });

  it('search vazia/tortuosa devolve null sem lançar', () => {
    assert.equal(lerRetornoDoPagamento(''), null);
    assert.equal(lerRetornoDoPagamento('%zz-invalid?'), null);
  });
});

describe('agendamentoIso', () => {
  it('hoje, no fuso da loja, vira ISO com offset', () => {
    const iso = isoDoAgendamento({ quando: 'hoje', horario: '18:00' }, 'America/Sao_Paulo', new Date('2026-12-15T12:00:00Z')) as string;
    assert.ok(iso.startsWith('2026-12-15T18:00:00'), `data civil deve ser 15/12: ${iso}`);
    assert.match(iso, /[+-]\d{2}:\d{2}$/);
  });

  it('amanhã desloca um dia', () => {
    const iso = isoDoAgendamento({ quando: 'amanhã', horario: '18:30' }, 'America/Sao_Paulo', new Date('2026-12-15T20:00:00Z')) as string;
    assert.ok(iso.startsWith('2026-12-16T18:30:00'), iso);
  });

  it('sem agendamento devolve null (pedido para agora)', () => {
    assert.equal(isoDoAgendamento(null, 'America/Sao_Paulo'), null);
    assert.equal(isoDoAgendamento({ quando: 'hoje', horario: '' }, 'America/Sao_Paulo'), null);
  });
});
