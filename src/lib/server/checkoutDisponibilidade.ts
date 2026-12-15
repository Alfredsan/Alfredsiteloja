// GET /api/checkout/disponibilidade (Etapa B) — canal fino que o front já lê:
// devolve { habilitado } a partir da flag somente no servidor. Só o valor
// literal 'true' liga; qualquer outro caso (ausente, '1', 'TRUE') desliga.
import { erroApi, type EnvelopeErro } from '@/lib/server/http';

export type SaidaDisponibilidade =
  | { status: 200; json: { ok: true; habilitado: boolean } }
  | { status: number; json: EnvelopeErro };

export function processarDisponibilidade(
  method: string,
  env: Record<string, string | undefined>,
): SaidaDisponibilidade {
  if (method !== 'GET') {
    return {
      status: 405,
      json: erroApi('METODO_NAO_PERMITIDO', 'Método não permitido. Use GET.'),
    };
  }
  return {
    status: 200,
    json: { ok: true, habilitado: env.PAGAMENTO_ONLINE_HABILITADO === 'true' },
  };
}
