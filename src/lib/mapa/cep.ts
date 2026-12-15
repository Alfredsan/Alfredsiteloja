/* Consulta de CEP no cliente (Onda 2, referencia.html linhas 3934–4004).
   ViaCEP primeiro, BrasilAPI se o primeiro cair. Devolve NULL quando o CEP
   não existe e lança erro quando nenhuma fonte respondeu (sem rede, ou o
   navegador bloqueou a consulta): aí a interface volta para a lista manual.
   Chamadas JSON com prazo curto, deduplicação em voo e cache volátil, sem
   gravar localização em lugar nenhum (o cache mora só na memória da página).
   A nota de privacidade do rodapé explica essas consultas externas. */

export interface EnderecoDoCep { rua: string; bairro: string; cidade: string; uf: string }

export type RespostaJsonProvedor = { ok: boolean; status: number; json(): Promise<any> };
export type FetchProvedor = (url: string, init?: RequestInit) => Promise<RespostaJsonProvedor>;

const CACHE_PROVEDORES = new Map<string, { dados: unknown; status: number; expira: number }>();
const REQUISICOES_PROVEDORES = new Map<string, Promise<{ dados: unknown; status: number }>>();

function clonar(dados: unknown) {
  return dados == null ? dados : JSON.parse(JSON.stringify(dados));
}
function respostaApi(dados: unknown, status: number): RespostaJsonProvedor {
  return { ok: status >= 200 && status < 300, status, json: async () => clonar(dados) };
}
function ttlProvedor(url: string) {
  if (/viacep\.com\.br|brasilapi\.com\.br/.test(url)) return 24 * 60 * 60 * 1000;
  return 30 * 60 * 1000;
}

export async function fetchJsonProvedor(
  url: string, options: RequestInit = {}, fetchImpl: FetchProvedor = (u, i) => fetch(u, i),
  prazoMs = 8000,
): Promise<RespostaJsonProvedor> {
  const chave = `${options.method || 'GET'}:${url}`;
  const agora = Date.now();
  const salvo = CACHE_PROVEDORES.get(chave);
  if (salvo && salvo.expira > agora) return respostaApi(salvo.dados, salvo.status);
  if (salvo) CACHE_PROVEDORES.delete(chave);

  let pendente = REQUISICOES_PROVEDORES.get(chave);
  if (!pendente) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), prazoMs);
    pendente = (async () => {
      try {
        const response = await fetchImpl(url, { ...options, signal: controller.signal });
        const dados = await response.json().catch(() => null);
        const resultado = { dados, status: response.status };
        if (response.ok && dados != null) {
          if (CACHE_PROVEDORES.size >= 150) {
            const primeira = CACHE_PROVEDORES.keys().next().value;
            if (primeira) CACHE_PROVEDORES.delete(primeira);
          }
          CACHE_PROVEDORES.set(chave, { ...resultado, expira: Date.now() + ttlProvedor(url) });
        }
        return resultado;
      } finally {
        clearTimeout(timer);
        REQUISICOES_PROVEDORES.delete(chave);
      }
    })();
    REQUISICOES_PROVEDORES.set(chave, pendente);
  }
  const resultado = await pendente;
  return respostaApi(resultado.dados, resultado.status);
}

/** CEP em 8 dígitos, ou lança para o chamador tratar a entrada. */
async function consultarCepParaTeste(
  cep: string, fetchImpl: FetchProvedor = (u, i) => fetch(u, i), prazoMs = 8000,
): Promise<EnderecoDoCep | null> {
  const fontes: Array<() => Promise<EnderecoDoCep | null>> = [
    async () => {
      const r = await fetchJsonProvedor(`https://viacep.com.br/ws/${cep}/json/`, {}, fetchImpl, prazoMs);
      if (!r.ok) throw new Error('viacep');
      const d = await r.json();
      return d && d.erro ? null : { rua: d.logradouro, bairro: d.bairro, cidade: d.localidade, uf: d.uf };
    },
    async () => {
      const r = await fetchJsonProvedor(`https://brasilapi.com.br/api/cep/v1/${cep}`, {}, fetchImpl, prazoMs);
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('brasilapi');
      const d = await r.json();
      return { rua: d.street, bairro: d.neighborhood, cidade: d.city, uf: d.state };
    },
  ];
  for (const f of fontes) {
    try {
      return await f();
    } catch {
      /* tenta a próxima fonte */
    }
  }
  throw new Error('sem-rede');
}

export async function consultarCep(
  cep: string | null | undefined,
  opcoes: { fetchImpl?: FetchProvedor; prazoMs?: number } = {},
): Promise<EnderecoDoCep | null> {
  const digitos = String(cep || '').replace(/\D/g, '');
  if (digitos.length !== 8) throw new Error('cep-invalido');
  return consultarCepParaTeste(digitos, opcoes.fetchImpl || ((u, i) => fetch(u, i)), opcoes.prazoMs ?? 8000);
}
