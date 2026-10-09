/* T19 — admin da loja: o que o dono digita só é gravado se estiver válido.
   Critérios de aceite: WhatsApp sem dígitos ou horário mal formatado não salvam
   e mostram o erro; mudar o horário muda o aberto/fechado do site. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dados from '../src/data/cardapio.json';
import type { Cardapio, Loja } from '../src/types/cardapio';
import { validarLoja, lojaParaBanco } from '../src/lib/validarLoja';
import { montarCardapio } from '../src/lib/cardapioSupabase';
import { statusLoja } from '../src/lib/hours';

const D = dados as unknown as Cardapio;
const copia = (): Loja => JSON.parse(JSON.stringify(D.loja));

test('a loja atual do cardápio é válida', () => {
  const r = validarLoja(copia());
  assert.equal(r.ok, true);
});

test('WhatsApp sem dígitos não salva', () => {
  const l = copia(); l.whatsapp = 'whats da loja';
  const r = validarLoja(l);
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.erros.whatsapp, /WhatsApp/);
});

test('WhatsApp sem 55 e DDD não salva; com máscara é limpo', () => {
  const l = copia(); l.whatsapp = '99844-2939';
  const r = validarLoja(l);
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.erros.whatsapp);

  const m = copia(); m.whatsapp = '+55 (27) 99844-2939';
  const r2 = validarLoja(m);
  assert.equal(r2.ok, true);
  if (r2.ok) assert.equal(r2.loja.whatsapp, '5527998442939');
});

test('horário mal formatado não salva e aponta o dia', () => {
  const l = copia(); l.semana[2] = [['18h', '23:30']];
  const r = validarLoja(l);
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.erros['semana.2.0'], /HH:MM|horário/i);

  const l2 = copia(); l2.semana[5] = [['18:00', '24:10']];
  assert.equal(validarLoja(l2).ok, false);
});

test('faixa com início igual ao fim não salva', () => {
  const l = copia(); l.semana[0] = [['18:00', '18:00']];
  const r = validarLoja(l);
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.erros['semana.0.0']);
});

test('dia sem faixa é fechado e é válido', () => {
  const l = copia(); l.semana[1] = [];
  assert.equal(validarLoja(l).ok, true);
});

test('nome vazio, valores negativos e tempos invertidos não salvam', () => {
  const l = copia();
  l.nome = '   '; l.pedidoMinimo = -1; l.taxaServico = Number.NaN; l.entregaMin = 60; l.entregaMax = 30;
  const r = validarLoja(l);
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.ok(r.erros.nome);
    assert.ok(r.erros.pedidoMinimo);
    assert.ok(r.erros.taxaServico);
    assert.ok(r.erros.entregaMax);
  }
});

test('precisa atender de pelo menos um jeito', () => {
  const l = copia(); l.atendeSalao = false; l.atendeRetirada = false; l.atendeDelivery = false;
  const r = validarLoja(l);
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.erros.servicos);
});

test('Instagram precisa ser um endereço https (ou vazio)', () => {
  const l = copia(); l.instagram = 'instagram.com/x';
  assert.equal(validarLoja(l).ok, false);
  const v = copia(); v.instagram = '';
  assert.equal(validarLoja(v).ok, true);
});

test('textos chegam aparados', () => {
  const l = copia(); l.nome = '  Pizzaria Chefe Paulista  ';
  const r = validarLoja(l);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.loja.nome, 'Pizzaria Chefe Paulista');
});

test('gravar e ler de volta devolve a mesma loja (ida e volta pelo banco)', () => {
  const r = validarLoja(copia());
  assert.ok(r.ok);
  if (!r.ok) return;
  const { loja, horarios } = lojaParaBanco(r.loja);
  const volta = montarCardapio({ categorias: [], loja: [loja], horarios, bairros: [], cupons: [] }).loja;
  assert.deepEqual(volta, D.loja);
});

test('mudar o horário no painel muda o aberto/fechado do site', () => {
  /* quarta-feira 30/09/2026 às 15h: fechada com o horário de hoje (18h–23h30) */
  const agora = new Date('2026-09-30T15:00:00-03:00');
  assert.equal(statusLoja(D.loja, agora).aberta, false);

  const l = copia(); l.semana[3] = [['11:00', '23:30']];
  const r = validarLoja(l);
  assert.ok(r.ok);
  if (!r.ok) return;
  const { loja, horarios } = lojaParaBanco(r.loja);
  const lida = montarCardapio({ categorias: [], loja: [loja], horarios, bairros: [], cupons: [] }).loja;
  assert.equal(statusLoja(lida, agora).aberta, true);
});
