/* P2a: decisão do semFundo e checagem dos cantos transparentes (v5 nova, linhas 970-995).
   A v5 desenha a imagem num canvas de 24×24 e olha o alfa dos 4 cantos; aqui a conta é feita sobre o array RGBA. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cantosTransparentes, semFundoInicial, precisaDetectar, LADO_AMOSTRA, LIMITE_ALFA } from '@/lib/foto';

/** Imagem lado×lado toda opaca (alfa 255), com o alfa de cada canto trocado pelos valores dados (NO, NE, SO, SE). */
function imagem(cantos: [number, number, number, number], lado = LADO_AMOSTRA): Uint8ClampedArray {
  const d = new Uint8ClampedArray(lado * lado * 4).fill(255);
  const alfa = (x: number, y: number, v: number) => { d[(y * lado + x) * 4 + 3] = v; };
  alfa(0, 0, cantos[0]); alfa(lado - 1, 0, cantos[1]); alfa(0, lado - 1, cantos[2]); alfa(lado - 1, lado - 1, cantos[3]);
  return d;
}

describe('cantosTransparentes', () => {
  it('os 4 cantos transparentes (alfa 0): true', () => {
    assert.equal(cantosTransparentes(imagem([0, 0, 0, 0])), true);
  });

  it('um canto opaco basta para dar false, em qualquer um dos quatro', () => {
    for (let i = 0; i < 4; i++) {
      const c: [number, number, number, number] = [0, 0, 0, 0];
      c[i] = 255;
      assert.equal(cantosTransparentes(imagem(c)), false, `canto ${i}`);
    }
  });

  it('o limite é alfa < 200: 199 ainda é transparente e 200 já não é', () => {
    assert.equal(LIMITE_ALFA, 200);
    assert.equal(cantosTransparentes(imagem([199, 199, 199, 199])), true);
    assert.equal(cantosTransparentes(imagem([199, 199, 199, 200])), false);
  });

  it('só olha os cantos: o miolo opaco não muda o resultado', () => {
    const d = imagem([0, 0, 0, 0]);
    d[(12 * LADO_AMOSTRA + 12) * 4 + 3] = 255;
    assert.equal(cantosTransparentes(d), true);
  });

  it('foto inteira opaca (as fotos antigas, sem alfa): false', () => {
    assert.equal(cantosTransparentes(new Uint8ClampedArray(LADO_AMOSTRA * LADO_AMOSTRA * 4).fill(255)), false);
  });

  it('aceita outro lado de amostra', () => {
    assert.equal(cantosTransparentes(imagem([0, 0, 0, 0], 8), 8), true);
    assert.equal(cantosTransparentes(imagem([0, 0, 0, 255], 8), 8), false);
  });

  it('array curto demais (leitura que falhou): false, como o try/catch da v5', () => {
    assert.equal(cantosTransparentes(new Uint8ClampedArray(10)), false);
    assert.equal(cantosTransparentes(new Uint8ClampedArray(0)), false);
  });
});

describe('semFundoInicial', () => {
  it('a marca do dado vale por si', () => {
    assert.equal(semFundoInicial(true, undefined), true);
    assert.equal(semFundoInicial(true, false), true);
  });

  it('sem a marca, vale a detecção já guardada (a v5 guarda por imageId)', () => {
    assert.equal(semFundoInicial(false, true), true);
    assert.equal(semFundoInicial(undefined, true), true);
  });

  it('sem marca e sem detecção positiva: false', () => {
    assert.equal(semFundoInicial(undefined, undefined), false);
    assert.equal(semFundoInicial(false, false), false);
    assert.equal(semFundoInicial(undefined, false), false);
  });
});

describe('precisaDetectar', () => {
  it('só detecta quando não há marca e ainda não houve detecção para essa foto', () => {
    assert.equal(precisaDetectar(undefined, undefined), true);
    assert.equal(precisaDetectar(false, undefined), true);
  });

  it('com a marca do dado, não detecta (a marca manda)', () => {
    assert.equal(precisaDetectar(true, undefined), false);
  });

  it('já detectada (true ou false), não detecta de novo', () => {
    assert.equal(precisaDetectar(undefined, true), false);
    assert.equal(precisaDetectar(undefined, false), false);
  });
});
