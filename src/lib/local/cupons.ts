'use client';

/* Cupons de uso único por dispositivo (Onda 1). A referência lembra o código
   usado no localStorage para quem não tem conta; aqui a lista tem limite de 50
   e é lida pela gaveta (validação) e pelo perfil (lista). O tipo é local porque
   `src/types/cardapio.ts` pertence à frente de Dados. */
import { useSyncExternalStore } from 'react';
import type { Cupom } from '@/types/cardapio';
import { gravarJson, lerJson } from './armazenamento';

export const CHAVE_CUPONS_USADOS = 'chefepaulista/cupons-usados/v1';
export const LIMITE_CUPONS_USADOS = 50;

/** `usoUnico` é opcional no contrato: ausente vale como uso único. */
export type CupomLocal = Cupom & { usoUnico?: boolean };

const VAZIO: string[] = [];

let estado: string[] = VAZIO;
let iniciado = false;
const ouvintes = new Set<() => void>();

function emitir(): void {
  ouvintes.forEach((f) => f());
}

export function normalizarCodigo(codigo: unknown): string {
  return String(codigo ?? '').trim().toUpperCase();
}

function normalizar(valor: unknown, limite = LIMITE_CUPONS_USADOS): string[] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  const lista: string[] = [];
  valor.forEach((item) => {
    const codigo = normalizarCodigo(item);
    if (!codigo || vistos.has(codigo)) return;
    vistos.add(codigo);
    lista.push(codigo);
  });
  return lista.slice(0, limite);
}

function iniciar(): void {
  if (iniciado) return;
  iniciado = true;
  estado = normalizar(lerJson(CHAVE_CUPONS_USADOS, []));
  emitir();
}

export function assinarCuponsUsados(f: () => void): () => void {
  iniciar();
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
}

export function instantaneoCuponsUsados(): string[] {
  return estado;
}

export function instantaneoCuponsUsadosServidor(): string[] {
  return VAZIO;
}

export function useCuponsUsados(): string[] {
  return useSyncExternalStore(assinarCuponsUsados, instantaneoCuponsUsados, instantaneoCuponsUsadosServidor);
}

export function lerCuponsUsados(): string[] {
  return normalizar(lerJson(CHAVE_CUPONS_USADOS, []));
}

export function cupomJaUsado(codigo: string, usados?: Iterable<string> | null): boolean {
  const alvo = normalizarCodigo(codigo);
  if (!alvo) return false;
  const lista = usados ? Array.from(usados).map(normalizarCodigo) : lerCuponsUsados();
  return lista.includes(alvo);
}

/** Marca o cupom como usado, do mais recente para o mais antigo, mantendo no
 *  máximo 50 códigos. Devolve a lista resultante. */
export function marcarCupomUsado(codigo: string): string[] {
  const alvo = normalizarCodigo(codigo);
  const atuais = lerCuponsUsados();
  if (!alvo) return atuais;
  const lista = [alvo, ...atuais.filter((c) => c !== alvo)].slice(0, LIMITE_CUPONS_USADOS);
  gravarJson(CHAVE_CUPONS_USADOS, lista);
  estado = lista;
  iniciado = true;
  emitir();
  return lista;
}

export function limparCuponsUsados(): void {
  gravarJson(CHAVE_CUPONS_USADOS, []);
  estado = VAZIO;
  iniciado = true;
  emitir();
}

/** Só para testes: devolve a loja ao estado inicial. */
export function reiniciarCuponsUsados(): void {
  estado = VAZIO;
  iniciado = false;
  ouvintes.clear();
}
