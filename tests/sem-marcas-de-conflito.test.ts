/* TEST-13 (09/12, autorizado pelo Alfredo): nenhuma marca de conflito de merge nos arquivos versionados.
   Roda no `npm test` local e no passo `npm test` do CI, sem passo novo.
   Marca = linha que COMEÇA por "<<<<<<< " ou ">>>>>>> ", ou que é exatamente "=======" (com ou sem CR no fim).
   O "=======" sozinho também é sublinhado de título em Markdown: só passa se estiver na lista de exceções, vazia hoje. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// As marcas são montadas por repetição, para este arquivo não conter nenhuma no começo de linha.
const ABRE = '<'.repeat(7) + ' ';
const FECHA = '>'.repeat(7) + ' ';
const MEIO = '='.repeat(7);

/** Exceções explícitas: "arquivo:linha" onde um "=======" sozinho é legítimo. Vazia em 09/12. */
const EXCECOES: ReadonlySet<string> = new Set<string>([]);

export type Marca = { linha: number; texto: string };

/** Linhas (1-based) do texto que são marcas de conflito. */
export function acharMarcas(texto: string): Marca[] {
  const achadas: Marca[] = [];
  texto.split('\n').forEach((bruta, i) => {
    const l = bruta.endsWith('\r') ? bruta.slice(0, -1) : bruta;
    if (l.startsWith(ABRE) || l.startsWith(FECHA) || l === MEIO) achadas.push({ linha: i + 1, texto: l.slice(0, 60) });
  });
  return achadas;
}

/** Procura em arquivos (caminho relativo → conteúdo em bytes); binário (tem byte 0) fica de fora. */
export function marcasNosArquivos(arquivos: Iterable<[string, Buffer]>, excecoes = EXCECOES): string[] {
  const achados: string[] = [];
  for (const [caminho, bytes] of arquivos) {
    if (bytes.includes(0)) continue;
    for (const m of acharMarcas(bytes.toString('utf8'))) {
      const chave = `${caminho}:${m.linha}`;
      if (!excecoes.has(chave)) achados.push(`${chave}: ${m.texto}`);
    }
  }
  return achados;
}

function arquivosVersionados(raiz: string): Iterable<[string, Buffer]> {
  const lista = execFileSync('git', ['ls-files', '-z'], { cwd: raiz, maxBuffer: 64 * 1024 * 1024 })
    .toString('utf8').split('\0').filter(Boolean);
  return (function* () {
    for (const c of lista) {
      let bytes: Buffer;
      try { bytes = readFileSync(join(raiz, c)); } catch { continue; } // apagado na árvore de trabalho
      yield [c, bytes] as [string, Buffer];
    }
  })();
}

test('acharMarcas: cada marca no começo da linha é achada (LF e CRLF)', () => {
  const texto = ['ok', `${ABRE}HEAD`, 'nosso', MEIO, 'deles', `${FECHA}origin/main`, 'fim'].join('\n');
  assert.deepEqual(acharMarcas(texto).map((m) => m.linha), [2, 4, 6]);
  assert.deepEqual(acharMarcas(['a', MEIO, 'b'].join('\r\n')).map((m) => m.linha), [2]);
});

test('acharMarcas: texto com as marcas no meio da linha, ou parecido, passa', () => {
  const texto = [
    `antes ${ABRE}HEAD`, `  ${MEIO}`, `${MEIO}=`, `${MEIO} título`, `x ${FECHA}y`, '<'.repeat(6) + ' seis', '<'.repeat(7) + 'sem-espaço',
  ].join('\n');
  assert.deepEqual(acharMarcas(texto), []);
});

test('marcasNosArquivos: um arquivo temporário com cada marca reprova; binário e exceção ficam de fora', () => {
  const dir = mkdtempSync(join(tmpdir(), 'test13-'));
  try {
    const casos: Record<string, string> = {
      'abre.md': `x\n${ABRE}HEAD\n`, 'meio.ts': `x\n${MEIO}\n`, 'fecha.sh': `${FECHA}main\n`, 'limpo.md': `t\n=====\n`,
    };
    for (const [n, c] of Object.entries(casos)) writeFileSync(join(dir, n), c);
    const entradas: [string, Buffer][] = Object.keys(casos).map((n) => [n, readFileSync(join(dir, n))]);
    assert.deepEqual(marcasNosArquivos(entradas).map((a) => a.split(':').slice(0, 2).join(':')).sort(),
      ['abre.md:2', 'fecha.sh:1', 'meio.ts:2']);
    assert.deepEqual(marcasNosArquivos([['bin.png', Buffer.from([0, ...Buffer.from(`\n${MEIO}\n`)])]]), []);
    assert.deepEqual(marcasNosArquivos([['meio.ts', Buffer.from(`x\n${MEIO}\n`)]], new Set(['meio.ts:2'])), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('repositório: nenhum arquivo versionado tem marca de conflito', () => {
  const achados = marcasNosArquivos(arquivosVersionados(process.cwd()));
  assert.deepEqual(achados, [], `marcas de conflito encontradas (resolva o merge antes do commit):\n${achados.join('\n')}`);
});
