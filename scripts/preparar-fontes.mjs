// Gera as fontes locais da comparação: os MESMOS arquivos que o site serve (next/font/google, no build).
// Lê o CSS de @font-face do build (.next/static/css), copia os .woff2 para SITE_ORIGEM\referencia\fontes\
// e grava fontes.css com caminhos relativos. A referência local e a página /novo/ das ferramentas usam esse CSS,
// assim os dois lados carregam Anton, Barlow e Barlow Condensed sem Google Fonts.
// Uso: chamado por `npm run referencia` (dentro do app). Exige o build: rode `npm run build` antes.
import fs from 'node:fs';
import path from 'node:path';

/** Famílias que o site usa (src/app/layout.tsx). Os "Fallback" (src: local) não entram. */
export const FAMILIAS_DO_SITE = ['Anton', 'Barlow', 'Barlow Condensed'];

export class FalhaFontes extends Error {}

/**
 * @param {object} opts
 * @param {string} opts.appDir     pasta do app (onde fica .next)
 * @param {string} opts.destino    pasta de saída (ex.: SITE_ORIGEM\referencia\fontes)
 * @returns {{ css: string, arquivos: string[] }}
 */
export function gerarFontesLocais({ appDir, destino }) {
  const pastaCss = path.join(appDir, '.next', 'static', 'css');
  const pastaMidia = path.join(appDir, '.next', 'static', 'media');
  if (!fs.existsSync(pastaCss)) throw new FalhaFontes('Não há build do app (.next). Rode npm run build antes de gerar as fontes.');

  // Todos os blocos @font-face dos CSS do build (cada bloco não tem chaves dentro).
  const blocos = fs.readdirSync(pastaCss).filter((f) => f.endsWith('.css'))
    .flatMap((f) => fs.readFileSync(path.join(pastaCss, f), 'utf8').match(/@font-face\{[^}]*\}/g) ?? []);

  const doSite = blocos.filter((b) => {
    const familia = b.match(/font-family:([^;]+);/)?.[1].replace(/["']/g, '');
    return FAMILIAS_DO_SITE.includes(familia) && /src:url\(/.test(b);
  });

  const faltam = FAMILIAS_DO_SITE.filter((f) => !doSite.some((b) => b.includes(`font-family:${f};`)));
  if (faltam.length) throw new FalhaFontes(`O build não tem @font-face de: ${faltam.join(', ')}.`);

  fs.mkdirSync(destino, { recursive: true });
  // Pasta só para o que este gerador produz: remove .woff2 antigos (um build novo pode mudar os hashes).
  for (const antigo of fs.readdirSync(destino).filter((f) => f.endsWith('.woff2'))) fs.rmSync(path.join(destino, antigo));
  const arquivos = [];
  const regras = doSite.map((b) => {
    const url = b.match(/src:url\(([^)]+)\)/)[1];
    const nome = path.basename(url);
    const origem = path.join(pastaMidia, nome);
    if (!fs.existsSync(origem)) throw new FalhaFontes(`Arquivo de fonte do build não encontrado: ${origem}.`);
    fs.copyFileSync(origem, path.join(destino, nome));
    arquivos.push(nome);
    return b.replace(/src:url\([^)]+\)/, `src:url(./${nome})`);
  });

  const css = `/* Gerado por scripts/preparar-fontes.mjs a partir do build do Next (mesmos arquivos do site). Não edite à mão. */\n${regras.join('\n')}\n`;
  fs.writeFileSync(path.join(destino, 'fontes.css'), css, 'utf8');
  return { css, arquivos };
}
