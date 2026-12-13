export const PASSOS_LEVE: string[];
export const PASSOS_COMPLETO: string[];
export function avaliar(e: {
  caminho?: string; shaDecidido?: string; shaFinal?: string;
  passos: Record<string, { outcome?: string; conclusion?: string }> | null;
}): { ok: boolean; erros: string[] };
