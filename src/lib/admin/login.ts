/* TEST-7 (#90): login do painel com o motivo do erro SÓ no log do servidor. A tela não muda: "E-mail ou senha
   incorretos." para qualquer erro, salvo o limite (429), como antes. A linha de log tem só evento, motivo, status, code
   e o ref público do projeto; nunca e-mail, senha, chave, cookie, IP, a mensagem crua do erro ou a pilha.
   O ref mostra para qual projeto o servidor mandou o login (D5: responde pelos logs da própria hospedagem). */
import { isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';

export type MotivoLogin = 'credencial' | 'limite' | 'chave' | 'rede' | 'servidor' | 'configuracao' | 'desconhecido';

export function motivoLogin(erro: unknown): MotivoLogin {
  if (isAuthRetryableFetchError(erro)) return 'rede';              // fetch falhou, DNS, tempo esgotado, 502/503/504
  if (isAuthApiError(erro)) {
    if (erro.status === 429) return 'limite';
    if (erro.code === 'invalid_credentials') return 'credencial';   // 400 do próprio Auth
    if (erro.status === 401 || erro.status === 403) return 'chave';  // gateway: chave inválida ou de outro projeto
    if (erro.status >= 500) return 'servidor';
  }
  return 'desconhecido';
}

/** Só o subdomínio de https://<ref>.supabase.co (público). */
export function refDoProjeto(url: string | undefined): string {
  if (!url) return 'sem_url';
  try {
    return new URL(url).hostname.match(/^([a-z0-9]+)\.supabase\.co$/)?.[1] ?? 'outro_host';
  } catch {
    return 'outro_host';
  }
}

interface ClienteLogin {
  auth: { signInWithPassword(c: { email: string; password: string }): Promise<{ error: unknown }> };
}

const MSG_LIMITE = 'Muitas tentativas. Espere um minuto e tente de novo.';
const MSG_PADRAO = 'E-mail ou senha incorretos.';   // mensagem única: não revela qual dos dois está certo

export async function tentarLogin(
  email: string, senha: string, criarCliente: () => Promise<ClienteLogin>,
  url: string | undefined = process.env.NEXT_PUBLIC_SUPABASE_URL,
  log: (linha: string) => void = (l) => console.warn(l),
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const registrar = (motivo: MotivoLogin, erro: unknown) => {
    const e = (erro ?? {}) as { status?: unknown; code?: unknown };
    log(JSON.stringify({
      evento: 'admin_login_falhou', motivo,
      status: typeof e.status === 'number' ? e.status : null,
      code: typeof e.code === 'string' ? e.code : null,
      projeto: refDoProjeto(url),
    }));
  };
  let cliente: ClienteLogin;
  try {
    cliente = await criarCliente();
  } catch {
    registrar('configuracao', null);
    return { ok: false, erro: MSG_PADRAO };
  }
  const { error } = await cliente.auth.signInWithPassword({ email, password: senha });
  if (!error) return { ok: true };
  const motivo = motivoLogin(error);
  registrar(motivo, error);
  return { ok: false, erro: motivo === 'limite' ? MSG_LIMITE : MSG_PADRAO };
}
