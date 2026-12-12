/* SEG-02 parcial (12/12): o checkout de HOJE contra um PostgREST LOCAL descartável, com o papel anon e cupons SINTÉTICOS.
   Roda o mesmo código do site: buscarCardapioSupabase (lista de cupons) + validarCupom (src/lib/checkout.ts).
   Uso: npx tsx scripts/banco-local/seg02-checkout.ts <url do PostgREST local>
   Imprime: quantos cupons a lista do site recebeu, se algum inativo veio, e o resultado de validarCupom para um código
   válido (TESTE-ATIVO), um inexistente (TESTE-NAO-EXISTE) e um inativo (TESTE-INATIVO). Recusa URL que não seja local. */
import { buscarCardapioSupabase } from '../../src/lib/cardapioSupabase';
import { validarCupom } from '../../src/lib/checkout';

const url = process.argv[2] ?? '';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url)) throw new Error('só PostgREST local (http://localhost:porta)');
const buscar = (u: string) => fetch(u.replace('/rest/v1/', '/'), { headers: { Accept: 'application/json' } });
(async () => {
const c = await buscarCardapioSupabase(url, 'sem-chave', buscar as typeof fetch);
const teste = c.cupons.filter((x) => x.codigo.startsWith('TESTE-'));
console.log(`lista=${teste.length} inativos_na_lista=${teste.filter((x) => x.ativo === false).length}`);
for (const cod of ['TESTE-ATIVO', 'TESTE-NAO-EXISTE', 'TESTE-INATIVO']) {
  const r = validarCupom(cod.toLowerCase(), c.cupons, 'delivery');
  console.log(`${cod}=${r === null ? 'vazio' : r.ok ? 'ok' : 'erro:' + r.erro}`);
}
})().catch((e) => { console.error(e); process.exit(2); });
