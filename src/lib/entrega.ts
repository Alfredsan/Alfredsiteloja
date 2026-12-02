export interface ResultadoCep {
  cep: string;
  logradouro: string;
  bairro: string;
  localidade: string;
  uf: string;
}

export function normalizarTextoEndereco(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR');
}

export async function consultarCep(cep: string, signal?: AbortSignal): Promise<ResultadoCep | null> {
  const digits = cep.replace(/\D/g, '');
  if (digits.length !== 8) return null;
  const viaCep = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal }).then((r) => r.ok ? r.json() : null).catch(() => null);
  if (viaCep && !viaCep.erro) return {
    cep: viaCep.cep || digits, logradouro: viaCep.logradouro || '', bairro: viaCep.bairro || '',
    localidade: viaCep.localidade || '', uf: viaCep.uf || '',
  };
  const brasilApi = await fetch(`https://brasilapi.com.br/api/cep/v1/${digits}`, { signal }).then((r) => r.ok ? r.json() : null).catch(() => null);
  if (!brasilApi) return null;
  return { cep: brasilApi.cep || digits, logradouro: brasilApi.street || '', bairro: brasilApi.neighborhood || '',
    localidade: brasilApi.city || '', uf: brasilApi.state || '' };
}

const POLOS = [
  { cidade: 'Cariacica', polo: 'Bela Aurora', taxa: 3, vizinhos: ['Boa Sorte', 'Sotelândia', 'Vale Esperança'] },
  { cidade: 'Cariacica', polo: 'Campo Grande', taxa: 8, vizinhos: ['Vera Cruz', 'Cruzeiro do Sul', 'Dom Bosco', 'Morada de Santa Fé', 'Santa Fé', 'São Conrado', 'São Francisco', 'São Geraldo', 'Vila Capixaba', 'Vila Palestina'] },
  { cidade: 'Cariacica', polo: 'Alto Boa Vista', taxa: 8, vizinhos: [] },
  { cidade: 'Cariacica', polo: 'Itacibá', taxa: 9, vizinhos: ['Jardim América', 'Porto Novo', 'Presidente Médici', 'Alto Lage', 'Santana'] },
  { cidade: 'Vila Velha', polo: 'Glória', taxa: 12, vizinhos: ['Jaburuna', 'Olaria', 'Ilha dos Ayres'] },
  { cidade: 'Vila Velha', polo: 'Praia da Costa', taxa: 15, vizinhos: ['Centro', 'Prainha', 'Morro do Moreno', 'Praia de Itaparica'] },
  { cidade: 'Vila Velha', polo: 'Itapuã', taxa: 15, vizinhos: [] },
  { cidade: 'Vitória', polo: 'Jardim da Penha', taxa: 18, vizinhos: ['Mata da Praia', 'Morada de Camburi', 'Pontal de Camburi', 'República', 'Boa Vista'] },
  { cidade: 'Vitória', polo: 'Praia do Canto', taxa: 18, vizinhos: ['Barro Vermelho', 'Santa Lúcia', 'Santa Helena', 'Santa Luíza', 'Enseada do Suá', 'Praia do Suá'] },
];

export function bairrosComTaxasDosPolos<T extends { id: string; cidade?: string; nome: string; taxa: number; ativo?: boolean }>(bairros: T[]): T[] {
  const resultado = [...bairros];
  const chaves = new Set(bairros.map((b) => `${normalizarTextoEndereco(b.cidade || '')}|${normalizarTextoEndereco(b.nome)}`));
  for (const grupo of POLOS) for (const nome of grupo.vizinhos) {
    const chave = `${normalizarTextoEndereco(grupo.cidade)}|${normalizarTextoEndereco(nome)}`;
    if (chaves.has(chave)) continue;
    resultado.push({ id: `polo-${normalizarTextoEndereco(grupo.cidade + '-' + nome).replace(/\s/g, '-')}`, cidade: grupo.cidade, nome, taxa: grupo.taxa, ativo: true } as T);
    chaves.add(chave);
  }
  return resultado;
}
