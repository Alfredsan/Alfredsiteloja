/* Gerador da referência local (scripts/preparar-referencia.mjs): troca só dados e caminhos.
   Usa uma v5 sintética com as mesmas âncoras da real, para o teste rodar em qualquer PC. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarReferencia, FalhaPreparacao } from '../scripts/preparar-referencia.mjs';

const LOGO = '3e2b8507876e47e3567ed6fb504ed274';
const FOLHA = 'a8310cf2cf2a19781037de2724ba38b0';

const V5 = `<!doctype html><html><head><meta charset=utf8>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Barlow+Condensed:wght@500;600;700&display=swap">
<script src="https://cdn.tailwindcss.com"></script>
<script>
tailwind.config = {
  theme: { extend: { colors: { bg: 'rgb(var(--c-bg) / <alpha-value>)' } } },
};
</script>
<style>body { margin: 0; }</style>
<script>
/* Aplica o último tema visto antes do React subir, para não piscar. */
try { var t = localStorage.getItem('chefepaulista/tema'); } catch (e) {}
</script>
<div id="root"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/framer-motion@11.18.2/dist/framer-motion.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.26.2/babel.min.js"></script>

<script type="text/babel" data-presets="react">
const { useState } = React;
const LOGOTIPO = '${LOGO}';
const FOLHA_MONTAGEM = '${FOLHA}';
const LOJA_PADRAO = {
  nome: 'Exemplo',
};
const BAIRROS_PADRAO = [
  { id: 'r1', nome: 'Exemplo' },
];
const CUPONS_PADRAO = [
  { codigo: 'EX', tipo: 'valor', valor: 1 },
];
const MENU_PADRAO = [
  { id: 'c1', products: [{ id: 'p1', imageId: 'calabresa' }] },
];
const fotoUrl = (id) => '/_blob/' + id;
function App() { return null; }
</script>
</body></html>
`;

/** Monta uma árvore mínima: app (src/lib, scripts, cardapio) e SITE_ORIGEM (referencia, assets, tools). */
function montarFixture(opts: { v5?: string; cardapio?: unknown; fotos?: string } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'ref-local-'));
  const app = path.join(raiz, 'app');
  const site = path.join(raiz, 'site');
  const escrever = (arq: string, texto: string) => {
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(arq, texto);
  };
  const fotos = opts.fotos ?? [
    `"calabresa": "/fotos/calabresa.webp",`,
    `"${LOGO}": "/fotos/logo.webp",`,
    `"${FOLHA}": "/fotos/montagem-pizza.webp",`,
  ].join('\n');
  escrever(path.join(app, 'src', 'lib', 'fotos.ts'), `export const FOTOS: Record<string, string> = {\n${fotos}\n};\n`);
  escrever(path.join(app, 'scripts', 'copiar-fotos.mjs'), [
    'const COPIAS = {',
    '  "calabresa.webp": "assets/images/optimized/webp/image-003.webp",',
    '  "logo.webp": "assets/images/optimized/webp/image-001.webp",',
    '  "montagem-pizza.webp": "assets/images/optimized/webp/image-036.webp",',
    '};',
  ].join('\n'));
  const cardapio = opts.cardapio ?? {
    menu: [{ id: 'c1', title: 'Pizzas', blurb: '', order: 0, products: [{ id: 'p1', imageId: 'calabresa' }] }],
    loja: { nome: 'Pizzaria', logoId: LOGO },
    bairros: [{ id: 'r1', cidade: 'Cariacica', nome: 'Centro', taxa: 3, ativo: true }],
    cupons: [{ codigo: 'EX', tipo: 'valor', valor: 1, rotulo: 'R$ 1', ativo: true }],
  };
  escrever(path.join(app, 'src', 'data', 'cardapio.json'), JSON.stringify(cardapio, null, 2));
  escrever(path.join(site, 'referencia', 'pizzaria-referencia.html'), opts.v5 ?? V5);
  for (const f of ['image-001.webp', 'image-003.webp', 'image-036.webp']) {
    escrever(path.join(site, 'assets', 'images', 'optimized', 'webp', f), 'x');
  }
  escrever(path.join(site, 'tools', 'node_modules', 'react', 'umd', 'react.production.min.js'), '//react');
  escrever(path.join(site, 'tools', 'node_modules', 'react-dom', 'umd', 'react-dom.production.min.js'), '//react-dom');
  escrever(path.join(site, 'tools', 'node_modules', 'framer-motion', 'dist', 'framer-motion.js'), '//framer');
  return {
    app,
    site,
    cardapioPath: path.join(app, 'src', 'data', 'cardapio.json'),
    destino: path.join(site, 'referencia', 'pizzaria-referencia-local.html'),
  };
}

/** Linhas do bloco <script type="text/babel"> (sem a tag de abertura e fechamento). */
function blocoBabel(texto: string): string[] {
  const linhas = texto.split('\n');
  const ini = linhas.findIndex((l) => l.startsWith('<script type="text/babel"'));
  const fim = linhas.findIndex((l, i) => i > ini && l === '</script>');
  assert.ok(ini >= 0 && fim > ini, 'bloco text/babel não encontrado');
  return linhas.slice(ini + 1, fim);
}

/** Remove os blocos de dados (de "const X = " até o fechamento) e as linhas de foto. */
function tirarDadosECaminhos(linhas: string[]): string[] {
  const saida: string[] = [];
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    if (/^const (LOJA_PADRAO|BAIRROS_PADRAO|CUPONS_PADRAO|MENU_PADRAO|FOTOS_LOCAL) = /.test(l)) {
      while (i < linhas.length && linhas[i] !== '};' && linhas[i] !== '];') i++;
      continue;
    }
    if (l.startsWith('const fotoUrl = ')) continue;
    saida.push(l);
  }
  return saida;
}

test('gera a versão local com dados, fotos, CDNs locais, tema e cabeçalho', async () => {
  const f = montarFixture();
  const { destino, sha256 } = await gerarReferencia({ appDir: f.app, siteOrigem: f.site, cardapioPath: f.cardapioPath });
  const texto = fs.readFileSync(destino, 'utf8');

  assert.ok(texto.includes(`(sha256 ${sha256})`), 'cabeçalho com o sha256 da v5');
  assert.ok(texto.includes('"imageId": "calabresa"'), 'MENU_PADRAO com o cardápio real');
  assert.ok(texto.includes('"nome": "Centro"'), 'BAIRROS_PADRAO com o cardápio real');
  assert.ok(texto.includes('"../assets/images/optimized/webp/image-003.webp"'), 'foto do cardápio aponta para assets');
  assert.ok(texto.includes('const fotoUrl = (id) => FOTOS_LOCAL[id];'), 'fotoUrl lê o mapa local');
  assert.ok(!texto.includes("'/_blob/' + id"), 'sem /_blob/ no caminho de foto');
  assert.ok(texto.includes('<style id="tailwind-gerado">'), 'Tailwind embutido');
  assert.ok(!texto.includes('cdn.tailwindcss.com'), 'sem CDN do Tailwind');
  assert.ok(texto.includes('src="../tools/node_modules/react/umd/react.production.min.js"'), 'React local');
  assert.ok(texto.includes('src="../tools/node_modules/framer-motion/dist/framer-motion.js"'), 'Framer local');
  assert.ok(texto.includes("localStorage.setItem('chefepaulista/tema'"), 'tema por ?tema=');
});

test('rodar duas vezes gera o mesmo arquivo', async () => {
  const f = montarFixture();
  await gerarReferencia({ appDir: f.app, siteOrigem: f.site, cardapioPath: f.cardapioPath });
  const primeira = fs.readFileSync(f.destino);
  await gerarReferencia({ appDir: f.app, siteOrigem: f.site, cardapioPath: f.cardapioPath });
  assert.deepEqual(fs.readFileSync(f.destino), primeira);
});

test('o bloco text/babel só muda nos dados e nos caminhos de foto', async () => {
  const f = montarFixture();
  await gerarReferencia({ appDir: f.app, siteOrigem: f.site, cardapioPath: f.cardapioPath });
  const original = tirarDadosECaminhos(blocoBabel(V5.replace(/\r\n/g, '\n')));
  const gerado = tirarDadosECaminhos(blocoBabel(fs.readFileSync(f.destino, 'utf8')));
  assert.deepEqual(gerado, original);
});

test('para com a lista quando um imageId do cardápio não está em FOTOS, sem gravar nada', async () => {
  const cardapio = {
    menu: [{ id: 'c1', products: [{ id: 'p1', imageId: 'nao-existe' }] }],
    loja: {}, bairros: [], cupons: [],
  };
  const f = montarFixture({ cardapio });
  await assert.rejects(
    gerarReferencia({ appDir: f.app, siteOrigem: f.site, cardapioPath: f.cardapioPath }),
    (e: unknown) => e instanceof FalhaPreparacao && /nao-existe/.test((e as Error).message),
  );
  assert.equal(fs.existsSync(f.destino), false);
});

test('para com mensagem clara quando uma âncora falta na v5, sem gravar nada', async () => {
  const f = montarFixture({ v5: V5.replace('const CUPONS_PADRAO = [', 'const CUPOM_PADRAO = [') });
  await assert.rejects(
    gerarReferencia({ appDir: f.app, siteOrigem: f.site, cardapioPath: f.cardapioPath }),
    (e: unknown) => e instanceof FalhaPreparacao && /CUPONS_PADRAO/.test((e as Error).message),
  );
  assert.equal(fs.existsSync(f.destino), false);
});

test('o Google Fonts da v5 vira fontes/fontes.css local (o HTML gerado não pede nada ao Google)', async () => {
  const f = montarFixture();
  const { destino } = await gerarReferencia({ appDir: f.app, siteOrigem: f.site, cardapioPath: f.cardapioPath });
  const texto = fs.readFileSync(destino, 'utf8');
  assert.ok(texto.includes('<link rel="stylesheet" href="fontes/fontes.css">'), 'aponta para o CSS local');
  assert.ok(!texto.includes('fonts.googleapis.com') && !texto.includes('fonts.gstatic.com'), 'nenhum pedido ao Google Fonts');
});

test('o logoId da loja vira o LOGOTIPO da v5 (o cardápio usa um nome que a v5 não conhece)', async () => {
  const f = montarFixture({
    cardapio: {
      menu: [{ id: 'c1', title: 'Pizzas', blurb: '', order: 0, products: [{ id: 'p1', imageId: 'calabresa' }] }],
      loja: { nome: 'Pizzaria', logoId: 'logo' },
      bairros: [{ id: 'r1', cidade: 'Cariacica', nome: 'Centro', taxa: 3, ativo: true }],
      cupons: [{ codigo: 'EX', tipo: 'valor', valor: 1, rotulo: 'R$ 1', ativo: true }],
    },
  });
  const { destino } = await gerarReferencia({ appDir: f.app, siteOrigem: f.site, cardapioPath: f.cardapioPath });
  const texto = fs.readFileSync(destino, 'utf8');
  assert.ok(texto.includes(`"logoId": "${LOGO}"`), 'LOJA_PADRAO com o LOGOTIPO da v5');
  assert.ok(!texto.includes('"logoId": "logo"'), 'sem o id "logo" que não existe no mapa');
});
