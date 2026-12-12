export function listarPermitidos(raiz: string): string[];
export function detectores(o?: { cupons?: string[]; hostSupabase?: string; canarios?: string[] }): [string, RegExp][];
export function sanitizarTexto(texto: string, dets: [string, RegExp][]): string;
export function achados(texto: string, dets: [string, RegExp][]): string[];
export function sanitizar(o: {
  raiz: string; saida: string; cupons: string[]; hostSupabase: string; canarios: string[]; desligar?: boolean;
}): { ok: boolean; arquivos: string[]; problemas: string[]; removidosGit: string[] };
export function cuponsDoCardapio(raiz: string): string[];
export function tirarGit(rel: string, bruto: string): { texto: string; removidos: string[]; erro?: undefined } | { erro: string; texto?: undefined; removidos?: undefined };
export function restosDeGit(rel: string, texto: string): string[];
