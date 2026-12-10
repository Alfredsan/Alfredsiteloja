/* Tipos do scripts/saida-servidor.mjs (TEST-12), para os testes em TypeScript. */
import type { Writable } from 'node:stream';

export declare const LINHA_FALLBACK: string;
export declare const ARQUIVO_RODADA: string;
export declare function criarFiltro(segredos?: string[]): (texto: string) => string;
export declare function linhasComFallback(texto: string): number[];
export declare function criarJuntadorDeLinhas(filtrar: (texto: string) => string): {
  empurrar(buf: Buffer | string): string;
  terminar(): string;
};
export declare function vigiarProcesso(
  comando: string,
  args: string[],
  opcoes?: {
    env?: NodeJS.ProcessEnv;
    cwd?: string;
    segredos?: string[];
    arquivoLog?: string;
    saida?: Writable;
    erro?: Writable;
  },
): Promise<{ codigo: number; fallback: boolean; linhas: number[] }>;
