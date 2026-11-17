/** SITE_ORIGEM: primeiro a variável de ambiente, depois o .env.local do app. Sem nenhuma, devolve null. */
export function lerSiteOrigem(appDir?: string): string | null;
