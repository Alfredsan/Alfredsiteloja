/* URL e chave pública do Supabase, lidas do .env.local.
   Aceita o nome novo da chave (PUBLISHABLE_KEY, o da documentação atual) e o
   antigo (ANON_KEY, que está no .env.example). A chave secreta nunca entra aqui. */
export function supabaseEnv(): { url: string; chave: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && chave ? { url, chave } : null;
}
