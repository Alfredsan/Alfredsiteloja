'use client';

/* Perfil local por dispositivo (Onda 1, D2). Guarda nome, endereços, histórico
   de pedidos, pagamento preferido e os carimbos do cartão fidelidade apenas no
   localStorage. Nada sai do aparelho; a fidelidade oficial fica para uma fase
   futura. Quem lê e escreve são os componentes do perfil e a gaveta. */
import { useSyncExternalStore } from 'react';
import type { Escolha, LinhaCarrinho, Modo } from '@/types/cardapio';
import { gravarJson, lerJson } from './armazenamento';

export const CHAVE_PERFIL = 'chefepaulista/perfil/v1';
export const LIMITE_PEDIDOS = 20;
export const LIMITE_ENDERECOS = 10;

export interface EnderecoLocal {
  id: string;
  apelido: string;
  texto: string;
}

export interface ItemPedidoLocal {
  productId: string;
  title: string;
  art?: string;
  imageId: string;
  qty: number;
  unitPrice: number;
  note: string;
  choices: Escolha[];
}

export interface PedidoLocal {
  id: string;
  quando: number;
  total: number;
  modo: Modo;
  pizzas: number;
  itens: ItemPedidoLocal[];
  cupom?: string | null;
  pagamento?: string | null;
}

export interface PerfilLocal {
  nome: string;
  enderecos: EnderecoLocal[];
  pedidos: PedidoLocal[];
  pagamento: string | null;
  pizzas: number;
  gasto: number;
}

export const PERFIL_VAZIO: PerfilLocal = {
  nome: '',
  enderecos: [],
  pedidos: [],
  pagamento: null,
  pizzas: 0,
  gasto: 0,
};

export interface EstadoPerfil {
  perfil: PerfilLocal;
  pronto: boolean;
}

const ESTADO_INICIAL: EstadoPerfil = { perfil: PERFIL_VAZIO, pronto: false };

let estado: EstadoPerfil = ESTADO_INICIAL;
let iniciado = false;
const ouvintes = new Set<() => void>();

function emitir(): void {
  ouvintes.forEach((f) => f());
}

function texto(valor: unknown, limite: number): string {
  return typeof valor === 'string' ? valor.trim().slice(0, limite) : '';
}

function numero(valor: unknown): number {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? valor : 0;
}

function normalizarEnderecos(valor: unknown): EnderecoLocal[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === 'object')
    .map((e) => ({
      id: texto(e.id, 60),
      apelido: texto(e.apelido, 30) || 'Endereço',
      texto: texto(e.texto, 160),
    }))
    .filter((e) => e.id && e.texto)
    .slice(0, LIMITE_ENDERECOS);
}

function normalizarEscolhas(valor: unknown): Escolha[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
    .map((c) => ({
      groupId: texto(c.groupId, 80),
      groupTitle: texto(c.groupTitle, 80),
      optionId: texto(c.optionId, 80),
      title: texto(c.title, 120),
      price: numero(c.price),
      fraction: typeof c.fraction === 'string' ? c.fraction.slice(0, 120) : null,
    }))
    .filter((c) => c.groupId && c.optionId);
}

function normalizarItens(valor: unknown): ItemPedidoLocal[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === 'object')
    .map((i) => ({
      productId: texto(i.productId, 80),
      title: texto(i.title, 140),
      art: typeof i.art === 'string' ? i.art.slice(0, 40) : undefined,
      imageId: texto(i.imageId, 120),
      qty: Math.max(1, Math.floor(numero(i.qty)) || 1),
      unitPrice: numero(i.unitPrice),
      note: texto(i.note, 280),
      choices: normalizarEscolhas(i.choices),
    }))
    .filter((i) => i.productId && i.title);
}

function normalizarPedidos(valor: unknown): PedidoLocal[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
    .map((p) => ({
      id: texto(p.id, 80),
      quando: numero(p.quando),
      total: numero(p.total),
      modo: p.modo === 'delivery' ? 'delivery' : 'retirada',
      pizzas: Math.floor(numero(p.pizzas)),
      itens: normalizarItens(p.itens),
      cupom: typeof p.cupom === 'string' ? texto(p.cupom, 40) : null,
      pagamento: typeof p.pagamento === 'string' ? texto(p.pagamento, 40) : null,
    }))
    .filter((p) => p.id && p.quando > 0 && p.itens.length > 0)
    .sort((a, b) => b.quando - a.quando)
    .slice(0, LIMITE_PEDIDOS) as PedidoLocal[];
}

function normalizarPerfil(valor: unknown): PerfilLocal {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return { ...PERFIL_VAZIO };
  const bruto = valor as Record<string, unknown>;
  return {
    nome: texto(bruto.nome, 80),
    enderecos: normalizarEnderecos(bruto.enderecos),
    pedidos: normalizarPedidos(bruto.pedidos),
    pagamento: typeof bruto.pagamento === 'string' && bruto.pagamento ? texto(bruto.pagamento, 40) : null,
    pizzas: Math.floor(numero(bruto.pizzas)),
    gasto: numero(bruto.gasto),
  };
}

function iniciar(): void {
  if (iniciado) return;
  iniciado = true;
  estado = { perfil: normalizarPerfil(lerJson(CHAVE_PERFIL, null)), pronto: true };
  emitir();
}

export function assinarPerfil(f: () => void): () => void {
  iniciar();
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
}

export function instantaneoPerfil(): EstadoPerfil {
  return estado;
}

export function instantaneoPerfilServidor(): EstadoPerfil {
  return ESTADO_INICIAL;
}

export function usePerfil(): EstadoPerfil {
  return useSyncExternalStore(assinarPerfil, instantaneoPerfil, instantaneoPerfilServidor);
}

export function lerPerfil(): PerfilLocal {
  return normalizarPerfil(lerJson(CHAVE_PERFIL, null));
}

/** Grava um pedaço do perfil preservando o resto. Devolve o perfil resultante
 *  (mesmo quando o storage recusa, para a UI não quebrar). */
export function salvarPerfil(parcial: Partial<PerfilLocal>): PerfilLocal {
  const atual = lerPerfil();
  const proximo = normalizarPerfil({ ...atual, ...parcial });
  gravarJson(CHAVE_PERFIL, proximo);
  estado = { perfil: proximo, pronto: true };
  iniciado = true;
  emitir();
  return proximo;
}

export function definirNome(nome: string): PerfilLocal {
  return salvarPerfil({ nome });
}

export function adicionarEndereco(apelido: string, endereco: string): PerfilLocal {
  const atual = lerPerfil();
  const textoLimpo = endereco.trim().slice(0, 160);
  if (!textoLimpo) return atual;
  const novo: EnderecoLocal = {
    id: `end-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    apelido: apelido.trim().slice(0, 30) || 'Endereço',
    texto: textoLimpo,
  };
  return salvarPerfil({ enderecos: [...atual.enderecos, novo].slice(-LIMITE_ENDERECOS) });
}

export function removerEndereco(id: string): PerfilLocal {
  const atual = lerPerfil();
  return salvarPerfil({ enderecos: atual.enderecos.filter((e) => e.id !== id) });
}

export function definirPagamentoPreferido(pagamento: string): PerfilLocal {
  return salvarPerfil({ pagamento });
}

function ehPizza(linha: Pick<LinhaCarrinho, 'art' | 'title'>): boolean {
  return /^pizza/.test(String(linha.art || '')) || /pizza/i.test(String(linha.title || ''));
}

export interface NovoPedidoLocal {
  linhas: LinhaCarrinho[];
  total: number;
  modo: Modo;
  cupom?: string | null;
  pagamento?: string | null;
  /** Assinatura do pedido (a mensagem do WhatsApp): o mesmo pedido não entra
   *  duas vezes quando o botão é tocado de novo. */
  chave?: string | null;
}

let ultimoRegistro: { chave: string; quando: number } | null = null;

/** Registra o pedido no histórico local, incrementa carimbos e gasto. */
export function registrarPedidoLocal(pedido: NovoPedidoLocal): PedidoLocal | null {
  const chave = pedido.chave ? String(pedido.chave) : '';
  const agora = Date.now();
  if (chave && ultimoRegistro && ultimoRegistro.chave === chave && agora - ultimoRegistro.quando < 120000) return null;
  if (chave) ultimoRegistro = { chave, quando: agora };

  const itens: ItemPedidoLocal[] = pedido.linhas.map((l) => ({
    productId: l.productId,
    title: l.title,
    art: l.art,
    imageId: l.imageId || '',
    qty: l.qty,
    unitPrice: l.unitPrice,
    note: l.note || '',
    choices: l.choices || [],
  }));
  const pizzas = pedido.linhas.reduce((s, l) => s + (ehPizza(l) ? l.qty : 0), 0);
  const novo: PedidoLocal = {
    id: `ped-${agora.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    quando: agora,
    total: Number(pedido.total) || 0,
    modo: pedido.modo,
    pizzas,
    itens,
    cupom: pedido.cupom ? String(pedido.cupom).toUpperCase() : null,
    pagamento: pedido.pagamento || null,
  };

  const atual = lerPerfil();
  salvarPerfil({
    pedidos: [novo, ...atual.pedidos].slice(0, LIMITE_PEDIDOS),
    pizzas: atual.pizzas + pizzas,
    gasto: atual.gasto + novo.total,
  });
  return novo;
}

/** Só para testes: devolve a loja ao estado inicial. */
export function reiniciarPerfil(): void {
  estado = ESTADO_INICIAL;
  iniciado = false;
  ouvintes.clear();
  ultimoRegistro = null;
}
