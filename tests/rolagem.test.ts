import { test } from 'node:test';
import assert from 'node:assert/strict';
import { travarRolagem } from '@/lib/rolagem';

/* O módulo só toca em window/document quando travarRolagem() é chamado,
   então um DOM falso mínimo antes das chamadas basta para testar em Node. */
const estiloBody: Record<string, string> = {};
const chamadasScrollTo: Array<{ top: number; behavior?: string }> = [];
let scrollYFalso = 0;

(globalThis as any).window = {
  get scrollY() { return scrollYFalso; },
  scrollTo: (opcoes: { top: number; behavior?: string }) => { chamadasScrollTo.push(opcoes); },
};
(globalThis as any).document = { body: { style: estiloBody } };

test('rolagem: travar 2x e destravar 1x mantém a página travada', () => {
  scrollYFalso = 480;
  const destravar1 = travarRolagem();
  const destravar2 = travarRolagem();

  destravar1(); // ainda há um consumidor aberto

  assert.equal(estiloBody.position, 'fixed');
  assert.equal(estiloBody.top, '-480px');

  destravar2(); // último a fechar destrava
  assert.equal(estiloBody.position, '');
});

test('rolagem: destravar a última volta exatamente ao scrollY salvo', () => {
  scrollYFalso = 1234;
  chamadasScrollTo.length = 0;

  const destravar1 = travarRolagem();
  const destravar2 = travarRolagem();

  destravar1();
  assert.equal(chamadasScrollTo.length, 0); // ninguém foi solto ainda

  destravar2();
  assert.deepEqual(chamadasScrollTo, [{ top: 1234, behavior: 'instant' }]);
});

test('rolagem: destravar a mesma função 2x não conta nem rola de novo', () => {
  scrollYFalso = 55;
  chamadasScrollTo.length = 0;

  const destravar = travarRolagem();
  destravar();
  destravar(); // chamada repetida é ignorada

  assert.equal(chamadasScrollTo.length, 1);
  assert.equal(chamadasScrollTo[0].top, 55);
});
