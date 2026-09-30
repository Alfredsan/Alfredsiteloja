import type { LinhaCarrinho } from '../types/cardapio';

const STORAGE_KEY = 'chefepaulista/cart/v1';

export function gerarUid(): string {
  return Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
}

export function adicionar(carrinho: LinhaCarrinho[], linha: LinhaCarrinho): LinhaCarrinho[] {
  const novaLinha = {
    ...linha,
    uid: gerarUid(),
  };
  return [...carrinho, novaLinha];
}

export function alterarQuantidade(carrinho: LinhaCarrinho[], uid: string, qtd: number): LinhaCarrinho[] {
  if (qtd < 1) qtd = 1;
  return carrinho.map((linha) => (linha.uid === uid ? { ...linha, qty: qtd } : linha));
}

export function remover(carrinho: LinhaCarrinho[], uid: string): LinhaCarrinho[] {
  return carrinho.filter((linha) => linha.uid !== uid);
}

export function carregarDoStorage(): LinhaCarrinho[] {
  if (typeof window === 'undefined') return [];
  try {
    const json = localStorage.getItem(STORAGE_KEY);
    if (!json) return [];
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((linha) => linha && typeof linha.uid === 'string' && typeof linha.qty === 'number' && linha.qty >= 1);
  } catch {
    return [];
  }
}

export function salvarNoStorage(carrinho: LinhaCarrinho[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (carrinho.length === 0) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(carrinho));
    }
  } catch {
    // localStorage indisponível (aba anônima, etc.) — não quebra
  }
}
