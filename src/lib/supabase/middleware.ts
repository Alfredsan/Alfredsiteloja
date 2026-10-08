/* Renova a sessão do painel a cada acesso ao /admin (modelo da documentação do Supabase).
   Não redireciona ninguém: quem decide se a pessoa pode ver o painel é a própria página. */
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { supabaseEnv } from './env';

export async function atualizarSessao(request: NextRequest) {
  let resposta = NextResponse.next({ request });
  const env = supabaseEnv();
  if (!env) return resposta;

  const supabase = createServerClient(env.url, env.chave, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers?: Record<string, string>) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        resposta = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
        /* Cabeçalhos anti-cache: impedem que a página com sessão fique guardada em CDN. */
        Object.entries(headers || {}).forEach(([k, v]) => resposta.headers.set(k, v));
      },
    },
  });

  // Não colocar nada entre createServerClient e getClaims() (orientação do Supabase).
  await supabase.auth.getClaims();
  return resposta;
}
