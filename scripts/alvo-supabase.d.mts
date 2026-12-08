/* Tipos de scripts/alvo-supabase.mjs (TEST-6, #90). */
export const PROD_REF: string;
export const HOMOLOG_REF: string;
export type Alvo = 'producao' | 'homologacao' | 'outro' | 'sem_url';
export class RecusaAlvo extends Error {}
export function refDaUrl(url: unknown): string | null;
export function classificarAlvo(env: Record<string, string | undefined>): Alvo;
export function conferirAlvoDev(env: Record<string, string | undefined>): Alvo;
export function envSupabaseDe(raiz: string, ambiente: Record<string, string | undefined>, modo?: 'development' | 'production'): Record<string, string>;
export function envSupabaseDoDev(raiz: string, ambiente: Record<string, string | undefined>): Record<string, string>;
export function conferirAlvoStart(raiz: string, ambiente: Record<string, string | undefined>): Alvo;
export function conferirAlvoCI(raiz: string, ambiente: Record<string, string | undefined>): Alvo;
export function prepararAlvoE2E(raiz: string, ambiente: Record<string, string | undefined>): { alvo: Alvo };
