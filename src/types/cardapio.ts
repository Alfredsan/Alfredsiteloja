/* Tipos do cardápio — a mesma forma de dados do HTML original (window.__DADOS__). */

export type PriceModel = 'sum' | 'max' | 'avg';

export interface Option {
  id: string;
  title: string;
  description?: string;
  price: number;
  soldOut?: boolean;
  imageId?: string;
  /** Foto com fundo transparente (v5 nova): aparece inteira, sem corte. */
  semFundo?: boolean;
}

export interface OptionGroup {
  id: string;
  title: string;
  min: number;
  max: number;
  priceModel: PriceModel;
  fractional: boolean;
  options: Option[];
}

export type Art = 'pizza-classic' | 'pizza-supreme' | 'pizza-premium' | 'combo' | 'bottle' | 'can' | 'extra';

export interface Product {
  id: string;
  title: string;
  description?: string;
  basePrice: number;
  fromPrice: number;
  art?: Art | string;
  imageId?: string;
  semFundo?: boolean;
  soldOut?: boolean;
  tag?: string;
  groups?: OptionGroup[];
}

export interface Category {
  id: string;
  order: number;
  title: string;
  blurb?: string;
  products: Product[];
}

/** Faixas de horário por dia da semana (0 = domingo), ex.: [['18:00', '23:30']] */
export type Semana = Record<string | number, [string, string][]>;

export interface Loja {
  nome: string;
  tagline?: string;
  endereco?: string;
  telefone?: string;
  whatsapp?: string;
  instagram?: string;
  logoId?: string;
  atendeSalao?: boolean;
  atendeRetirada?: boolean;
  atendeDelivery?: boolean;
  cidades?: string;
  pedidoMinimo: number;
  taxaServico: number;
  entregaMin?: number;
  entregaMax?: number;
  retiradaMin?: number;
  retiradaMax?: number;
  fuso?: string;
  semana: Semana;
}

export interface Bairro {
  id: string;
  cidade?: string;
  nome: string;
  taxa: number;
  ativo?: boolean;
}

export type TipoCupom = 'percentual' | 'valor' | 'frete';

export interface Cupom {
  codigo: string;
  tipo: TipoCupom;
  valor: number;
  rotulo: string;
  ativo?: boolean;
  /** Cupom de uso único por dispositivo (estado local, decidido pelo front; não vem do banco). */
  usoUnico?: boolean;
}

export interface Cardapio {
  menu: Category[];
  loja: Loja;
  bairros: Bairro[];
  cupons: Cupom[];
}

/** Seleção no modal: id do grupo → ids das opções escolhidas, na ordem do clique. */
export type Selecao = Record<string, string[]>;

export interface Escolha {
  groupId: string;
  groupTitle: string;
  optionId: string;
  title: string;
  price: number;
  fraction: string | null;
}

export interface LinhaCarrinho {
  uid?: string;
  productId: string;
  title: string;
  art?: string;
  imageId: string;
  qty: number;
  unitPrice: number;
  note: string;
  choices: Escolha[];
}

export type Modo = 'delivery' | 'retirada';
