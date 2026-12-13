export const PREFIXOS_COMPLETOS: string[];
export interface Registro { status: string; caminhos: string[] }
export interface Decisao { caminho: 'leve' | 'completo'; motivo: string }
export function lerLista(texto: string): Set<string>;
export function lerNameStatusZ(saida: string): Registro[];
export function decidir(e: {
  evento?: string; shaEvento?: string; checkout?: string; baseEvento?: string; baseDiff?: string;
  registros?: Registro[]; lista: Set<string>; erro?: string;
}): Decisao;
export function principal(env?: Record<string, string | undefined>, raiz?: string): Decisao & { sha: string };
