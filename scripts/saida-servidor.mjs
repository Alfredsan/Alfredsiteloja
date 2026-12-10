#!/usr/bin/env node
/* =====================================================================================================================
   TEST-12 (09/12, OK do Alfredo): o E2E reprova se o cardápio vier do cardapio.json.
   O app registra a queda para o cardápio salvo com a linha "[cardápio] Supabase indisponível, usando o cardápio salvo"
   (src/lib/dados.ts). Este módulo procura essa linha:
     - no lançador do E2E da homologação (scripts/e2e-homolog.mjs): a saída da rodada (Playwright + servidor) passa por
       `vigiarProcesso`, que a mostra no terminal e a grava, FILTRADA, em test-results/homolog/servidor-rodada.log; se a
       linha aparecer, a rodada sai com 1 mesmo com todos os testes verdes;
     - no CI: `node scripts/saida-servidor.mjs conferir build.log servidor.log` sai com 1 se a linha estiver em algum
       deles (a / é ISR, então o cardápio é lido no build e de novo no servidor).
   O filtro troca por <redigido> os valores passados (URL, chaves, login do admin de teste) e qualquer coisa com cara de
   chave ou de URL de banco. Não muda o app.

   GARANTIA (estreitada pelo parecer do ChatGPT, 10/12): este mecanismo SÓ reprova quando ENCONTRA a linha do fallback
   nos logs capturados (saída do build e do servidor). Ele não prova, sozinho, que o cardápio veio do banco:
     - o caminho SEM as variáveis do Supabase usa o cardapio.json SEM emitir a linha; esse caso é coberto por outros
       gates: no CI, o passo "Conferir o alvo (só a homologação)" (scripts/conferir-alvo.mjs ci), que recusa sem a URL
       da homologação e, desde 10/12, sem uma chave pública; no lançador local, as travas do scripts/e2e-homolog.mjs
       (URL e chave pública da homologação, aceita pelo Auth dela, antes de subir o servidor);
     - log não capturado (por exemplo, um processo fora do vigia) não é conferido.
   A saída é decodificada por StringDecoder, um por fluxo: um caractere de vários bytes (o "á" de "[cardápio]") cortado
   entre dois blocos do pipe não vira "�".
   ===================================================================================================================== */
import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LINHA_FALLBACK = '[cardápio] Supabase indisponível';
export const ARQUIVO_RODADA = path.join('test-results', 'homolog', 'servidor-rodada.log');

const PARECE_SEGREDO = [
  /sb_(?:publishable|secret)_[A-Za-z0-9_-]+/g,
  /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
  /postgres(?:ql)?:\/\/[^\s'"]+/g,
];

/** Filtro de texto: troca cada valor de `segredos` (com 6+ caracteres) e o que parecer chave ou URL de banco. */
export function criarFiltro(segredos = []) {
  const valores = [...new Set(segredos.filter((v) => typeof v === 'string' && v.length >= 6))]
    .sort((a, b) => b.length - a.length);
  return (texto) => {
    let t = String(texto);
    for (const v of valores) t = t.split(v).join('<redigido>');
    for (const re of PARECE_SEGREDO) t = t.replace(re, '<redigido>');
    return t;
  };
}

/** Números (1..n) das linhas que trazem a linha do fallback do cardápio. */
export function linhasComFallback(texto) {
  return String(texto).split(/\r?\n/).flatMap((l, i) => (l.includes(LINHA_FALLBACK) ? [i + 1] : []));
}

/**
 * Junta os blocos de um fluxo em linhas inteiras e filtradas. Os bytes passam por um StringDecoder (UTF-8), que guarda
 * o pedaço de um caractere cortado no fim de um bloco até o bloco seguinte. Corta por linha inteira: um segredo cortado
 * entre dois blocos não escapa do filtro. `empurrar(buf)` devolve as linhas completas (com "\n"); `terminar()` devolve o
 * resto, com "\n" no fim, ou "" se não houver resto.
 */
export function criarJuntadorDeLinhas(filtrar) {
  const decodificador = new StringDecoder('utf8');
  let resto = '';
  return {
    empurrar(buf) {
      const texto = resto + (typeof buf === 'string' ? buf : decodificador.write(buf));
      const corte = texto.lastIndexOf('\n') + 1;
      resto = texto.slice(corte);
      return corte ? filtrar(texto.slice(0, corte)) : '';
    },
    terminar() {
      const texto = resto + decodificador.end();
      resto = '';
      return texto ? filtrar(texto) + '\n' : '';
    },
  };
}

/**
 * Roda um processo, repassa a saída (filtrada) para o terminal, grava a saída filtrada em `arquivoLog` no fim e diz se
 * a linha do fallback apareceu. Devolve { codigo, fallback, linhas }. O arquivo é gravado DEPOIS do processo terminar,
 * porque o Playwright limpa a pasta de saída (test-results/homolog) quando começa.
 */
export function vigiarProcesso(comando, args, { env, cwd, segredos = [], arquivoLog, saida = process.stdout, erro = process.stderr } = {}) {
  const filtrar = criarFiltro(segredos);
  const pedacos = [];
  const juntadores = { out: criarJuntadorDeLinhas(filtrar), err: criarJuntadorDeLinhas(filtrar) };
  const repassar = (qual, destino) => (buf) => {
    const limpo = juntadores[qual].empurrar(buf);
    if (!limpo) return;
    pedacos.push(limpo);
    destino.write(limpo);
  };
  return new Promise((resolve) => {
    const filho = spawn(comando, args, { cwd, env, stdio: ['inherit', 'pipe', 'pipe'], shell: false });
    filho.stdout.on('data', repassar('out', saida));
    filho.stderr.on('data', repassar('err', erro));
    const fim = (codigo) => {
      for (const [qual, destino] of [['out', saida], ['err', erro]]) {
        const limpo = juntadores[qual].terminar();
        if (limpo) { pedacos.push(limpo); destino.write(limpo); }
      }
      const tudo = pedacos.join('');
      if (arquivoLog) { fs.mkdirSync(path.dirname(arquivoLog), { recursive: true }); fs.writeFileSync(arquivoLog, tudo); }
      const linhas = linhasComFallback(tudo);
      resolve({ codigo: codigo ?? 1, fallback: linhas.length > 0, linhas });
    };
    filho.on('error', () => fim(1));
    filho.on('close', fim);
  });
}

/** CLI do CI: `conferir <arquivo>...` → 0 sem a linha; 1 com a linha (mostra arquivo:linha); 2 se faltar arquivo. */
function cli(argv) {
  const [acao, ...arquivos] = argv;
  if (acao !== 'conferir' || !arquivos.length) {
    console.error('uso: node scripts/saida-servidor.mjs conferir <arquivo>...');
    return 2;
  }
  let achou = 0;
  for (const a of arquivos) {
    if (!fs.existsSync(a)) { console.error(`TEST-12: o arquivo ${a} não existe (não dá para provar que o cardápio veio do banco).`); return 2; }
    for (const n of linhasComFallback(fs.readFileSync(a, 'utf8'))) { console.error(`TEST-12: ${a}:${n}: a linha do fallback do cardápio apareceu.`); achou++; }
  }
  if (achou) {
    console.error(`TEST-12 REPROVADO: o cardápio veio do cardapio.json (${achou} ocorrência(s) de "${LINHA_FALLBACK}").`);
    return 1;
  }
  console.log(`TEST-12 ok: nenhuma linha "${LINHA_FALLBACK}" em ${arquivos.join(', ')}.`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = cli(process.argv.slice(2));
}
