import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deveRecolherFoto } from '@/lib/modal';

test('deveRecolherFoto: abre quando scrollTop é zero', () => {
  assert.equal(deveRecolherFoto(0, true), false);
  assert.equal(deveRecolherFoto(0, false), false);
});

test('deveRecolherFoto: recolhe quando passa threshold de 72 e está aberto', () => {
  assert.equal(deveRecolherFoto(72, false), false);
  assert.equal(deveRecolherFoto(73, false), true);
});

test('deveRecolherFoto: mantém recolhido enquanto scrollTop > 16', () => {
  assert.equal(deveRecolherFoto(50, true), true);
  assert.equal(deveRecolherFoto(17, true), true);
});

test('deveRecolherFoto: abre quando scrollTop <= 16 e está recolhido', () => {
  assert.equal(deveRecolherFoto(16, true), false);
  assert.equal(deveRecolherFoto(15, true), false);
});

test('deveRecolherFoto: implementa histerese correta - 72 para fechar, 16 para abrir', () => {
  let recolhida = false;

  recolhida = deveRecolherFoto(70, recolhida);
  assert.equal(recolhida, false);

  recolhida = deveRecolherFoto(73, recolhida);
  assert.equal(recolhida, true);

  recolhida = deveRecolherFoto(50, recolhida);
  assert.equal(recolhida, true);

  recolhida = deveRecolherFoto(16, recolhida);
  assert.equal(recolhida, false);

  recolhida = deveRecolherFoto(72, recolhida);
  assert.equal(recolhida, false);

  recolhida = deveRecolherFoto(73, recolhida);
  assert.equal(recolhida, true);
});
