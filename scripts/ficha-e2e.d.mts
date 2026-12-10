/* Tipos do scripts/ficha-e2e.mjs (SEG-03, fatia 2), para os testes em TypeScript. */
export declare const VALIDADE_FICHA_MS: number;
export declare const REGISTRO_PADRAO: string;
export declare class RecusaFicha extends Error {}
export declare function caminhoRegistro(ambiente?: Record<string, string | undefined>): string;
export declare function estadoGit(raiz: string): { head: string; origemMain: string; limpo: boolean };
export declare function referenciaRegistrada(raiz: string): string;
export declare function exigirFicha(opcoes: {
  registro: string;
  raiz?: string;
  referenciaSha256?: string;
  git?: { head: string; origemMain: string; limpo: boolean };
  agora?: number;
}): { id: string };
