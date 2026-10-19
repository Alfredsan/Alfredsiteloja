/* Arrastar para remover (005a-1, 3.3). Mesmo limiar da v5: mais de 110 px
   para a esquerda, ou arraste rápido (velocidade < -600) para a esquerda.
   Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deveRemoverNoArraste } from '../src/lib/arraste';

test('arrastar mais de 110 px para a esquerda remove', () => {
  assert.equal(deveRemoverNoArraste(-111, 0), true);
});

test('arrastar exatamente 110 px não remove', () => {
  assert.equal(deveRemoverNoArraste(-110, 0), false);
});

test('arraste rápido para a esquerda remove mesmo sendo curto', () => {
  assert.equal(deveRemoverNoArraste(-60, -700), true);
});

test('arraste lento e curto para a esquerda não remove', () => {
  assert.equal(deveRemoverNoArraste(-60, -100), false);
});

test('arrastar para a direita nunca remove', () => {
  assert.equal(deveRemoverNoArraste(200, 900), false);
});
