/* ARQ-03: conferência SÓ DE LEITURA do banco vivo contra src/data/cardapio.json. Fora do npm test.
   Usa a chave PÚBLICA (a mesma do site; a RLS só libera leitura). Nunca usa a service role.
   Uso: npx tsx scripts/conferir-banco-arq03.ts            (lê NEXT_PUBLIC_SUPABASE_* de .env.local)
   Mostra: (1) contagens esperadas (JSON) e encontradas (banco); (2) as linhas que o passo 2 atingiria;
   (3) as divergências campo a campo entre o cardápio montado do banco e o cardapio.json. Sai com 1 se houver divergência. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import dados from '../src/data/cardapio.json';
import { buscarCardapioSupabase, CONSULTAS } from '../src/lib/cardapioSupabase';

const lerEnv = (): Record<string, string> => {
  const o: Record<string, string> = {};
  try { for (const l of readFileSync(join(process.cwd(), '.env.local'), 'utf8').split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) o[m[1]] = m[2].replace(/^["']|["']$/g, ''); } } catch { /* sem .env.local */ }
  return o;
};
const env = { ...lerEnv(), ...process.env } as Record<string, string>;
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const chave = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !chave) { console.error('Faltam NEXT_PUBLIC_SUPABASE_URL e a chave pública no .env.local.'); process.exit(2); }

type No = Record<string, unknown>;
const achatar = (menu: unknown) => {
  const prod = new Map<string, No>(), opc = new Map<string, No>();
  for (const c of (menu as { products: No[] }[])) for (const p of (c.products as (No & { groups?: { id: string; options?: No[] }[] })[])) {
    prod.set(String(p.id), p);
    for (const g of p.groups ?? []) for (const o of g.options ?? []) opc.set(`${g.id}/${o.id}`, o);
  }
  return { prod, opc };
};
const vazio = (v: unknown) => v === undefined || v === null || v === '';
const CAMPOS = ['imageId', 'semFundo'];

async function main(): Promise<number> {
  const esperado = achatar(dados.menu);
  const banco = await buscarCardapioSupabase(url, chave);
  const real = achatar(banco.menu);

  const contar = (m: Map<string, No>) => ({ total: m.size, comImageId: [...m.values()].filter((x) => !vazio(x.imageId)).length, semFundo: [...m.values()].filter((x) => x.semFundo === true).length });
  console.log('CONTAGENS (JSON esperado × banco vivo, lido pela API pública)');
  for (const [nome, e, r] of [['produtos', esperado.prod, real.prod], ['opcoes', esperado.opc, real.opc]] as const) {
    console.log(`  ${nome.padEnd(9)} total ${contar(e).total} × ${contar(r).total} · com foto ${contar(e).comImageId} × ${contar(r).comImageId} · semFundo ${contar(e).semFundo} × ${contar(r).semFundo}`);
  }
  const faltandoNoBanco = [...esperado.prod.keys()].filter((k) => !real.prod.has(k)).length + [...esperado.opc.keys()].filter((k) => !real.opc.has(k)).length;
  const sobrandoNoBanco = [...real.prod.keys()].filter((k) => !esperado.prod.has(k)).length + [...real.opc.keys()].filter((k) => !esperado.opc.has(k)).length;
  console.log(`  linhas do JSON que não existem no banco: ${faltandoNoBanco} · linhas do banco que não existem no JSON: ${sobrandoNoBanco}`);

  const alvoProd = [...esperado.prod].filter(([, x]) => x.semFundo === true), alvoOpc = [...esperado.opc].filter(([, x]) => x.semFundo === true);
  const existentes = alvoProd.filter(([k]) => real.prod.has(k)).length + alvoOpc.filter(([k]) => real.opc.has(k)).length;
  console.log(`PASSO 2: o SQL atinge ${alvoProd.length} produtos + ${alvoOpc.length} opções = ${alvoProd.length + alvoOpc.length}; existem no banco: ${existentes}`);

  const dif: string[] = [];
  const comparar = (tipo: string, e: Map<string, No>, r: Map<string, No>) => {
    for (const [k, x] of e) {
      const y = r.get(k); if (!y) continue;
      for (const campo of Object.keys({ ...x, ...y })) {
        if (campo === 'groups' || campo === 'options') continue;
        const a = x[campo], b = y[campo];
        if ((vazio(a) && vazio(b)) || JSON.stringify(a) === JSON.stringify(b)) continue;
        dif.push(`${tipo} ${k}: ${campo} json=${JSON.stringify(a)} banco=${JSON.stringify(b)}`);
      }
    }
  };
  comparar('produto', esperado.prod, real.prod);
  comparar('opcao', esperado.opc, real.opc);
  const porCampo: Record<string, number> = {};
  for (const d of dif) { const c = d.split(': ')[1].split(' ')[0]; porCampo[c] = (porCampo[c] ?? 0) + 1; }
  console.log(`DIVERGÊNCIAS campo a campo: ${dif.length}${dif.length ? ' (por campo: ' + JSON.stringify(porCampo) + ')' : ''}`);
  for (const d of dif.slice(0, 6)) console.log('  ' + d);
  if (dif.length > 6) console.log(`  … e mais ${dif.length - 6}`);
  const soColunas = dif.every((d) => CAMPOS.some((c) => d.includes(`: ${c} `)));
  console.log(dif.length === 0 ? 'RESULTADO: banco IGUAL ao cardapio.json.' : soColunas ? 'RESULTADO: só divergem imageId/semFundo (o que o passo 2 corrige).' : 'RESULTADO: há divergência FORA de imageId/semFundo — investigar.');
    void CONSULTAS;
  return dif.length === 0 ? 0 : 1;
}
main().then((c) => process.exit(c), (e) => { console.error(e); process.exit(2); });
