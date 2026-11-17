/* agendarOcioso (P2d): usa requestIdleCallback quando existe e cai num setTimeout quando não existe (Safari).
   Rodar: npm test */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { agendarOcioso } from '../src/lib/ocioso';

describe('agendarOcioso', () => {
  it('com requestIdleCallback: usa ele, com prazo, e o cancelamento chama cancelIdleCallback', () => {
    const chamadas: string[] = [];
    const j = {
      requestIdleCallback: (cb: () => void, o?: { timeout: number }) => { chamadas.push(`idle:${o?.timeout}`); cb(); return 7; },
      cancelIdleCallback: (id: number) => { chamadas.push(`cancela:${id}`); },
      setTimeout: () => { chamadas.push('timeout'); return 1; },
      clearTimeout: () => { chamadas.push('limpa'); },
    };
    let rodou = 0;
    const cancela = agendarOcioso(() => { rodou++; }, j);
    cancela();
    assert.equal(rodou, 1);
    assert.deepEqual(chamadas, ['idle:2000', 'cancela:7']);
  });

  it('sem requestIdleCallback (Safari): cai no setTimeout com a espera dada, e o cancelamento limpa o timer', () => {
    const chamadas: string[] = [];
    const j = {
      setTimeout: (cb: () => void, ms: number) => { chamadas.push(`timeout:${ms}`); cb(); return 42; },
      clearTimeout: (id: unknown) => { chamadas.push(`limpa:${String(id)}`); },
    };
    let rodou = 0;
    const cancela = agendarOcioso(() => { rodou++; }, j, 250);
    cancela();
    assert.equal(rodou, 1);
    assert.deepEqual(chamadas, ['timeout:250', 'limpa:42']);
  });

  it('cancelar antes de rodar impede a execução (timer real)', async () => {
    let rodou = 0;
    const cancela = agendarOcioso(() => { rodou++; }, { setTimeout: (cb, ms) => globalThis.setTimeout(cb, ms), clearTimeout: (id) => globalThis.clearTimeout(id as NodeJS.Timeout) }, 10);
    cancela();
    await new Promise((r) => globalThis.setTimeout(r, 40));
    assert.equal(rodou, 0);
  });
});
