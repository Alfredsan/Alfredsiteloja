/* Leitura do cardápio no Supabase (T17).
   Usa a API REST do Supabase (PostgREST) com a chave pública: só leitura, que a
   RLS libera para qualquer visitante. Não precisa de biblioteca — é um fetch.
   montarCardapio() converte as linhas do banco para o formato que o site já usa
   (o mesmo do cardapio.json), então nenhum componente muda. */
import type { Bairro, Cardapio, Category, Cupom, Loja, OptionGroup, PriceModel, Product, Semana } from '@/types/cardapio';

/* A loja do cardápio (contrato v1, seção 2). Toda consulta filtra por este `loja_id`;
   o valor é o da linha única de `public.loja` na homologação, não é segredo. */
export const LOJA_ID = '00000000-0000-0000-0000-000000000001';

/* Consultas por tabela, alinhadas ao contrato v1 (seção 8): filtro por `loja_id`,
   listas públicas só com `ativo=eq.true` e ordem por `posicao` (horários:
   `dia.asc,posicao.asc`). As listas aninhadas seguem a mesma ordem. */
export const CONSULTAS = {
  categorias:
    'categorias?select=id,posicao,titulo,blurb,' +
    'produtos(id,posicao,titulo,descricao,preco_base,preco_a_partir,arte,imagem_id,imagem_id_nova,sem_fundo,esgotado,tag,' +
    'grupos_opcoes(id,posicao,titulo,minimo,maximo,modelo_preco,fracionado,' +
    'opcoes(id,grupo_id,posicao,titulo,descricao,preco,esgotado,imagem_id,imagem_id_nova,sem_fundo)))' +
    `&loja_id=eq.${LOJA_ID}&order=posicao.asc&produtos.order=posicao.asc&produtos.grupos_opcoes.order=posicao.asc` +
    '&produtos.grupos_opcoes.opcoes.order=posicao.asc',
  loja:
    'loja?select=nome,tagline,endereco,telefone,whatsapp,instagram,logo_id,atende_salao,atende_retirada,' +
    'atende_delivery,cidades,pedido_minimo,taxa_servico,entrega_min,entrega_max,retirada_min,retirada_max,fuso' +
    `&loja_id=eq.${LOJA_ID}&limit=1`,
  horarios: `horarios?select=dia,posicao,inicio,fim&loja_id=eq.${LOJA_ID}&order=dia.asc,posicao.asc`,
  bairros: `bairros?select=id,posicao,cidade,nome,taxa,ativo&loja_id=eq.${LOJA_ID}&ativo=eq.true&order=posicao.asc`,
  cupons: `cupons?select=codigo,posicao,tipo,valor,rotulo,ativo&loja_id=eq.${LOJA_ID}&ativo=eq.true&order=posicao.asc`,
} as const;

/* ── Formato das linhas que a API devolve ─────────────────────────────────── */
interface OpcaoDB { id: string; titulo: string; descricao: string; preco: number; esgotado: boolean; imagem_id: string | null; imagem_id_nova?: string | null; sem_fundo?: boolean | null }
interface GrupoDB { id: string; titulo: string; minimo: number; maximo: number; modelo_preco: string; fracionado: boolean; opcoes: OpcaoDB[] }
interface ProdutoDB {
  id: string; titulo: string; descricao: string; preco_base: number; preco_a_partir: number; arte: string;
  imagem_id: string | null; imagem_id_nova?: string | null; sem_fundo?: boolean | null; esgotado: boolean; tag: string; grupos_opcoes: GrupoDB[];
}
interface CategoriaDB { id: string; posicao: number; titulo: string; blurb: string; produtos: ProdutoDB[] }
export interface LojaDB {
  nome: string; tagline: string; endereco: string; telefone: string; whatsapp: string; instagram: string;
  logo_id: string | null; atende_salao: boolean; atende_retirada: boolean; atende_delivery: boolean; cidades: string;
  pedido_minimo: number; taxa_servico: number; entrega_min: number; entrega_max: number;
  retirada_min: number; retirada_max: number; fuso: string;
}
export interface HorarioDB { dia: number; inicio: string; fim: string }
interface BairroDB { id: string; cidade: string; nome: string; taxa: number; ativo: boolean }
interface CupomDB { codigo: string; tipo: Cupom['tipo']; valor: number; rotulo: string; ativo: boolean }

export interface RespostasSupabase {
  categorias: CategoriaDB[];
  loja: LojaDB[];
  horarios: HorarioDB[];
  bairros: BairroDB[];
  cupons: CupomDB[];
}

const num = (v: unknown) => Number(v) || 0;
/* ARQ-03, opção B (expandir/contrair): a foto vem de `imagem_id_nova` quando preenchida e, senão, de `imagem_id`
   (`imagem_id_nova ?? imagem_id`); `semFundo` só entra quando `sem_fundo` é true (no cardapio.json a chave é omitida
   quando falsa, e uma linha antiga, sem as colunas, não tem a marca). imageId só entra quando existe. */
interface FotoDB { imagem_id: string | null; imagem_id_nova?: string | null; sem_fundo?: boolean | null }
/* '' e só espaços contam como AUSENTE nas duas colunas de foto (o passo 2 nunca grava ''; aqui é a segunda trava).
   semFundo só faz sentido com foto, então só entra junto com um imageId. */
const comFoto = <T extends object>(obj: T, linha: FotoDB): T => {
  const imagem = linha.imagem_id_nova?.trim() || linha.imagem_id?.trim() || '';
  if (!imagem) return obj;
  return { ...obj, imageId: imagem, ...(linha.sem_fundo === true ? { semFundo: true } : {}) };
};

export function montarCardapio(r: RespostasSupabase): Cardapio {
  const menu: Category[] = r.categorias.map((c) => ({
    id: c.id,
    order: c.posicao,
    title: c.titulo,
    blurb: c.blurb,
    products: (c.produtos || []).map((p): Product => comFoto({
      id: p.id,
      title: p.titulo,
      description: p.descricao,
      basePrice: num(p.preco_base),
      fromPrice: num(p.preco_a_partir),
      art: p.arte,
      soldOut: !!p.esgotado,
      tag: p.tag,
      groups: (p.grupos_opcoes || []).map((g): OptionGroup => ({
        id: g.id,
        title: g.titulo,
        min: g.minimo,
        max: g.maximo,
        priceModel: g.modelo_preco as PriceModel,
        fractional: !!g.fracionado,
        options: (g.opcoes || []).map((o) => comFoto({
          id: o.id,
          title: o.titulo,
          description: o.descricao,
          price: num(o.preco),
          soldOut: !!o.esgotado,
        }, o)),
      })),
    }, p)),
  }));

  const semana: Semana = {};
  for (const h of r.horarios) {
    const dia = String(h.dia);
    (semana[dia] ||= []).push([h.inicio, h.fim]);
  }

  const l = r.loja[0];
  const loja: Loja = {
    nome: l.nome,
    tagline: l.tagline,
    endereco: l.endereco,
    telefone: l.telefone,
    whatsapp: l.whatsapp,
    instagram: l.instagram,
    atendeSalao: l.atende_salao,
    atendeRetirada: l.atende_retirada,
    atendeDelivery: l.atende_delivery,
    cidades: l.cidades,
    pedidoMinimo: num(l.pedido_minimo),
    taxaServico: num(l.taxa_servico),
    entregaMin: l.entrega_min,
    entregaMax: l.entrega_max,
    retiradaMin: l.retirada_min,
    retiradaMax: l.retirada_max,
    fuso: l.fuso,
    semana,
  };
  if (l.logo_id) loja.logoId = l.logo_id;

  const bairros: Bairro[] = r.bairros.map((b) => ({ id: b.id, cidade: b.cidade, nome: b.nome, taxa: num(b.taxa), ativo: b.ativo }));
  const cupons: Cupom[] = r.cupons.map((c) => ({ codigo: c.codigo, tipo: c.tipo, valor: num(c.valor), rotulo: c.rotulo, ativo: c.ativo }));

  return { menu, loja, bairros, cupons };
}

type Buscar = (url: string, init?: RequestInit & { next?: { revalidate?: number; tags?: string[] } }) => Promise<Response>;

/** Busca as 5 tabelas em paralelo e monta o cardápio. Lança erro se algo falhar
 *  ou se o banco estiver vazio — quem chama recebe o erro (não há mais cardápio
 *  salvo de reserva: a falha precisa aparecer). */
/* Diagnóstico do fallback (09/12, decisão do Alfredo): o erro e o log só levam TEXTOS ESTÁTICOS, escolhidos pelo
   status HTTP, pela tabela (das CONSULTAS acima) e pelo `code` do PostgREST. Do corpo da resposta só se lê o `code`, e só
   se ele tiver o formato de um SQLSTATE ou de um PGRSTnnn; `message`, `details` e `hint` nunca são lidos (podem trazer
   valores de linhas ou a chave). Falha de rede e resposta que não é JSON também viram texto fixo, sem a mensagem
   original (que pode trazer o endereço). */
const CODIGO_POSTGREST = /^(?:[0-9A-Z]{5}|PGRST\d{3})$/;
const TEXTO_POR_CODIGO: Readonly<Record<string, string>> = {
  '42501': 'sem permissão: falta GRANT ou política para o papel',
  '42P01': 'tabela não existe',
  '42703': 'coluna não existe (esquema atrasado?)',
  PGRST106: 'schema não exposto na API',
  PGRST204: 'coluna não encontrada no cache do esquema',
  PGRST205: 'tabela não encontrada no cache do esquema',
  PGRST301: 'JWT inválido',
  PGRST303: 'JWT com claims inválidas',
};

export type TipoFalhaCardapio = 'http' | 'rede' | 'resposta' | 'vazio' | 'configuracao';
/** Falha conhecida da leitura do cardápio; a `message` é sempre um texto estático (ver acima). */
export class ErroCardapio extends Error {
  constructor(readonly tipo: TipoFalhaCardapio, mensagem: string,
              readonly status?: number, readonly tabela?: string, readonly codigo?: string) {
    super(mensagem);
    this.name = 'ErroCardapio';
  }
}

/** Só o `code` do corpo de erro, se tiver o formato esperado; nada mais do corpo é lido. */
export function codigoDoErroPostgrest(corpo: string): string | undefined {
  let json: unknown;
  try { json = JSON.parse(corpo.slice(0, 4000)); } catch { return undefined; }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return undefined;
  const { code } = json as Record<string, unknown>;
  return typeof code === 'string' && CODIGO_POSTGREST.test(code) ? code : undefined;
}

/** Texto estático para um status e um código (este, já validado por `codigoDoErroPostgrest`). */
export function textoDaFalha(status: number, codigo?: string): string {
  if (codigo) return TEXTO_POR_CODIGO[codigo] ? `${codigo}: ${TEXTO_POR_CODIGO[codigo]}` : `${codigo}: código sem texto mapeado`;
  if (status === 401) return 'sem código: provável chave inválida';
  if (status === 404) return 'sem código: rota ou tabela não encontrada';
  if (status >= 500) return 'sem código: erro no servidor do Supabase';
  return 'sem código';
}

/** Linha do log do fallback: a `message` de um ErroCardapio (estática) ou um texto fixo para qualquer outro erro. */
export function descreverFalhaCardapio(erro: unknown): string {
  return erro instanceof ErroCardapio ? erro.message : 'erro inesperado ao montar o cardápio';
}

export async function buscarCardapioSupabase(url: string, chave: string, buscar: Buscar = fetch): Promise<Cardapio> {
  const base = url.replace(/\/+$/, '');
  const pegar = async (consulta: string) => {
    const tabela = consulta.split('?')[0];
    let resp: Response;
    try {
      resp = await buscar(`${base}/rest/v1/${consulta}`, {
        headers: { apikey: chave, Authorization: `Bearer ${chave}`, Accept: 'application/json' },
        /* Next.js guarda a resposta por 60 s; a edição no painel invalida a etiqueta 'cardapio'. */
        next: { revalidate: 60, tags: ['cardapio'] },
      });
    } catch {
      throw new ErroCardapio('rede', `falha de rede ao buscar ${tabela}`, undefined, tabela);
    }
    if (!resp.ok) {
      const codigo = codigoDoErroPostgrest(await resp.text().catch(() => ''));
      throw new ErroCardapio('http', `Supabase respondeu ${resp.status} em ${tabela} (${textoDaFalha(resp.status, codigo)})`,
        resp.status, tabela, codigo);
    }
    try {
      return await resp.json();
    } catch {
      throw new ErroCardapio('resposta', `resposta de ${tabela} não é JSON`, resp.status, tabela);
    }
  };
  const [categorias, loja, horarios, bairros, cupons] = await Promise.all([
    pegar(CONSULTAS.categorias), pegar(CONSULTAS.loja), pegar(CONSULTAS.horarios),
    pegar(CONSULTAS.bairros), pegar(CONSULTAS.cupons),
  ]);
  if (!Array.isArray(categorias) || !categorias.length || !Array.isArray(loja) || !loja.length) {
    throw new ErroCardapio('vazio', 'Supabase: cardápio vazio (sem categorias ou sem dados da loja)');
  }
  return montarCardapio({ categorias, loja, horarios, bairros, cupons });
}
