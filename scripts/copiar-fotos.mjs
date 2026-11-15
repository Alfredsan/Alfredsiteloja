// Copia as fotos de SITE_ORIGEM/assets/images (bytes exatos da Fase 3) para public/fotos.
// Roda sozinho antes de `npm run dev` e `npm run build`.
// SITE_ORIGEM vem da variável de ambiente ou do .env.local do app (ver site-origem.mjs).
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerSiteOrigem } from './site-origem.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const raizProjeto = lerSiteOrigem(join(aqui, '..'));
const destino = join(aqui, '..', 'public', 'fotos');

// nome no site → caminho de origem (relativo a SITE (2) INOVAÇÃO/)
const COPIAS = {
  "logo.webp": "assets/images/optimized/webp/image-001.webp",
  "generico.webp": "assets/images/optimized/webp/image-002.webp",
  "calabresa.webp": "assets/images/optimized/webp/image-003.webp",
  "alho.webp": "assets/images/optimized/webp/image-004.webp",
  "marguerita.webp": "assets/images/optimized/webp/image-005.webp",
  "milho-1.webp": "assets/images/optimized/webp/image-006.webp",
  "milho-2.webp": "assets/images/optimized/webp/image-007.webp",
  "mussarela.webp": "assets/images/optimized/webp/image-008.webp",
  "napolitano.webp": "assets/images/optimized/webp/image-009.webp",
  "branca-de-neve.webp": "assets/images/optimized/webp/image-010.webp",
  "bacon.webp": "assets/images/optimized/webp/image-011.webp",
  "frango-mussarela.webp": "assets/images/optimized/webp/image-012.webp",
  "atum.webp": "assets/images/optimized/webp/image-013.webp",
  "americana.webp": "assets/images/optimized/webp/image-014.webp",
  "caipira.webp": "assets/images/optimized/webp/image-015.webp",
  "caletos.webp": "assets/images/optimized/webp/image-016.webp",
  "palmito.webp": "assets/images/optimized/webp/image-017.webp",
  "portuguesa-2.webp": "assets/images/optimized/webp/image-018.webp",
  "quatro-queijos.webp": "assets/images/optimized/webp/image-019.webp",
  "suprema.webp": "assets/images/optimized/webp/image-020.webp",
  "toscana.webp": "assets/images/optimized/webp/image-021.webp",
  "vegetariana.webp": "assets/images/optimized/webp/image-022.webp",
  "maysa.webp": "assets/images/optimized/webp/image-023.webp",
  "frango-cream-cheese.webp": "assets/images/optimized/webp/image-024.webp",
  "a-moda-chefe-paulista.webp": "assets/images/optimized/webp/image-025.webp",
  "a-moda-do-fregues.webp": "assets/images/optimized/webp/image-026.webp",
  "mista.webp": "assets/images/optimized/webp/image-027.webp",
  "peperoni.webp": "assets/images/optimized/webp/image-028.webp",
  "romeu-e-julieta.webp": "assets/images/optimized/webp/image-029.webp",
  "frango-catupiry.webp": "assets/images/optimized/webp/image-030.webp",
  "bauru.webp": "assets/images/optimized/webp/image-031.webp",
  "baiana.webp": "assets/images/optimized/webp/image-032.webp",
  "portuguesa-1.webp": "assets/images/optimized/webp/image-033.webp",
  "baiacatu.webp": "assets/images/optimized/webp/image-034.webp",
  "francheddar.webp": "assets/images/optimized/webp/image-035.webp",
  "montagem-pizza.webp": "assets/images/optimized/webp/image-040.webp",
  "combo-1.jpg": "assets/images/original/image-037.jpg",
  "combo-2.webp": "assets/images/optimized/webp/image-038.webp",
  "combo-3.webp": "assets/images/optimized/webp/image-039.webp",
  // Pizzas sem fundo (14/11, 36 fotos, 800×800 com alfa): 27 padronizadas copiadas como estão e 9 convertidas. Ainda não ligadas ao cardápio (REF-1, P2a).
  "frango-catupiry-sem-fundo.webp": "assets/images/optimized/webp/image-041.webp",
  "bauru-sem-fundo.webp": "assets/images/optimized/webp/image-042.webp",
  "baiana-sem-fundo.webp": "assets/images/optimized/webp/image-043.webp",
  "portuguesa-1-sem-fundo.webp": "assets/images/optimized/webp/image-044.webp",
  "baiacatu-sem-fundo.webp": "assets/images/optimized/webp/image-045.webp",
  "francheddar-sem-fundo.webp": "assets/images/optimized/webp/image-046.webp",
  "calabresa-sem-fundo.webp": "assets/images/optimized/webp/image-047.webp",
  "alho-sem-fundo.webp": "assets/images/optimized/webp/image-048.webp",
  "marguerita-sem-fundo.webp": "assets/images/optimized/webp/image-049.webp",
  "milho-1-sem-fundo.webp": "assets/images/optimized/webp/image-050.webp",
  "milho-2-sem-fundo.webp": "assets/images/optimized/webp/image-051.webp",
  "mussarela-sem-fundo.webp": "assets/images/optimized/webp/image-052.webp",
  "napolitano-sem-fundo.webp": "assets/images/optimized/webp/image-053.webp",
  "branca-de-neve-sem-fundo.webp": "assets/images/optimized/webp/image-054.webp",
  "bacon-sem-fundo.webp": "assets/images/optimized/webp/image-055.webp",
  "frango-mussarela-sem-fundo.webp": "assets/images/optimized/webp/image-056.webp",
  "atum-sem-fundo.webp": "assets/images/optimized/webp/image-057.webp",
  "americana-sem-fundo.webp": "assets/images/optimized/webp/image-058.webp",
  "caipira-sem-fundo.webp": "assets/images/optimized/webp/image-059.webp",
  "carijo-sem-fundo.webp": "assets/images/optimized/webp/image-060.webp",
  "cinco-queijos-sem-fundo.webp": "assets/images/optimized/webp/image-061.webp",
  "caletos-sem-fundo.webp": "assets/images/optimized/webp/image-062.webp",
  "palmito-sem-fundo.webp": "assets/images/optimized/webp/image-063.webp",
  "portuguesa-2-sem-fundo.webp": "assets/images/optimized/webp/image-064.webp",
  "quatro-queijos-sem-fundo.webp": "assets/images/optimized/webp/image-065.webp",
  "suprema-sem-fundo.webp": "assets/images/optimized/webp/image-066.webp",
  "toscana-sem-fundo.webp": "assets/images/optimized/webp/image-067.webp",
  "vegetariana-sem-fundo.webp": "assets/images/optimized/webp/image-068.webp",
  "maysa-sem-fundo.webp": "assets/images/optimized/webp/image-069.webp",
  "frango-cream-cheese-sem-fundo.webp": "assets/images/optimized/webp/image-070.webp",
  "a-moda-chefe-paulista-sem-fundo.webp": "assets/images/optimized/webp/image-071.webp",
  "mista-sem-fundo.webp": "assets/images/optimized/webp/image-072.webp",
  "peperoni-sem-fundo.webp": "assets/images/optimized/webp/image-073.webp",
  "a-moda-da-patroa-sem-fundo.webp": "assets/images/optimized/webp/image-074.webp",
  "romeu-e-julieta-sem-fundo.webp": "assets/images/optimized/webp/image-075.webp",
  "brigadeiro-sem-fundo.webp": "assets/images/optimized/webp/image-076.webp",
  // Bebidas sem fundo (14/11, P2f): 720×720 com alfa, altura útil 666 px, geradas por scripts/enquadrar-bebidas.mjs. image-077 (lata b1) vem da v5 (Artifact), as outras 11 das PNGs novas.
  "coca-cola-350-sem-fundo.webp": "assets/images/optimized/webp/image-077.webp",
  "coca-cola-600-sem-fundo.webp": "assets/images/optimized/webp/image-078.webp",
  "coca-cola-zero-600-sem-fundo.webp": "assets/images/optimized/webp/image-079.webp",
  "coca-cola-1-5-sem-fundo.webp": "assets/images/optimized/webp/image-080.webp",
  "coca-cola-zero-1-5-sem-fundo.webp": "assets/images/optimized/webp/image-081.webp",
  "guarana-antarctica-1-5-sem-fundo.webp": "assets/images/optimized/webp/image-082.webp",
  "guarana-coroa-1-5-sem-fundo.webp": "assets/images/optimized/webp/image-083.webp",
  "coca-cola-2-sem-fundo.webp": "assets/images/optimized/webp/image-084.webp",
  "coca-cola-zero-2-sem-fundo.webp": "assets/images/optimized/webp/image-085.webp",
  "guarana-antarctica-2-sem-fundo.webp": "assets/images/optimized/webp/image-086.webp",
  "guarana-coroa-uai-2-sem-fundo.webp": "assets/images/optimized/webp/image-087.webp",
  "coca-cola-2-5-sem-fundo.webp": "assets/images/optimized/webp/image-088.webp"
};

mkdirSync(destino, { recursive: true });
let copiadas = 0, iguais = 0;
const faltando = [];
for (const [nome, origemRel] of Object.entries(COPIAS)) {
  const origem = raizProjeto ? join(raizProjeto, ...origemRel.split('/')) : null;
  const alvo = join(destino, nome);
  if (!origem || !existsSync(origem)) {
    // sem origem, a foto ainda vale se já estiver em public/fotos
    if (existsSync(alvo)) iguais++; else faltando.push(origemRel);
    continue;
  }
  if (existsSync(alvo) && statSync(alvo).size === statSync(origem).size) { iguais++; continue; }
  copyFileSync(origem, alvo);
  copiadas++;
}
if (faltando.length) {
  console.warn('\n[fotos] AVISO: não encontrei ' + faltando.length + ' arquivo(s) em assets/images:');
  for (const f of faltando) console.warn('  - ' + f);
  console.warn(raizProjeto
    ? `SITE_ORIGEM aponta para: ${raizProjeto}\n`
    : 'SITE_ORIGEM não está definida (no .env.local do app ou no ambiente).\n');
}
console.log(`[fotos] ${copiadas} copiada(s), ${iguais} já em dia — ${Object.keys(COPIAS).length} no total.`);
// Nenhuma foto disponível (nem copiada, nem já em public/fotos): o site sairia sem imagens. Para aqui.
if (copiadas + iguais === 0) {
  console.error('[fotos] ERRO: nenhuma foto disponível. Defina SITE_ORIGEM (no .env.local do app ou no ambiente) apontando para a pasta SITE (2) INOVAÇÃO.');
  process.exit(1);
}
