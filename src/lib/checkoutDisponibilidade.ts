/* Disponibilidade do pagamento online no cliente (Onda 2).
   O servidor decide: o front nunca adivinha estado de flag. Aqui só existe a
   leitura de GET /api/checkout/disponibilidade (rota de propriedade do Preview):
   unicamente o booleano literal `true` liga o bloco do Mercado Pago. Qualquer
   outra resposta (404, falha de rede, JSON inválido, { habilitado: false })
   mantém o bloco escondido — o padrão seguro com a flag desligada na Onda 1. */

export interface RespostaDisponibilidade { habilitado: boolean }

export type FetchDisponibilidade = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export async function consultarDisponibilidade(
  fetchImpl: FetchDisponibilidade = (url) => fetch(url),
): Promise<boolean> {
  try {
    const r = await fetchImpl('/api/checkout/disponibilidade');
    if (!r.ok) return false;
    const corpo = (await r.json()) as unknown;
    return Boolean(corpo && typeof corpo === 'object' && !Array.isArray(corpo) &&
      (corpo as Record<string, unknown>).habilitado === true);
  } catch {
    return false;
  }
}
