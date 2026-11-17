/* P2c: valores esperados dos testes de bebidas, tirados da PRÓPRIA v5. Nada aqui é escrito à mão: o script recorta do
   arquivo da referência (pizzaria-referencia.html) o código de ehBebida, tierBebida/TIERS_BEBIDA, entradasDaCategoria,
   a troca das categorias de bebida por uma seção (Cardapio), itensBarril e a ordem por volume (Barril3D), executa esse
   código com o cardapio.json e grava o resultado em tests/fixtures/bebidas-v5.json.
   Uso:  npx tsx scripts/gerar-esperado-bebidas.ts            (regrava a parte da v5; mantém o bloco "banco")
         npx tsx scripts/gerar-esperado-bebidas.ts --banco    (também relê as categorias do banco vivo, SÓ LEITURA,
                                                               com a chave pública do .env.local)
   O teste (tests/bebidas.test.ts) compara o app com esse arquivo e, quando a referência está na máquina, executa a v5
   de novo e exige que o arquivo esteja em dia. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dados from '../src/data/cardapio.json';
import { buscarCardapioSupabase } from '../src/lib/cardapioSupabase';
import { ordenarCategorias } from '../src/lib/menu';
import type { Category } from '../src/types/cardapio';
import { lerSiteOrigem } from './site-origem.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ARQUIVO_ESPERADO = path.join(APP, 'tests', 'fixtures', 'bebidas-v5.json');
const NOME_REFERENCIA = 'referencia/pizzaria-referencia.html';

export interface EsperadoV5 {
  fonte: { arquivo: string; sha256: string; linhas: Record<string, number> };
  faixas: { id: string; rot: string }[];
  categorias: { id: string; title: string; ehBebida: boolean }[];
  secoes: { id: string; title: string; bebidas?: boolean; produtos: number }[];
  ordemDoCardapio: string[];
  bebidas: { id: string; title: string; faixa: string; ml: number; vol: string; rot: string }[];
  porFaixa: Record<string, number>;
  semVolume: { faixa: string; ml: number; vol: string };
  limiares: { title: string; faixa: string; ml: number; vol: string }[];
}

/* Títulos inventados nos pontos de corte das faixas e nas grafias do volume. O que se espera de cada um NÃO está
   escrito aqui: é o que a tierBebida da v5 responde. */
export const TITULOS_DE_LIMIAR = [
  'X 999 ml', 'X 1000 ml', 'X 1399 ml', 'X 1400 ml', 'X 1899 ml', 'X 1900 ml', 'X 2399 ml', 'X 2400 ml', 'X 3 L',
  'X 1,5L', 'X 1.5 L', 'X 1,5 l', 'X 2 LITROS', 'X 350ML', 'X lata', 'X 0 ml', '2 L X 350 ml', '',
];

/** Caminho do arquivo da v5 (byte a byte), ou null quando SITE_ORIGEM não está nesta máquina (CI). */
export function caminhoDaReferencia(): string | null {
  const site = lerSiteOrigem();
  if (!site) return null;
  const arq = path.join(site, ...NOME_REFERENCIA.split('/'));
  return existsSync(arq) ? arq : null;
}

const falha = (o: string): never => { throw new Error(`gerar-esperado-bebidas: não achei na v5: ${o}`); };
const linhaDe = (src: string, i: number) => src.slice(0, i).split('\n').length;

/** Recorta uma declaração que começa no início de uma linha e vai até fechar a primeira chave aberta. */
function bloco(src: string, inicio: string): { codigo: string; linha: number } {
  const i = src.indexOf('\n' + inicio);
  if (i < 0) falha(inicio);
  const abre = src.indexOf('{', i);
  let n = 0, j = abre;
  for (; j < src.length; j++) {
    if (src[j] === '{') n++;
    else if (src[j] === '}' && --n === 0) break;
  }
  if (n !== 0) falha(`${inicio} (chaves sem fechar)`);
  return { codigo: src.slice(i + 1, j + 1), linha: linhaDe(src, i + 1) };
}

function trecho(src: string, re: RegExp, nome: string, de = 0): { codigo: string; linha: number } {
  const m = re.exec(src.slice(de));
  if (!m) falha(nome);
  return { codigo: m![1], linha: linhaDe(src, de + m!.index) };
}

/** Executa o código da v5 sobre um cardápio e devolve o que ela calcula. */
export function gerarEsperado(htmlV5: string, menuBruto: Category[]): EsperadoV5 {
  const src = htmlV5.replace(/\r\n/g, '\n');
  const entradas = bloco(src, 'function entradasDaCategoria(cat)');
  const tiers = bloco(src, 'const TIERS_BEBIDA =');
  const tier = bloco(src, 'function tierBebida(e)');
  const eh = trecho(src, /^(const ehBebida = .*;)$/m, 'const ehBebida');
  const iCardapio = src.indexOf('\nfunction Cardapio(');
  if (iCardapio < 0) falha('function Cardapio(');
  const troca = trecho(src, /const menu = useMemo\(\(\) => \{\n([\s\S]*?)\n {2}\}, \[menuBruto\]\);/, 'a troca das categorias de bebida (Cardapio)', iCardapio);
  const itens = trecho(src, /const itensBarril = useMemo\(\(\) => (.+?), \[menuBruto\]\);/, 'itensBarril', iCardapio);
  const iBarril = src.indexOf('\nfunction Barril3D(');
  if (iBarril < 0) falha('function Barril3D(');
  const ordem = trecho(src, /const porVolume = useMemo\(\(\) => (.+?), \[itens\]\);/, 'a ordem por volume (Barril3D)', iBarril);

  type Tier = { id: string; vol: string; ml: number; rot: string };
  type Item = { id: string; title: string };
  type Secao = { id: string; title: string; bebidas?: boolean; products: unknown[] };
  const v5 = new Function(`"use strict";
${entradas.codigo}
${tiers.codigo};
${tier.codigo}
${eh.codigo}
return {
  ehBebida, tierBebida, TIERS_BEBIDA,
  trocar: (menuBruto) => {
${troca.codigo}
  },
  itensBarril: (menuBruto) => (${itens.codigo}),
  porVolume: (itens) => (${ordem.codigo}),
};`)() as {
    ehBebida: (c: Category) => boolean;
    tierBebida: (e: { title?: string }) => Tier;
    TIERS_BEBIDA: Record<string, { rot: string }>;
    trocar: (m: Category[]) => Secao[];
    itensBarril: (m: Category[]) => Item[];
    porVolume: (i: Item[]) => Item[];
  };

  const doCardapio = v5.itensBarril(menuBruto);
  const bebidas = v5.porVolume(doCardapio).map((e) => {
    const t = v5.tierBebida(e);
    return { id: e.id, title: e.title, faixa: t.id, ml: t.ml, vol: t.vol, rot: t.rot };
  });
  const porFaixa: Record<string, number> = {};
  for (const id of Object.keys(v5.TIERS_BEBIDA)) porFaixa[id] = bebidas.filter((b) => b.faixa === id).length;
  const sem = v5.tierBebida({ title: 'Sem volume no título' });

  return {
    fonte: {
      arquivo: NOME_REFERENCIA,
      sha256: createHash('sha256').update(htmlV5).digest('hex'),
      linhas: {
        entradasDaCategoria: entradas.linha, TIERS_BEBIDA: tiers.linha, tierBebida: tier.linha, ehBebida: eh.linha,
        trocaDasCategorias: troca.linha, itensBarril: itens.linha, ordemPorVolume: ordem.linha,
      },
    },
    faixas: Object.entries(v5.TIERS_BEBIDA).map(([id, t]) => ({ id, rot: t.rot })),
    categorias: menuBruto.map((c) => ({ id: c.id, title: c.title, ehBebida: v5.ehBebida(c) })),
    secoes: v5.trocar(menuBruto).map((s) => ({
      id: s.id, title: s.title, ...(s.bebidas ? { bebidas: true } : {}), produtos: s.products.length,
    })),
    ordemDoCardapio: doCardapio.map((e) => e.id),
    bebidas,
    porFaixa,
    semVolume: { faixa: sem.id, ml: sem.ml, vol: sem.vol },
    limiares: TITULOS_DE_LIMIAR.map((title) => { const t = v5.tierBebida({ title }); return { title, faixa: t.id, ml: t.ml, vol: t.vol }; }),
  };
}

export const menuDoJson = (): Category[] => ordenarCategorias(dados.menu as unknown as Category[]);

/* ── Bloco "banco": as categorias do banco vivo (id, título e ids dos produtos). Só leitura, chave pública. ── */
async function lerBanco() {
  const env: Record<string, string> = {};
  try {
    for (const l of readFileSync(path.join(APP, '.env.local'), 'utf8').split(/\r?\n/)) {
      const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch { /* sem .env.local */ }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !chave) throw new Error('Faltam NEXT_PUBLIC_SUPABASE_URL e a chave pública no .env.local.');
  const banco = await buscarCardapioSupabase(url, chave);
  return {
    lidoEm: new Date().toISOString().slice(0, 10),
    categorias: ordenarCategorias(banco.menu).map((c) => ({ id: c.id, title: c.title, produtos: (c.products || []).map((p) => p.id) })),
  };
}

async function main() {
  const arq = caminhoDaReferencia();
  if (!arq) throw new Error('SITE_ORIGEM não aponta para a pasta da referência (ver .env.local).');
  const anterior = existsSync(ARQUIVO_ESPERADO) ? JSON.parse(readFileSync(ARQUIVO_ESPERADO, 'utf8')) : {};
  const v5 = gerarEsperado(readFileSync(arq, 'utf8'), menuDoJson());
  const banco = process.argv.includes('--banco') ? await lerBanco() : anterior.banco ?? null;
  const saida = {
    _: 'GERADO por scripts/gerar-esperado-bebidas.ts executando o código da v5. Não editar à mão.',
    v5,
    banco,
  };
  writeFileSync(ARQUIVO_ESPERADO, JSON.stringify(saida, null, 2) + '\n');
  console.log(`v5 ${v5.fonte.sha256.slice(0, 12)}… · categorias de bebida: ${v5.categorias.filter((c) => c.ehBebida).map((c) => c.id).join(', ')}`);
  console.log(`bebidas: ${v5.bebidas.length} · por faixa: ${JSON.stringify(v5.porFaixa)}`);
  console.log(banco ? `banco (lido em ${banco.lidoEm}): ${banco.categorias.length} categorias` : 'banco: sem bloco (rode com --banco)');
  console.log(`gravado: ${path.relative(APP, ARQUIVO_ESPERADO)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
