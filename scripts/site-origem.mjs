// Pasta SITE_ORIGEM (SITE (2) INOVAÇÃO, com referencia/, assets/ e tools/).
// O Next carrega .env.local só para o app; os scripts node lêem a variável daqui.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** SITE_ORIGEM: primeiro a variável de ambiente, depois o .env.local do app. Sem nenhuma, devolve null. */
export function lerSiteOrigem(appDir = APP) {
  if (process.env.SITE_ORIGEM) return process.env.SITE_ORIGEM;
  const arq = path.join(appDir, '.env.local');
  if (!fs.existsSync(arq)) return null;
  for (const linha of fs.readFileSync(arq, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*SITE_ORIGEM\s*=\s*(.*?)\s*$/);
    if (m) return m[1].replace(/^["']|["']$/g, '') || null;
  }
  return null;
}
