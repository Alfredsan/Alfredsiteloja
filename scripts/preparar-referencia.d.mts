// Tipos do gerador da referência local (o código fica em preparar-referencia.mjs).
export class FalhaPreparacao extends Error {}

export function lerSiteOrigemOuFalhar(appDir?: string): string;

export function gerarReferencia(opcoes?: {
  appDir?: string;
  siteOrigem?: string;
  cardapioPath?: string;
}): Promise<{ destino: string; sha256: string }>;
