'use client';

/* Favoritos por dispositivo (Onda 1, D2): mesma chave que o card e o modal
   usam (produto ou produto:sabor) guardada em localStorage. A loja externa
   sincroniza cards, painel e aba com `useSyncExternalStore`. Sem login. */
import { useSyncExternalStore } from 'react';
import type { Product, Selecao } from '@/types/cardapio';
import { gravarJson, lerJson } from './armazenamento';

export const CHAVE_FAVORITOS = 'chefepaulista/favoritos/v1';

export type ItensFavoritos = Record<string, number>;

export interface EstadoFavoritos {
  itens: ItensFavoritos;
  /** `true` depois de ler o storage; antes disso a UI mostra o estado neutro. */
  pronto: boolean;
}

const VAZIO: EstadoFavoritos = { itens: {}, pronto: false };

let estado: EstadoFavoritos = VAZIO;
let iniciado = false;
const ouvintes = new Set<() => void>();

function emitir(): void {
  ouvintes.forEach((f) => f());
}

/* Só aceita o formato esperado: objeto simples de chave → carimbo de tempo.
   Qualquer lixo no storage vira lista vazia. */
function normalizar(valor: unknown): ItensFavoritos {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return {};
  const itens: ItensFavoritos = {};
  Object.entries(valor as Record<string, unknown>).forEach(([chave, quando]) => {
    if (chave && typeof quando === 'number' && Number.isFinite(quando)) itens[chave] = quando;
  });
  return itens;
}

function iniciar(): void {
  if (iniciado) return;
  iniciado = true;
  estado = { itens: normalizar(lerJson(CHAVE_FAVORITOS, {})), pronto: true };
  emitir();
}

export function assinarFavoritos(f: () => void): () => void {
  iniciar();
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
}

export function instantaneoFavoritos(): EstadoFavoritos {
  return estado;
}

export function instantaneoFavoritosServidor(): EstadoFavoritos {
  return VAZIO;
}

/** Estado reativo dos favoritos. No servidor e no primeiro render do cliente
 *  devolve o mesmo objeto vazio (sem divergência de hidratação). */
export function useFavoritos(): EstadoFavoritos {
  return useSyncExternalStore(assinarFavoritos, instantaneoFavoritos, instantaneoFavoritosServidor);
}

/** Fonte de verdade: o storage (não o estado em memória). */
export function lerFavoritos(): ItensFavoritos {
  return normalizar(lerJson(CHAVE_FAVORITOS, {}));
}

export function estaFavorito(chave: string): boolean {
  return Boolean(lerFavoritos()[chave]);
}

/** Liga/desliga o favorito e devolve o resultado. Se o storage recusar a
 *  gravação, o estado anterior é preservado. */
export function alternarFavorito(chave: string, agora = Date.now()): { itens: ItensFavoritos; favorito: boolean; gravou: boolean } {
  const anteriores = lerFavoritos();
  const itens = { ...anteriores };
  let favorito: boolean;
  if (itens[chave]) {
    delete itens[chave];
    favorito = false;
  } else {
    itens[chave] = agora;
    favorito = true;
  }
  if (!gravarJson(CHAVE_FAVORITOS, itens)) {
    return { itens: anteriores, favorito: !favorito, gravou: false };
  }
  estado = { itens, pronto: true };
  iniciado = true;
  emitir();
  return { itens, favorito, gravou: true };
}

/** Chave do favorito, igual à do card: produto ou produto:sabor (primeiro
 *  sabor do grupo fracionado da seleção inicial). */
export function chaveFavorito(product: Pick<Product, 'id' | 'groups'>, inicial?: Selecao | null): string {
  const grupo = (product.groups || []).find((g) => g.fractional);
  const opcao = grupo && inicial && inicial[grupo.id] && inicial[grupo.id][0];
  return opcao ? `${product.id}:${opcao}` : product.id;
}

/** Só para testes: devolve a loja ao estado inicial. */
export function reiniciarFavoritos(): void {
  estado = VAZIO;
  iniciado = false;
  ouvintes.clear();
}
