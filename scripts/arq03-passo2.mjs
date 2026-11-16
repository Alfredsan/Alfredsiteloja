// ARQ-03, PASSO 2 (dados): gera o SQL do passo 2 e confere os ids contra public/fotos e src/lib/fotos.ts.
// SÓ GERA: escreve supabase/pendentes/arq03-passo2.sql e NÃO aplica nada no banco. Fora do npm test.
// Uso: node scripts/arq03-passo2.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const D = JSON.parse(readFileSync(join(raiz, 'src', 'data', 'cardapio.json'), 'utf8'));

const produtos = [];   // [id, imagem_id_nova]
const opcoes = [];     // [grupo_id, id, imagem_id_nova]
for (const c of D.menu) for (const p of c.products || []) {
  if (p.semFundo === true) produtos.push([p.id, p.imageId]);
  for (const g of p.groups || []) for (const o of g.options || []) if (o.semFundo === true) opcoes.push([g.id, o.id, o.imageId]);
}
// Regra do Alfredo (16/11): o passo 2 NUNCA grava '' (nem espaço) em imagem_id_nova.
for (const [, nova] of produtos) if (!nova || !nova.trim()) throw new Error('produto com semFundo e imageId vazio');
for (const [, , nova] of opcoes) if (!nova || !nova.trim()) throw new Error('opção com semFundo e imageId vazio');

const ids = [...new Set([...produtos.map((x) => x[1]), ...opcoes.map((x) => x[2])])].sort();
const arquivos = new Set(readdirSync(join(raiz, 'public', 'fotos')).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, '')));
const mapa = new Map([...readFileSync(join(raiz, 'src', 'lib', 'fotos.ts'), 'utf8').matchAll(/"([^"]+)":\s*"\/fotos\/([^"]+)\.webp"/g)].map((m) => [m[1], m[2]]));
const semArquivo = ids.filter((i) => !arquivos.has(i));
const semMapa = ids.filter((i) => mapa.get(i) !== i);
const arqSemFundo = [...arquivos].filter((a) => a.endsWith('-sem-fundo')).sort();
const arquivosNaoUsados = arqSemFundo.filter((a) => !ids.includes(a));
console.log(`ids distintos que o SQL grava: ${ids.length} (produtos: ${new Set(produtos.map((x) => x[1])).size}, sabores: ${new Set(opcoes.map((x) => x[2])).size})`);
console.log(`linhas que o SQL atinge: produtos ${produtos.length}, opcoes ${opcoes.length}`);
console.log(`arquivos *-sem-fundo.webp em public/fotos: ${arqSemFundo.length}`);
console.log(`ids do SQL SEM arquivo em public/fotos: ${semArquivo.length}${semArquivo.length ? ' → ' + semArquivo.join(', ') : ''}`);
console.log(`ids do SQL SEM entrada igual em src/lib/fotos.ts: ${semMapa.length}${semMapa.length ? ' → ' + semMapa.join(', ') : ''}`);
console.log(`arquivos *-sem-fundo que o SQL não usa: ${arquivosNaoUsados.length}${arquivosNaoUsados.length ? ' → ' + arquivosNaoUsados.join(', ') : ''}`);
if (semArquivo.length || semMapa.length) { console.error('ABORTADO: há id sem arquivo ou sem mapa.'); process.exit(1); }

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const vProd = produtos.map(([id, n]) => `    (${q(id)}, ${q(n)})`).join(',\n');
// Opções: os grupos que têm EXATAMENTE a mesma lista de sabores viram um produto cartesiano (grupos x sabores), o que deixa
// o SQL curto e revisável; os demais ficam explícitos. A regra nova = id || '-sem-fundo' é conferida aqui e a expansão tem de
// dar exatamente as mesmas linhas de `opcoes` (a conferência dura de 240 no SQL e o conferir-banco-arq03 pegam qualquer desvio).
for (const [, id, nova] of opcoes) if (nova !== id + '-sem-fundo') throw new Error(`opção ${id}: imageId ${nova} não segue id-sem-fundo`);
const porGrupo = new Map();
for (const [g, id] of opcoes) porGrupo.set(g, [...(porGrupo.get(g) ?? []), id]);
const porLista = new Map();
for (const [g, lista] of porGrupo) { const k = lista.join('|'); porLista.set(k, [...(porLista.get(k) ?? []), g]); }
const blocosCart = [...porLista].filter(([, gs]) => gs.length > 1);
const explicitas = [...porLista].filter(([, gs]) => gs.length === 1).flatMap(([k, [g]]) => k.split('|').map((id) => [g, id]));
const esperadoPares = new Set(opcoes.map(([g, id]) => g + '/' + id));
const expandido = [...blocosCart.flatMap(([k, gs]) => gs.flatMap((g) => k.split('|').map((id) => g + '/' + id))), ...explicitas.map(([g, id]) => g + '/' + id)];
if (expandido.length !== opcoes.length || new Set(expandido).size !== opcoes.length || expandido.some((x) => !esperadoPares.has(x))) throw new Error('a expansão do produto cartesiano não bate com as opções do cardapio.json');
const NL = '\n';
console.log(`opções: ${blocosCart.length} bloco(s) cartesiano(s) cobrindo ${blocosCart.reduce((n, [k, gs]) => n + gs.length * k.split('|').length, 0)} linhas + ${explicitas.length} explícitas`);
const bloco = ([k, gs]) => {
  const ids = k.split('|');
  return [
    `  -- grupos de pizza que têm os mesmos ${ids.length} sabores (${gs.join(', ')}):`,
    `    select g.grupo_id, s.id, s.id || '-sem-fundo'`,
    `    from (values ${gs.map((g) => `(${q(g)})`).join(', ')}) as g(grupo_id)`,
    `    cross join (values`,
    `      ${ids.map((id) => `(${q(id)})`).join(',' + NL + '      ')}`,
    `    ) as s(id)`,
  ].join(NL);
};
const vOpc = [
  ...blocosCart.map(bloco),
  [`  -- os demais grupos, linha a linha (${explicitas.length} linhas):`,
   `    select * from (values`,
   explicitas.map(([g, id]) => `      (${q(g)}, ${q(id)}, ${q(id + '-sem-fundo')})`).join(',' + NL),
   `    ) as e(grupo_id, id, nova)`].join(NL),
].join(NL + '  union all' + NL);

const sql = `-- ARQ-03, PASSO 2 (dados). GERADO por scripts/arq03-passo2.mjs a partir de src/data/cardapio.json.
-- APLICADO em 16/11/2026, com OK do Alfredo ("OK Passo 2 — deploy Ready confirmado"), por execute_sql em uma só chamada (begin ... commit).
-- Resultado: 12 produtos e 240 opções; conferir-banco-arq03 = "banco IGUAL". Mantido como registro; é idempotente (rodar de novo atinge 0 linhas).
-- Escreve só nas colunas novas (imagem_id_nova, sem_fundo); imagem_id não é tocada. Nunca grava '' (o gerador recusa).
-- Casa as linhas pela CHAVE (produtos.id; opcoes: grupo_id + id), nunca por título/nome.
-- Idempotente: só atinge linhas com imagem_id_nova IS NULL; rodar de novo atinge 0 linhas. Tudo numa transação:
-- se uma contagem não bater, levanta exceção e a transação inteira volta atrás.
begin;

-- ANTES (conferência): produtos ${produtos.length} a atingir, opcoes ${opcoes.length} a atingir.
select
  (select count(*) from public.produtos where imagem_id_nova is not null) as produtos_ja_preenchidos,
  (select count(*) from public.opcoes   where imagem_id_nova is not null) as opcoes_ja_preenchidas,
  (select count(*) from public.produtos) as produtos_total,
  (select count(*) from public.opcoes)   as opcoes_total;

with v(id, nova) as (values
${vProd}
), r as (
  update public.produtos p set imagem_id_nova = v.nova, sem_fundo = true
  from v where p.id = v.id and p.imagem_id_nova is null
  returning 1
) select count(*) as produtos_atingidos from r;

with v(grupo_id, id, nova) as (
${vOpc}
), r as (
  update public.opcoes o set imagem_id_nova = v.nova, sem_fundo = true
  from v where o.grupo_id = v.grupo_id and o.id = v.id and o.imagem_id_nova is null
  returning 1
) select count(*) as opcoes_atingidas from r;

-- DEPOIS (conferência dura: o estado final precisa ser exatamente ${produtos.length} e ${opcoes.length}, sem '' e sem sem_fundo falso).
do $$
declare p int; o int; vazios int;
begin
  select count(*) into p from public.produtos where imagem_id_nova is not null and sem_fundo is true;
  select count(*) into o from public.opcoes   where imagem_id_nova is not null and sem_fundo is true;
  select (select count(*) from public.produtos where btrim(imagem_id_nova) = '')
       + (select count(*) from public.opcoes   where btrim(imagem_id_nova) = '') into vazios;
  if p <> ${produtos.length} or o <> ${opcoes.length} or vazios <> 0 then
    raise exception 'ARQ-03 passo 2: contagem inesperada (produtos %, opcoes %, vazios %)', p, o, vazios;
  end if;
end $$;

select
  (select count(*) from public.produtos where imagem_id_nova is not null and sem_fundo is true) as produtos_depois,
  (select count(*) from public.opcoes   where imagem_id_nova is not null and sem_fundo is true) as opcoes_depois,
  (select count(*) from public.produtos) as produtos_total,
  (select count(*) from public.opcoes)   as opcoes_total;

commit;

-- REVERSÃO (não executar sem OK). Antes do passo 2 as 4 colunas novas estavam 100% vazias (0 preenchidas em produtos e em opcoes,
-- conferido em 16/11), então voltar a esse estado é limpar as duas colunas nas linhas preenchidas. Só vale enquanto nenhum outro
-- escritor (ex.: o painel do dono, P5) usar essas colunas; depois disso, a reversão precisa de uma lista explícita.
-- begin;
-- update public.produtos set imagem_id_nova = null, sem_fundo = null where imagem_id_nova is not null or sem_fundo is not null;
-- update public.opcoes   set imagem_id_nova = null, sem_fundo = null where imagem_id_nova is not null or sem_fundo is not null;
-- commit;
`;
writeFileSync(join(raiz, 'supabase', 'pendentes', 'arq03-passo2.sql'), sql);
console.log(`SQL gravado em supabase/pendentes/arq03-passo2.sql (${sql.split('\n').length} linhas). NADA foi aplicado.`);
