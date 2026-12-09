/* Tipos de next.config.mjs, para os testes (tests/alvo-supabase.test.ts). */
import type { NextConfig } from 'next';
export function montarConfig(phase: string, env?: Record<string, string | undefined>): NextConfig;
export default function config(phase: string): NextConfig;
