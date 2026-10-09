/* Só roda no painel (/admin): o cardápio público não passa por aqui. */
import type { NextRequest } from 'next/server';
import { atualizarSessao } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return atualizarSessao(request);
}

export const config = {
  matcher: ['/admin', '/admin/:path*'],
};
