// Gera SITE_ORIGEM\referencia\pizzaria-referencia-local.html a partir da referência v5.
// Só troca dados (cardápio real do cardapio.json), caminhos de fotos e CDNs; o código dos componentes fica igual.
// Uso: npm run referencia   (repetível: rodar de novo regenera tudo, sem edição manual)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lerSiteOrigem } from './site-origem.mjs';
import { gerarFontesLocais, FalhaFontes } from './preparar-fontes.mjs';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export class FalhaPreparacao extends Error {}

const falha = (msg) => new FalhaPreparacao(msg);

/** SITE_ORIGEM (variável de ambiente ou .env.local do app), obrigatória para gerar a referência. */
export function lerSiteOrigemOuFalhar(appDir = APP) {
  const valor = lerSiteOrigem(appDir);
  if (!valor) throw falha('SITE_ORIGEM não está definida (no .env.local do app ou no ambiente).');
  return valor;
}

/** Acha um bloco pelas linhas exatas de abertura e fechamento; tem que existir exatamente uma vez. */
function acharBloco(linhas, abertura, fechamento, nome) {
  const ini = linhas.reduce((acc, l, i) => (l === abertura ? [...acc, i] : acc), []);
  if (ini.length !== 1) throw falha(`"${nome}": a linha "${abertura}" deveria aparecer 1 vez na referência v5, apareceu ${ini.length}.`);
  const fim = linhas.findIndex((l, i) => i > ini[0] && l === fechamento);
  if (fim < 0) throw falha(`"${nome}": não achei o fechamento "${fechamento}" depois de "${abertura}".`);
  return { ini: ini[0], fim };
}

/** Acha uma linha exata (sem repetição) e devolve o índice dela. */
function acharLinha(linhas, texto, nome) {
  const idx = linhas.reduce((acc, l, i) => (l === texto ? [...acc, i] : acc), []);
  if (idx.length !== 1) throw falha(`"${nome}": a linha deveria aparecer 1 vez na referência v5, apareceu ${idx.length}.`);
  return idx[0];
}

/** Acha um padrão (regex) que tem que aparecer exatamente uma vez no texto. */
function acharUnico(src, regex, nome) {
  const flags = [...new Set(regex.flags + 'gm')].join('');
  const achados = [...src.matchAll(new RegExp(regex.source, flags))];
  if (achados.length !== 1) throw falha(`"${nome}": deveria aparecer 1 vez na referência v5, apareceu ${achados.length}.`);
  return achados[0];
}

/** JSON dentro de <script>: escapa "<" para não fechar a tag por engano. */
const jsParaScript = (valor) => JSON.stringify(valor, null, 2).replace(/</g, '\\u003c');

const barra = (p) => p.split(path.sep).join('/');

/** Lê FOTOS (src/lib/fotos.ts) e a cópia de origem de cada arquivo (scripts/copiar-fotos.mjs). */
function lerMapaFotos(appDir) {
  const fotos = fs.readFileSync(path.join(appDir, 'src', 'lib', 'fotos.ts'), 'utf8');
  const copias = fs.readFileSync(path.join(appDir, 'scripts', 'copiar-fotos.mjs'), 'utf8');
  const origemPorArquivo = Object.fromEntries([...copias.matchAll(/"([^"]+)":\s*"(assets\/[^"]+)"/g)].map((m) => [m[1], m[2]]));
  const idParaArquivo = Object.fromEntries([...fotos.matchAll(/"([^"]+)":\s*"\/fotos\/([^"]+)"/g)].map((m) => [m[1], m[2]]));
  return { idParaArquivo, origemPorArquivo };
}

/** Todos os imageId que aparecem no cardápio (em qualquer nível). */
function imageIdsDoCardapio(cardapio) {
  const ids = new Set();
  const andar = (o) => {
    if (Array.isArray(o)) return o.forEach(andar);
    if (o && typeof o === 'object') {
      if (typeof o.imageId === 'string' && o.imageId) ids.add(o.imageId);
      Object.values(o).forEach(andar);
    }
  };
  andar(cardapio.menu);
  return [...ids];
}

/** Bloco tailwind.config = {...} da própria v5, avaliado como as ferramentas já fazem. */
function lerConfigTailwind(src) {
  const bloco = src.match(/<script>\s*(tailwind\.config\s*=[\s\S]*?)<\/script>/);
  if (!bloco) throw falha('Não achei o bloco "tailwind.config = {…}" na referência v5.');
  return new Function('var tailwind = {};\n' + bloco[1] + '\nreturn tailwind.config;')();
}

/** CSS do Tailwind gerado a partir do config da v5 e do próprio HTML (o que o CDN faria no navegador). */
async function gerarCssTailwind(src) {
  const config = { ...lerConfigTailwind(src), content: [{ raw: src, extension: 'html' }] };
  const r = await postcss([tailwindcss(config)]).process('@tailwind base;\n@tailwind components;\n@tailwind utilities;', { from: undefined });
  return r.css;
}

/**
 * Gera pizzaria-referencia-local.html. Tudo ou nada: se qualquer conferência falhar, nada é gravado.
 * @returns {{ destino: string, sha256: string }}
 */
export async function gerarReferencia({
  appDir = APP,
  siteOrigem = lerSiteOrigemOuFalhar(appDir),
  cardapioPath = path.join(appDir, 'src', 'data', 'cardapio.json'),
} = {}) {
  const pastaRef = path.join(siteOrigem, 'referencia');
  const origem = path.join(pastaRef, 'pizzaria-referencia.html');
  const destino = path.join(pastaRef, 'pizzaria-referencia-local.html');
  if (!fs.existsSync(origem)) throw falha(`Não encontrei ${origem}.`);

  const bruto = fs.readFileSync(origem);
  const sha256 = crypto.createHash('sha256').update(bruto).digest('hex');
  const src = bruto.toString('utf8').replace(/\r\n/g, '\n');
  const linhas = src.split('\n');
  const cardapio = JSON.parse(fs.readFileSync(cardapioPath, 'utf8'));

  // 1) Fotos: todo imageId do cardápio, o logotipo e a folha têm que existir no mapa do app.
  const logo = acharUnico(src, /^const LOGOTIPO = '([0-9a-f]{32})';$/, 'LOGOTIPO').at(1);
  const folha = acharUnico(src, /^const FOLHA_MONTAGEM = '([0-9a-f]{32})';$/, 'FOLHA_MONTAGEM').at(1);
  const { idParaArquivo, origemPorArquivo } = lerMapaFotos(appDir);
  const necessarios = [...new Set([...imageIdsDoCardapio(cardapio), logo, folha])].sort();
  const faltando = necessarios.filter((id) => !idParaArquivo[id]);
  if (faltando.length) throw falha(`Estes imageId não estão em FOTOS (src/lib/fotos.ts):\n  ${faltando.join('\n  ')}`);
  const semOrigem = necessarios.filter((id) => !origemPorArquivo[path.basename(idParaArquivo[id])]);
  if (semOrigem.length) throw falha(`Estas fotos não têm origem em scripts/copiar-fotos.mjs:\n  ${semOrigem.join('\n  ')}`);
  const fotosLocais = {};
  for (const id of necessarios) {
    const rel = origemPorArquivo[path.basename(idParaArquivo[id])];
    const arq = path.join(siteOrigem, rel);
    if (!fs.existsSync(arq)) throw falha(`A foto de ${id} não existe em ${arq}.`);
    fotosLocais[id] = barra(path.relative(pastaRef, arq));
  }

  // 2) Pacotes locais (mesmas versões dos CDNs): React e ReactDOM vêm de SITE_ORIGEM\tools\node_modules, a pasta que a referência linka (../tools).
  const pacotes = {
    react: path.join(siteOrigem, 'tools', 'node_modules', 'react', 'umd', 'react.production.min.js'),
    reactDom: path.join(siteOrigem, 'tools', 'node_modules', 'react-dom', 'umd', 'react-dom.production.min.js'),
    framer: path.join(siteOrigem, 'tools', 'node_modules', 'framer-motion', 'dist', 'framer-motion.js'),
  };
  for (const [nome, arq] of Object.entries(pacotes)) {
    if (!fs.existsSync(arq)) throw falha(`Falta o pacote local "${nome}" em ${arq}. Rode npm install dentro de tools.`);
  }
  const rel = (arq) => barra(path.relative(pastaRef, arq));

  // 3) Dados: blocos de exemplo trocados pelo cardápio real (mesmas chaves que a v5 espera).
  const trocas = [
    // O logoId do cardapio.json ("logo") não existe no mapa de fotos da v5: a marca é o LOGOTIPO da v5.
    { abertura: 'const LOJA_PADRAO = {', fechamento: '};', nome: 'LOJA_PADRAO', valor: { ...cardapio.loja, logoId: logo } },
    { abertura: 'const BAIRROS_PADRAO = [', fechamento: '];', nome: 'BAIRROS_PADRAO', valor: cardapio.bairros },
    { abertura: 'const CUPONS_PADRAO = [', fechamento: '];', nome: 'CUPONS_PADRAO', valor: cardapio.cupons },
    { abertura: 'const MENU_PADRAO = [', fechamento: '];', nome: 'MENU_PADRAO', valor: cardapio.menu },
  ].map((t) => ({ ...t, ...acharBloco(linhas, t.abertura, t.fechamento, t.nome) }));
  trocas.sort((a, b) => b.ini - a.ini); // de baixo para cima, para os índices não andarem

  let saida = linhas.slice();
  for (const t of trocas) {
    saida.splice(t.ini, t.fim - t.ini + 1, `const ${t.nome} = ${jsParaScript(t.valor)};`);
  }

  // 4) Caminhos de foto: fotoUrl passa a ler o mapa local (sem o /_blob/ do artifact).
  const iFoto = acharLinha(saida, "const fotoUrl = (id) => '/_blob/' + id;", 'fotoUrl');
  saida.splice(iFoto, 1,
    `const FOTOS_LOCAL = ${jsParaScript(fotosLocais)};`,
    'const fotoUrl = (id) => FOTOS_LOCAL[id];');

  // 5) Tema por ?tema=claro|noturno: grava a chave que a própria v5 já lê (sem tocar nos componentes).
  const iTema = acharLinha(saida, '/* Aplica o último tema visto antes do React subir, para não piscar. */', 'marcador do tema') - 1;
  if (saida[iTema] !== '<script>') throw falha('O marcador do tema não está dentro de um <script> como esperado.');
  saida.splice(iTema, 0,
    '<script>',
    '/* Gerado: ?tema=noturno ou ?tema=claro (padrão claro) grava a escolha que a página lê ao montar. */',
    "try { var t = new URLSearchParams(location.search).get('tema'); localStorage.setItem('chefepaulista/tema', t === 'noturno' ? 'noturno' : 'claro'); } catch (e) {}",
    '</script>');

  let texto = saida.join('\n');

  // 6) CDNs: Tailwind vira CSS embutido; React e Framer apontam para tools\node_modules.
  const cssTailwind = await gerarCssTailwind(src);
  const trocaTexto = (antes, depois, nome) => {
    const n = texto.split(antes).length - 1;
    if (n !== 1) throw falha(`"${nome}": deveria aparecer 1 vez, apareceu ${n}.`);
    texto = texto.replace(antes, () => depois);
  };
  // Fontes: o Google Fonts da v5 vira o CSS local (fontes/fontes.css). Os arquivos são gerados em principal(), antes.
  trocaTexto('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
    + '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
    + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Barlow+Condensed:wght@500;600;700&display=swap">',
  '<link rel="stylesheet" href="fontes/fontes.css">', 'Google Fonts');
  trocaTexto('<script src="https://cdn.tailwindcss.com"></script>',
    `<script>window.tailwind = {};</script>\n<style id="tailwind-gerado">\n${cssTailwind}</style>`, 'CDN Tailwind');
  trocaTexto('<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"></script>',
    `<script src="${rel(pacotes.react)}"></script>`, 'CDN React');
  trocaTexto('<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"></script>',
    `<script src="${rel(pacotes.reactDom)}"></script>`, 'CDN ReactDOM');
  trocaTexto('<script src="https://cdn.jsdelivr.net/npm/framer-motion@11.18.2/dist/framer-motion.js"></script>',
    `<script src="${rel(pacotes.framer)}"></script>`, 'CDN Framer Motion');

  // 7) Cabeçalho com o sha256 da v5 de origem (as ferramentas conferem se o local está em dia).
  trocaTexto('<!doctype html>',
    `<!doctype html><!-- Gerado por scripts/preparar-referencia.mjs a partir de pizzaria-referencia.html (sha256 ${sha256}). Não edite à mão: rode npm run referencia. -->`, 'doctype');

  // Babel fica no CDN da v5: as ferramentas compilam com esbuild e não precisam dele (ver tools/README.md).
  const tmp = destino + '.tmp';
  fs.writeFileSync(tmp, texto, 'utf8');
  fs.renameSync(tmp, destino);
  return { destino, sha256 };
}

// Execução direta: npm run referencia
async function principal() {
  try {
    // Fontes antes do HTML: se faltar o build (.next), nada é gravado na referência.
    const siteOrigem = lerSiteOrigemOuFalhar();
    try { gerarFontesLocais({ appDir: APP, destino: path.join(siteOrigem, 'referencia', 'fontes') }); }
    catch (e) { if (e instanceof FalhaFontes) throw falha(e.message); throw e; }
    const { destino, sha256 } = await gerarReferencia({ siteOrigem });
    console.log(`Gerado: ${destino}\nsha256 da v5 de origem: ${sha256}`);
  } catch (e) {
    if (e instanceof FalhaPreparacao) { console.error(`\n✗ ${e.message}\n`); process.exit(1); }
    throw e;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) principal();
