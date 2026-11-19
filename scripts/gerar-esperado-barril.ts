/* P2d: valores esperados dos testes do Barril 3D, tirados da PRÓPRIA v5. Nada aqui é escrito à mão: o script recorta do
   arquivo da referência (pizzaria-referencia.html) as contas de BarrilFace, BarrilGarrafa e BarrilInterno (as funções
   passadas ao useTransform, raio, indiceDe, girar e trazer), executa esse código para uma grade de ângulos e de estados
   do barril e grava o resultado em tests/fixtures/barril-v5.json.
   Uso:  npx tsx scripts/gerar-esperado-barril.ts
   O teste (tests/barril.test.ts) compara src/lib/barril.ts com esse arquivo e, quando a referência está na máquina,
   executa a v5 de novo e exige que o arquivo esteja em dia. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { caminhoDaReferencia } from './gerar-esperado-bebidas';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ARQUIVO_ESPERADO_BARRIL = path.join(APP, 'tests', 'fixtures', 'barril-v5.json');

const falha = (o: string): never => { throw new Error(`gerar-esperado-barril: não achei na v5: ${o}`); };
const linhaDe = (src: string, i: number) => src.slice(0, i).split('\n').length;

/** Corpo de uma função de nível de topo: do `function nome(` até a linha `}` que a fecha. */
function funcao(src: string, nome: string): { codigo: string; linha: number } {
  const i = src.indexOf(`\nfunction ${nome}(`);
  if (i < 0) falha(`function ${nome}`);
  const fim = src.indexOf('\n}\n', i);
  if (fim < 0) falha(`fim de ${nome}`);
  return { codigo: src.slice(i + 1, fim + 2), linha: linhaDe(src, i + 1) };
}

/** `const nome = useTransform(origem, (arg) => expr);` -> função executável. */
function lambda(codigo: string, nome: string, extras: string[] = []): (...a: unknown[]) => unknown {
  const m = new RegExp(`const ${nome} = useTransform\\(\\w+, \\((\\w+)\\) => ([^;]+)\\);`).exec(codigo);
  if (!m) return falha(`useTransform de ${nome}`);
  return new Function(m[1], ...extras, `return (${m[2]});`) as (...a: unknown[]) => unknown;
}

export const ANGULOS = [-180, -90, -30, 0, 15, 30, 45, 60, 90, 120, 150, 180, 210, 270, 330, 360, 450];
export const ESTADOS_DO_BARRIL = [{ n: 12, w: 176 }, { n: 12, w: 120 }, { n: 5, w: 176 }, { n: 3, w: 120 }];

export function gerarEsperadoBarril(src: string) {
  const face = funcao(src, 'BarrilFace'), garrafa = funcao(src, 'BarrilGarrafa'), interno = funcao(src, 'BarrilInterno');

  const c = lambda(face.codigo, 'c'), sen = lambda(face.codigo, 'sen'), scale = lambda(face.codigo, 'scale');
  const opacity = lambda(face.codigo, 'opacity'), filter = lambda(face.codigo, 'filter');
  const sombra = lambda(face.codigo, 'sombra', ['anel']);
  const mRef = /const reflexo = useTransform\(sen, \(sn\) => \{ (const p = [^;]+;) return ([^;]+); \}\);/.exec(face.codigo) ?? falha('reflexo');
  const reflexo = new Function('sn', `${mRef[1]} return ${mRef[2]};`) as (sn: number) => string;
  const reflexoOp = lambda(face.codigo, 'reflexoOp'), toque = lambda(face.codigo, 'toque');
  const anelV5 = (face.codigo.match(/const anel = t\.id === 'max' \? ('[^']*') : '';/) ?? falha('anel'))[1];

  const faces = ANGULOS.map((a) => {
    const v = c(a) as number, sn = sen(a) as number;
    return {
      angulo: a, proximidade: v, seno: sn, escala: scale(v), opacidade: opacity(v), filtro: filter(v),
      sombra: sombra(sn, ''), sombraMax: sombra(sn, JSON.parse(anelV5.replace(/'/g, '"'))), reflexo: reflexo(sn),
      opacidadeDoReflexo: reflexoOp(v), toque: toque(v),
    };
  });

  // Garrafa (celular): distância ao centro e os pontos de parada de escala/opacidade.
  const mDist = /const dist = useTransform\(rot, \(r\) => ([^;]+)\);/.exec(garrafa.codigo) ?? falha('dist');
  const dist = new Function('i', 'passo', 'r', `return (${mDist[1]});`) as (i: number, p: number, r: number) => number;
  const mEsc = /const scale = useTransform\(dist, (\[[^\]]+\]), (\[[^\]]+\])\);/.exec(garrafa.codigo) ?? falha('escala da garrafa');
  const mOpa = /const opacity = useTransform\(dist, (\[[^\]]+\]), (\[[^\]]+\])\);/.exec(garrafa.codigo) ?? falha('opacidade da garrafa');
  const mToq = /const toque = useTransform\(dist, \(d\) => ([^;]+)\);/.exec(garrafa.codigo) ?? falha('toque da garrafa');
  const toqueG = new Function('d', `return (${mToq[1]});`) as (d: number) => string;
  const garrafas = ESTADOS_DO_BARRIL.filter((e) => e.w === 120).flatMap((e) => ANGULOS.map((a) => ({
    n: e.n, angulo: a, distancia: dist(0, 360 / e.n, a), toque: toqueG(dist(0, 360 / e.n, a)),
  })));

  // BarrilInterno: medidas, raio, indiceDe, girar e trazer, executados com um `alvo` de mentira.
  const mMed = /const w = ([^,]+), h = ([^;]+);/.exec(interno.codigo) ?? falha('medidas');
  const mRaio = /const raio = ([^;]+);/.exec(interno.codigo) ?? falha('raio');
  const mIdx = /const indiceDe = \(ang\) => ([^;]+);/.exec(interno.codigo) ?? falha('indiceDe');
  const mGirar = /const girar = \(d\) => (alvo\.set\([^;]+\));/.exec(interno.codigo) ?? falha('girar');
  const iT = interno.codigo.indexOf('const trazer = (i) => {');
  if (iT < 0) falha('trazer');
  const corpoTrazer = interno.codigo.slice(interno.codigo.indexOf('{', iT) + 1, interno.codigo.indexOf('\n  };', iT));
  const contaIndice = new Function('ang', 'passo', 'n', `return (${mIdx[1]});`) as (a: number, p: number, n: number) => number;
  const executar = (corpo: string, nomeDoArg: 'd' | 'i', alvoInicial: number, passo: number, n: number, arg: number): number => {
    let alvo = alvoInicial;
    const stub = { get: () => alvo, set: (v: number) => { alvo = v; } };
    new Function('alvo', 'passo', 'n', nomeDoArg, corpo)(stub, passo, n, arg);
    return alvo;
  };
  const alvos = [0, -30, -75, 45, 100, -359, 361, -720.5];
  const estados = ESTADOS_DO_BARRIL.map(({ n, w }) => {
    const celular = w === 120, passo = 360 / n;
    const medidas = new Function('celular', `const w = ${mMed[1]}, h = ${mMed[2]}; return { w, h };`)(celular) as { w: number; h: number };
    const raio = new Function('n', 'w', `return (${mRaio[1]});`)(n, medidas.w) as number;
    return {
      n, celular, passo, ...medidas, raio,
      porAlvo: alvos.map((alvo) => ({
        alvo, frente: contaIndice(alvo, passo, n),
        girar: [-2, -1, 1, 2].map((d) => ({ d, para: executar(mGirar[1], 'd', alvo, passo, n, d) })),
        trazer: Array.from({ length: n }, (_, i) => ({ i, para: executar(corpoTrazer, 'i', alvo, passo, n, i) })),
      })),
    };
  });

  // Trechos que o app copia literalmente (não dá para executar sem o navegador): têm de existir na v5.
  const literais = {
    roda: 'alvo.set(Math.round(alvo.get() / passo) * passo)',
    soltar: 'alvo.set(Math.round((alvo.get() + info.velocity.x * 0.08) / passo) * passo)',
    arrastar: 'alvo.set(alvo.get() + info.delta.x * 0.4)',
    roda_delta: 'alvo.set(alvo.get() - ev.deltaX * 0.2)',
    mola: 'useSpring(alvo, { stiffness: 85, damping: 17, mass: 0.9 })',
    perspectiva: "perspective: 760, perspectiveOrigin: '50% 40%'",
  };
  for (const [k, t] of Object.entries(literais)) if (!src.includes(t)) falha(`trecho "${k}": ${t}`);

  return {
    fonte: { arquivo: 'referencia/pizzaria-referencia.html', sha256: createHash('sha256').update(src).digest('hex'),
             linhas: { BarrilFace: face.linha, BarrilGarrafa: garrafa.linha, BarrilInterno: interno.linha } },
    faces, garrafas, estados, literais,
    garrafaPontos: { escala: mEsc[2], opacidade: mOpa[2], distancias: mEsc[1] },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arq = caminhoDaReferencia();
  if (!arq) { console.error('gerar-esperado-barril: a referência não está nesta máquina (SITE_ORIGEM).'); process.exit(1); }
  const out = gerarEsperadoBarril(readFileSync(arq, 'utf8'));
  writeFileSync(ARQUIVO_ESPERADO_BARRIL, JSON.stringify({ v5: out }, null, 2) + '\n');
  console.log(`Gravado ${path.relative(APP, ARQUIVO_ESPERADO_BARRIL)}: ${out.faces.length} ângulos, ${out.estados.length} estados do barril.`);
}
