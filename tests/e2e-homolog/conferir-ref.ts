/* TEST-4: conferência do ref antes dos testes do E2E da homologação (globalSetup do playwright.homolog.config.ts).
   O servidor (next dev na 3100) já está no ar. Pede as páginas que os testes usam, para o Next compilá-las, e:
     1) no que vai para o NAVEGADOR (HTML e todo JavaScript do mesmo endereço): o ref da produção não pode aparecer.
        (Neste app o Supabase só é chamado no servidor; a URL não precisa ir para o navegador.)
     2) no que o servidor COMPILOU (.next-homolog/server, limpo a cada rodada; o Next escreve ali as NEXT_PUBLIC_*):
        o ref da homologação tem de aparecer e o da produção não.
   Qualquer falha para a rodada antes do primeiro teste. Não imprime valor de variável nenhuma. */
import fs from 'node:fs';
import path from 'node:path';
import type { FullConfig } from '@playwright/test';

const HOMOLOG_REF = 'lyxlfhoajxqsdxodlqph';
const PROD_REF = 'rlwmeirtxlocznbpfvff';
const PAGINAS = ['/', '/admin/login'];

function arquivos(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? arquivos(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

export default async function conferirRef(config: FullConfig) {
  const base = config.projects[0]?.use.baseURL ?? 'http://localhost:3100';
  if (new URL(base).port !== '3100') throw new Error('E2E da homologação: baseURL tem de ser a porta 3100');

  const vistos = new Set<string>();
  let navegador = '';
  for (const pagina of PAGINAS) {
    const r = await fetch(new URL(pagina, base));
    if (!r.ok) throw new Error(`E2E da homologação: ${pagina} respondeu ${r.status}`);
    const html = await r.text();
    navegador += html;
    for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) {
      const u = new URL(m[1].replace(/&amp;/g, '&'), base);
      if (u.origin !== new URL(base).origin || vistos.has(u.href)) continue;
      vistos.add(u.href);
      navegador += await (await fetch(u)).text();
    }
  }
  if (navegador.includes(PROD_REF)) throw new Error('E2E da homologação PARADO: o ref da PRODUÇÃO aparece no código servido ao navegador');

  const compilado = arquivos(path.resolve('.next-homolog', 'server')).filter((a) => /\.(js|json)$/.test(a));
  let temHomolog = false;
  for (const a of compilado) {
    const t = fs.readFileSync(a, 'utf8');
    if (t.includes(PROD_REF)) throw new Error(`E2E da homologação PARADO: o ref da PRODUÇÃO aparece no compilado do servidor (${path.basename(a)})`);
    if (t.includes(HOMOLOG_REF)) temHomolog = true;
  }
  if (!temHomolog) throw new Error('E2E da homologação PARADO: o ref da homologação não aparece no compilado do servidor');
  console.log(`conferência do ref ok: ${vistos.size} scripts do navegador e ${compilado.length} arquivos do servidor, sem o ref da produção; ` +
    'o servidor compilou com o ref da homologação');
}
