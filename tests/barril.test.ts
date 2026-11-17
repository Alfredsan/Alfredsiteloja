/* Barril 3D (P2d): src/lib/barril.ts comparado com a PRÓPRIA v5. Os valores esperados não são escritos à mão: vêm de
   tests/fixtures/barril-v5.json, gravado por scripts/gerar-esperado-barril.ts, que executa o código da v5 (as funções do
   useTransform, raio, indiceDe, girar e trazer). Com a referência na máquina, a v5 é executada de novo aqui e o arquivo
   tem de estar em dia.
   Cores: o app troca as cores escritas nas sombras e no reflexo por variáveis do globals.css (ADR-021). O teste faz a
   mesma troca no texto da v5 antes de comparar; não há outra diferença.
   Rodar: npm test */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import esperado from './fixtures/barril-v5.json';
import { caminhoDaReferencia } from '../scripts/gerar-esperado-bebidas';
import { gerarEsperadoBarril } from '../scripts/gerar-esperado-barril';
import {
  ESCALAS_DA_GARRAFA, DISTANCIAS_DA_GARRAFA, OPACIDADES_DA_GARRAFA,
  alvoAoGirar, alvoAoTrazer, anguloDaFace, distanciaDaGarrafa, escalaDaFace, filtroDaFace, indiceDaFrente, medidasDoBarril,
  opacidadeDaFace, opacidadeDoReflexo, passoDoBarril, proximidadeDaFace, raioDoBarril, reflexoDaFace, senoDaFace,
  sombraDaFace, toqueDaFace, toqueDaGarrafa,
} from '../src/lib/barril';

const V5 = esperado.v5;
/** As cores que a v5 escreve nas sombras e no reflexo viram variáveis no app. */
const comVariaveis = (t: string) => t.replace(/rgb\(0 0 0 \//g, 'rgb(var(--barril-sombra) /')
  .replace(/rgb\(255 255 255 \//g, 'rgb(var(--barril-brilho) /').replace(/#F0C060/g, 'var(--barril-anel)');

describe('o arquivo de valores esperados é a v5 executada', () => {
  const arq = caminhoDaReferencia();
  it('executar a v5 agora dá o mesmo arquivo (pulado sem SITE_ORIGEM, como no CI)', { skip: !arq && 'sem a referência nesta máquina' }, () => {
    assert.deepEqual(JSON.parse(JSON.stringify(gerarEsperadoBarril(readFileSync(arq!, 'utf8')))), V5);
  });
  it('o fixture tem a grade inteira (17 ângulos, 4 estados do barril)', () => {
    assert.equal(V5.faces.length, 17);
    assert.equal(V5.estados.length, 4);
  });
});

describe('cartão (desktop): o que sai do ângulo', () => {
  for (const f of V5.faces) {
    it(`${f.angulo}°`, () => {
      const c = proximidadeDaFace(f.angulo), sn = senoDaFace(f.angulo);
      assert.equal(c, f.proximidade);
      assert.equal(sn, f.seno);
      assert.equal(escalaDaFace(c), f.escala);
      assert.equal(opacidadeDaFace(c), f.opacidade);
      assert.equal(filtroDaFace(c), f.filtro);
      assert.equal(sombraDaFace(sn, false), comVariaveis(f.sombra));
      assert.equal(sombraDaFace(sn, true), comVariaveis(f.sombraMax));
      assert.equal(reflexoDaFace(sn), comVariaveis(f.reflexo));
      assert.equal(opacidadeDoReflexo(c), f.opacidadeDoReflexo);
      assert.equal(toqueDaFace(c), f.toque);
    });
  }
  it('o ângulo do cartão i é i * passo + rotação', () => assert.equal(anguloDaFace(3, 30, -45), 45));
});

describe('garrafa (celular): distância ao centro e pontos de parada', () => {
  it('a distância e o toque são os da v5', () => {
    for (const g of V5.garrafas) {
      const d = distanciaDaGarrafa(g.angulo, 360 / g.n);
      assert.equal(d, g.distancia);
      assert.equal(toqueDaGarrafa(d), g.toque);
    }
  });
  it('os pontos de escala e opacidade são os da v5', () => {
    assert.equal(JSON.stringify([...DISTANCIAS_DA_GARRAFA]).replace(/,/g, ', '), V5.garrafaPontos.distancias);
    assert.equal(JSON.stringify([...ESCALAS_DA_GARRAFA]).replace(/,/g, ', '), V5.garrafaPontos.escala);
    assert.equal(JSON.stringify([...OPACIDADES_DA_GARRAFA]).replace(/,/g, ', '), V5.garrafaPontos.opacidade);
  });
});

describe('barril: medidas, raio, cartão da frente, girar e trazer', () => {
  for (const e of V5.estados) {
    describe(`${e.n} bebidas, ${e.celular ? 'celular' : 'desktop'} (largura ${e.w})`, () => {
      it('medidas, passo e raio', () => {
        assert.deepEqual(medidasDoBarril(e.celular), { w: e.w, h: e.h });
        assert.equal(passoDoBarril(e.n), e.passo);
        assert.equal(raioDoBarril(e.n, e.w), e.raio);
      });
      for (const a of e.porAlvo) {
        it(`alvo ${a.alvo}°: frente, girar e trazer`, () => {
          assert.equal(indiceDaFrente(a.alvo, e.passo, e.n), a.frente);
          // `===` e não Object.is: a v5 devolve -0 em alguns destinos e o JSON do fixture guarda 0 (para o giro dá no mesmo).
          for (const g of a.girar) assert.ok(alvoAoGirar(a.alvo, e.passo, g.d) === g.para, `girar ${g.d}`);
          for (const t of a.trazer) assert.ok(alvoAoTrazer(a.alvo, e.passo, e.n, t.i) === t.para, `trazer ${t.i}`);
        });
      }
    });
  }
});
