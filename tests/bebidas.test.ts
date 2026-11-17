/* Bebidas (P2c): src/lib/bebidas.ts comparado com a PRÓPRIA v5. Os valores esperados não são escritos à mão: vêm de
   tests/fixtures/bebidas-v5.json, gravado por scripts/gerar-esperado-bebidas.ts, que executa o código da v5
   (ehBebida, tierBebida, a troca das categorias, itensBarril e a ordem por volume) sobre o cardapio.json.
   Com a referência na máquina, a v5 é executada de novo aqui e o arquivo tem de estar em dia.
   Rodar: npm test */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import esperado from './fixtures/bebidas-v5.json';
import { caminhoDaReferencia, gerarEsperado, menuDoJson } from '../scripts/gerar-esperado-bebidas';
import { FAIXAS, agruparBebidas, ehBebida, entradasDeBebida, ordenarPorVolume, tierBebida } from '../src/lib/bebidas';

const V5 = esperado.v5;
const MENU = menuDoJson();
const PIZZAS_E_OUTROS = ['combo-1', 'combo-2', 'combo-3', 'chefe-da-casa', 'promo-g', 'comum-g', 'trad-g', 'esp-g', 'doce-g', 'cobertura-extra', 'adicional-ingredientes'];

describe('o arquivo de valores esperados é a v5 executada', () => {
  const arq = caminhoDaReferencia();
  it('executar a v5 agora dá o mesmo arquivo (pulado sem SITE_ORIGEM, como no CI)', { skip: !arq && 'sem a referência nesta máquina' }, () => {
    assert.deepEqual(gerarEsperado(readFileSync(arq!, 'utf8'), MENU), V5);
  });

  it('a v5 dá 3 pequenas, 4 médias, 4 grandes e 1 máxima (12 bebidas)', () => {
    assert.deepEqual(V5.porFaixa, { pequena: 3, media: 4, grande: 4, max: 1 });
    assert.equal(V5.bebidas.length, 12);
  });
});

describe('ehBebida (título da categoria, regex da v5)', () => {
  it('cardapio.json: a mesma resposta da v5 em cada categoria', () => {
    assert.deepEqual(MENU.map((c) => ({ id: c.id, title: c.title, ehBebida: ehBebida(c) })), V5.categorias);
  });

  it('cardapio.json: entram as 12 bebidas (b1 a b12) e nenhuma pizza, combo ou adicional', () => {
    const ids = MENU.filter(ehBebida).flatMap((c) => c.products.map((p) => p.id));
    assert.deepEqual(ids, ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10', 'b11', 'b12']);
    for (const id of PIZZAS_E_OUTROS) assert.ok(!ids.includes(id), `${id} não é bebida`);
  });

  it('banco (categorias lidas do Supabase): as mesmas 3 categorias, as mesmas 12 bebidas, nenhuma pizza', () => {
    assert.ok(esperado.banco, 'falta o bloco "banco" no arquivo (rode: npx tsx scripts/gerar-esperado-bebidas.ts --banco)');
    const cats = esperado.banco.categorias;
    assert.deepEqual(cats.filter(ehBebida).map((c) => c.id), ['c-lata', 'c-15', 'c-2l']);
    const ids = cats.filter(ehBebida).flatMap((c) => c.produtos);
    assert.deepEqual(ids, V5.ordemDoCardapio);
    const fora = cats.filter((c) => !ehBebida(c)).flatMap((c) => c.produtos);
    assert.deepEqual(fora, PIZZAS_E_OUTROS);
  });

  it('banco e cardapio.json têm as mesmas categorias, com os mesmos títulos', () => {
    assert.deepEqual(esperado.banco.categorias.map((c) => [c.id, c.title]), MENU.map((c) => [c.id, c.title]));
  });

  it('categoria sem título não é bebida', () => {
    assert.equal(ehBebida({}), false);
    assert.equal(ehBebida({ title: '' }), false);
  });
});

describe('tierBebida (faixa de volume lida do título)', () => {
  it('cada bebida do cardápio cai na faixa, no volume e no rótulo que a v5 calcula', () => {
    const doApp = ordenarPorVolume(entradasDeBebida(MENU)).map((e) => {
      const t = tierBebida(e);
      return { id: e.id, title: e.title, faixa: t.id, ml: t.ml, vol: t.vol, rot: t.rot };
    });
    assert.deepEqual(doApp, V5.bebidas);
  });

  it('contagem por faixa igual à da v5', () => {
    const cont: Record<string, number> = {};
    for (const id of Object.keys(FAIXAS)) cont[id] = entradasDeBebida(MENU).filter((e) => tierBebida(e).id === id).length;
    assert.deepEqual(cont, V5.porFaixa);
  });

  it('título sem volume: a mesma resposta da v5', () => {
    const t = tierBebida({ title: 'Sem volume no título' });
    assert.deepEqual({ faixa: t.id, ml: t.ml, vol: t.vol }, V5.semVolume);
  });

  it('pontos de corte das faixas e grafias do volume: a mesma resposta da v5 em cada título', () => {
    assert.ok(V5.limiares.length >= 18);
    for (const l of V5.limiares) {
      const t = tierBebida({ title: l.title });
      assert.deepEqual({ title: l.title, faixa: t.id, ml: t.ml, vol: t.vol }, l);
    }
    for (const id of Object.keys(FAIXAS)) assert.ok(V5.limiares.some((l) => l.faixa === id), `nenhum título de limiar na faixa ${id}`);
  });

  it('as faixas e os rótulos da legenda, na ordem da v5', () => {
    assert.deepEqual(Object.entries(FAIXAS).map(([id, f]) => ({ id, rot: f.rot })), V5.faixas);
  });
});

describe('agrupamento', () => {
  it('entradasDeBebida: as bebidas na ordem do cardápio, como o itensBarril da v5', () => {
    assert.deepEqual(entradasDeBebida(MENU).map((e) => e.id), V5.ordemDoCardapio);
  });

  it('ordenarPorVolume: a ordem da v5 (por volume; no mesmo volume, a ordem do cardápio) e não mexe na lista recebida', () => {
    const itens = entradasDeBebida(MENU).reverse();
    const copia = [...itens];
    const doApp = ordenarPorVolume(itens).map((e) => e.id);
    assert.deepEqual(itens, copia);
    const naV5 = [...V5.bebidas].reverse().sort((a, b) => a.ml - b.ml).map((b) => b.id);
    assert.deepEqual(doApp, naV5);
  });

  it('agruparBebidas: as 3 categorias de bebida viram UMA seção "Bebidas", no lugar da primeira, como na v5', () => {
    const secoes = agruparBebidas(MENU).map((s) => ({
      id: s.id, title: s.title, ...('bebidas' in s ? { bebidas: s.bebidas } : {}), produtos: s.products.length,
    }));
    assert.deepEqual(secoes, V5.secoes);
  });

  it('cardápio sem bebida fica como está', () => {
    const semBebida = MENU.filter((c) => !ehBebida(c));
    assert.deepEqual(agruparBebidas(semBebida), semBebida);
    assert.deepEqual(entradasDeBebida(semBebida), []);
  });
});
