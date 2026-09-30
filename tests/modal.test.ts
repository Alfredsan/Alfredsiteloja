import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deveRecolherFoto } from '../src/lib/modal';

test('deveRecolherFoto: não recolhe se scrollY <= 72 (foto não recolhida)', () => {
  assert.equal(deveRecolherFoto(0, false), false);
  assert.equal(deveRecolherFoto(50, false), false);
  assert.equal(deveRecolherFoto(72, false), false);
});

test('deveRecolherFoto: recolhe se scrollY > 72 (foto não recolhida)', () => {
  assert.equal(deveRecolherFoto(73, false), true);
  assert.equal(deveRecolherFoto(200, false), true);
});

test('deveRecolherFoto: mantém recolhida se scrollY > 16 (foto recolhida)', () => {
  assert.equal(deveRecolherFoto(17, true), true);
  assert.equal(deveRecolherFoto(100, true), true);
});

test('deveRecolherFoto: volta a mostrar se scrollY <= 16 (foto recolhida)', () => {
  assert.equal(deveRecolherFoto(0, true), false);
  assert.equal(deveRecolherFoto(16, true), false);
});

test('deveRecolherFoto: histerese em scrollY 16-72', () => {
  assert.equal(deveRecolherFoto(50, false), false, 'a 50px, não recolhe (ainda não atingiu 72)');
  assert.equal(deveRecolherFoto(73, false), true, 'a 73px, recolhe');
  assert.equal(deveRecolherFoto(50, true), true, 'a 50px já recolhida, mantém recolhida');
  assert.equal(deveRecolherFoto(16, true), false, 'a 16px recolhida, volta ao normal');
});
