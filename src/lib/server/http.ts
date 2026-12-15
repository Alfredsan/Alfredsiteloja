// Helpers de servidor (somente rotas e módulos de servidor).
// Nunca importar a partir de componente cliente: aqui podem existir
// leituras de ambiente sensível nas camadas acima.

export interface EnvelopeErro {
  ok: false;
  codigo: string;
  mensagem: string;
  erro: string;
}

export function erroApi(codigo: string, mensagem: string): EnvelopeErro {
  return { ok: false, codigo, mensagem, erro: mensagem };
}

export function ipDoPedido(headers: Headers | Record<string, string | string[] | undefined>): string {
  const obter = (nome: string): string => {
    if (typeof (headers as Headers).get === 'function') {
      return (headers as Headers).get(nome) || '';
    }
    const registro = headers as Record<string, string | string[] | undefined>;
    const bruto = registro[nome] ?? registro[nome.toLowerCase()];
    return Array.isArray(bruto) ? bruto.join(',') : bruto || '';
  };
  const encaminhado = obter('x-forwarded-for');
  if (encaminhado.trim()) return encaminhado.split(',')[0].trim();
  const real = obter('x-real-ip');
  if (real.trim()) return real.trim();
  return 'desconhecido';
}

export function tamanhoBytes(texto: string): number {
  return new TextEncoder().encode(texto).length;
}
