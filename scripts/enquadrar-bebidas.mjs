// P2f: enquadra as 12 fotos de bebida no padrão da v5 e grava em SITE_ORIGEM/assets/images/optimized/webp (image-077 a image-088).
// Especificação (Alfredo, 14/11): recorta pela caixa do alfa (≥128), põe num canvas 720×720 transparente,
// altura útil 666 px (92,5%), margem de 27 px em cima e embaixo, centralizado, só reduz (nunca amplia).
// WebP com alfa, qualidade 87, alphaQuality 100. Não sobrescreve arquivo existente.
// Uso: node scripts/enquadrar-bebidas.mjs "<pasta das fotos novas>" "<png da lata do Artifact>" [--gravar]
// Sem --gravar só mede e mostra o que faria.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { lerSiteOrigem } from './site-origem.mjs';

const LADO = 720, ALTURA_UTIL = 666, LIMIAR_ALFA = 128;
const [pastaFotos, arquivoLata] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const gravar = process.argv.includes('--gravar');
const origem = lerSiteOrigem();
if (!pastaFotos || !arquivoLata || !origem) { console.error('faltam argumentos ou SITE_ORIGEM'); process.exit(1); }
const destino = path.join(origem, 'assets', 'images', 'optimized', 'webp');

// id da bebida, id da foto, arquivo de origem (null = lata do Artifact, já enquadrada na v5)
const BEBIDAS = [
  ['b1', 'coca-cola-350-sem-fundo', null],
  ['b2', 'coca-cola-600-sem-fundo', 'Coca-Cola_600ml.png'],
  ['b3', 'coca-cola-zero-600-sem-fundo', 'Coca-Cola Zero 600 ml.png'],
  ['b4', 'coca-cola-1-5-sem-fundo', 'Coca-Cola 1,5 L (Garrafa)editar.png'],
  ['b5', 'coca-cola-zero-1-5-sem-fundo', 'coca zero.png'],
  ['b6', 'guarana-antarctica-1-5-sem-fundo', 'Guaraná Antarctica 1,5 L.png'],
  ['b7', 'guarana-coroa-1-5-sem-fundo', 'Guaraná Coroa 1,5 L.png'],
  ['b8', 'coca-cola-2-sem-fundo', 'Coca-Cola 2 L.png'],
  ['b9', 'coca-cola-zero-2-sem-fundo', 'Coca-Cola Zero 2 La.png'],
  ['b10', 'guarana-antarctica-2-sem-fundo', 'Guaraná Antarctica 2 L (2).png'],
  ['b11', 'guarana-coroa-uai-2-sem-fundo', 'Guaraná Coroa_UAI 2 L..png'],
  ['b12', 'coca-cola-2-5-sem-fundo', 'Coca-Cola 2,5 L.png'],
];

/** Caixa do alfa ≥ 128 (esquerda, topo, largura, altura). */
async function caixaUtil(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] >= LIMIAR_ALFA) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

let n = 77;
for (const [bid, fotoId, arq] of BEBIDAS) {
  const nome = `image-0${n}.webp`;
  const alvo = path.join(destino, nome);
  if (fs.existsSync(alvo)) { console.error(`${nome} já existe: não sobrescrevo`); process.exit(1); }
  const entrada = fs.readFileSync(arq ? path.join(pastaFotos, arq) : arquivoLata);
  const caixa = await caixaUtil(entrada);
  const recorte = await sharp(entrada).extract(caixa).toBuffer();
  const escala = Math.min(1, ALTURA_UTIL / caixa.height); // só reduz
  const w = Math.round(caixa.width * escala), h = Math.round(caixa.height * escala);
  const peca = escala < 1 ? await sharp(recorte).resize(w, h, { kernel: 'lanczos3' }).toBuffer() : recorte;
  const saida = await sharp({ create: { width: LADO, height: LADO, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: peca, left: Math.round((LADO - w) / 2), top: Math.round((LADO - h) / 2) }])
    .webp({ quality: 87, alphaQuality: 100 }).toBuffer();
  console.log(`${bid.padEnd(3)} ${nome} ${fotoId.padEnd(34)} caixa ${caixa.width}×${caixa.height} → ${w}×${h} · ${(saida.length / 1024).toFixed(1)} KB`);
  if (gravar) fs.writeFileSync(alvo, saida, { flag: 'wx' });
  n++;
}
console.log(gravar ? 'gravado.' : 'simulação (use --gravar).');
