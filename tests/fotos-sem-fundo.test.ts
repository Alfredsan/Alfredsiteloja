/* P2a / REF-1: consistência entre o dado (semFundo no cardapio.json) e as fotos de verdade (public/fotos).
   1. Toda foto marcada com semFundo true tem os 4 cantos com alfa 0.
   2. Nenhuma foto com cantos transparentes (a checagem da v5, canvas 24×24) fica sem a marca.
   3. A mesma foto nunca aparece com marcas diferentes, e todo imageId usado tem arquivo.
   Por que no dado e não só no navegador: aberto por file:// a detecção por canvas não roda; o dado é a fonte. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import cardapio from '../src/data/cardapio.json';
import { FOTOS } from '@/lib/fotos';
import { cantosTransparentes, LADO_AMOSTRA } from '@/lib/foto';

interface Uso { imageId: string; semFundo: boolean; onde: string }
type Objeto = { imageId?: string; semFundo?: boolean; id?: string; title?: string; [k: string]: unknown };

/** Todo objeto do menu (produto ou opção) que tem imageId. */
function usos(): Uso[] {
  const out: Uso[] = [];
  const andar = (o: unknown, caminho: string) => {
    if (Array.isArray(o)) return o.forEach((x, i) => andar(x, `${caminho}[${i}]`));
    if (o && typeof o === 'object') {
      const x = o as Objeto;
      if (typeof x.imageId === 'string' && x.imageId) out.push({ imageId: x.imageId, semFundo: x.semFundo === true, onde: `${caminho} (${x.id ?? x.title})` });
      for (const [k, v] of Object.entries(x)) andar(v, `${caminho}.${k}`);
    }
  };
  andar((cardapio as { menu: unknown }).menu, 'menu');
  return out;
}

const caminhoDaFoto = (imageId: string): string | null => {
  const rel = FOTOS[imageId];
  return rel ? path.join(process.cwd(), 'public', ...rel.split('/').filter(Boolean)) : null;
};

/** Alfa dos 4 cantos da foto inteira (NO, NE, SO, SE). */
async function alfaDosCantos(arq: string | Buffer): Promise<{ alfas: number[]; temAlfa: boolean }> {
  const meta = await sharp(arq).metadata();
  const { data, info } = await sharp(arq).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const a = (x: number, y: number) => data[(y * w + x) * 4 + 3];
  return { alfas: [a(0, 0), a(w - 1, 0), a(0, h - 1), a(w - 1, h - 1)], temAlfa: !!meta.hasAlpha };
}

/** A checagem da v5: reduz a foto a 24×24 e olha o alfa dos 4 cantos (mesma função da Foto). */
async function cantosComoNaV5(arq: string | Buffer): Promise<boolean> {
  const { data } = await sharp(arq).ensureAlpha().resize(LADO_AMOSTRA, LADO_AMOSTRA, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  return cantosTransparentes(data);
}

const porFoto = (() => {
  const m = new Map<string, { marcas: Set<boolean>; onde: string[] }>();
  for (const u of usos()) {
    const e = m.get(u.imageId) ?? { marcas: new Set<boolean>(), onde: [] };
    e.marcas.add(u.semFundo); e.onde.push(u.onde); m.set(u.imageId, e);
  }
  return m;
})();

describe('as ferramentas do teste (imagens sintéticas)', () => {
  const transparenteNosCantos = () => sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: { width: 32, height: 32, channels: 4, background: { r: 200, g: 40, b: 20, alpha: 1 } } }, left: 16, top: 16 }]).png().toBuffer();
  const opaca = () => sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 200, g: 40, b: 20 } } }).png().toBuffer();

  it('foto com cantos transparentes: alfa 0 nos 4 cantos e a checagem da v5 dá true', async () => {
    const b = await transparenteNosCantos();
    assert.deepEqual((await alfaDosCantos(b)).alfas, [0, 0, 0, 0]);
    assert.equal(await cantosComoNaV5(b), true);
  });

  it('foto opaca (sem alfa): cantos 255 e a checagem da v5 dá false', async () => {
    const b = await opaca();
    const r = await alfaDosCantos(b);
    assert.deepEqual(r.alfas, [255, 255, 255, 255]);
    assert.equal(r.temAlfa, false);
    assert.equal(await cantosComoNaV5(b), false);
  });
});

describe('fotos do cardápio (public/fotos x cardapio.json)', () => {
  it('há fotos no cardápio e pelo menos uma marcada semFundo', () => {
    assert.ok(porFoto.size > 0);
    assert.ok([...porFoto.values()].some((e) => e.marcas.has(true)), 'nenhuma foto com semFundo true');
  });

  it('todo imageId usado está em fotos.ts e tem arquivo em public/fotos', () => {
    const faltando: string[] = [];
    for (const [id, e] of porFoto) {
      const arq = caminhoDaFoto(id);
      if (!arq || !fs.existsSync(arq)) faltando.push(`${id} (${e.onde[0]})`);
    }
    assert.deepEqual(faltando, []);
  });

  it('a mesma foto nunca aparece com marcas diferentes', () => {
    const mistas = [...porFoto].filter(([, e]) => e.marcas.size > 1).map(([id, e]) => `${id}: ${e.onde.join(' | ')}`);
    assert.deepEqual(mistas, []);
  });

  it('toda foto com semFundo true tem os 4 cantos com alfa 0 (e alfa na imagem)', async () => {
    const ruins: string[] = [];
    for (const [id, e] of porFoto) {
      if (!e.marcas.has(true)) continue;
      const r = await alfaDosCantos(caminhoDaFoto(id)!);
      if (!r.temAlfa || r.alfas.some((a) => a !== 0)) ruins.push(`${id}: alfa nos cantos ${r.alfas.join('/')}, canal de alfa ${r.temAlfa} (${e.onde[0]})`);
    }
    assert.deepEqual(ruins, []);
  });

  it('nenhuma foto com cantos transparentes fica sem a marca semFundo', async () => {
    const sem: string[] = [];
    for (const [id, e] of porFoto) {
      if (e.marcas.has(true)) continue;
      if (await cantosComoNaV5(caminhoDaFoto(id)!)) sem.push(`${id} tem cantos transparentes mas o dado não marca semFundo (${e.onde[0]})`);
    }
    assert.deepEqual(sem, []);
  });
});

/* P2f: as 12 bebidas (b1–b12) usam foto sem fundo no padrão da v5: 720×720 com alfa, altura útil 666 px
   (caixa do alfa ≥128), margem de 27 px em cima e embaixo, centrada. Ver scripts/enquadrar-bebidas.mjs. */
describe('bebidas sem fundo (b1–b12, P2f)', () => {
  const bebidas = (cardapio as { menu: { products: Objeto[] }[] }).menu.flatMap((c) => c.products).filter((p) => /^b\d+$/.test(String(p.id)));

  it('são 12, todas com imageId <produto>-sem-fundo e semFundo true', () => {
    assert.equal(bebidas.length, 12);
    const ruins = bebidas.filter((b) => !/-sem-fundo$/.test(String(b.imageId)) || b.semFundo !== true).map((b) => String(b.id));
    assert.deepEqual(ruins, []);
  });

  it('cada bebida tem uma foto própria (sem repetir imageId)', () => {
    assert.equal(new Set(bebidas.map((b) => b.imageId)).size, 12);
  });

  it('as fotos têm 720×720, alfa, 4 cantos com alfa 0, altura útil 666 px (±1) e margens iguais em cima e embaixo', async () => {
    const ruins: string[] = [];
    for (const b of bebidas) {
      const arq = caminhoDaFoto(String(b.imageId))!;
      const { data, info } = await sharp(arq).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const { width: w, height: h } = info;
      let y0 = h, y1 = -1, x0 = w, x1 = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] >= 128) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      }
      const alt = y1 - y0 + 1, cima = y0, baixo = h - 1 - y1, esq = x0, dir = w - 1 - x1;
      const cantos = (await alfaDosCantos(arq)).alfas;
      const problemas: string[] = [];
      if (w !== 720 || h !== 720) problemas.push(`${w}×${h}`);
      if (Math.abs(alt - 666) > 1) problemas.push(`altura útil ${alt}`);
      if (Math.abs(cima - baixo) > 1) problemas.push(`margens ${cima}/${baixo}`);
      if (Math.abs(esq - dir) > 1) problemas.push(`laterais ${esq}/${dir}`);
      if (cantos.some((a) => a !== 0)) problemas.push(`cantos ${cantos.join('/')}`);
      if (problemas.length) ruins.push(`${b.id}: ${problemas.join(', ')}`);
    }
    assert.deepEqual(ruins, []);
  });
});
