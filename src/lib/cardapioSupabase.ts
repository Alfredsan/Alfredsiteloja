/* Leitura do cardápio no Supabase (T17).
   Usa a API REST do Supabase (PostgREST) com a chave pública: só leitura, que a
   RLS libera para qualquer visitante. Não precisa de biblioteca — é um fetch.
   montarCardapio() converte as linhas do banco para o formato que o site já usa
   (o mesmo do cardapio.json), então nenhum componente muda. */
import type { Bairro, Cardapio, Category, Cupom, Loja, OptionGroup, PriceModel, Product, Semana } from '@/types/cardapio';

/* Consultas por tabela. As listas aninhadas vêm na ordem de `posicao`, que é a
   ordem em que aparecem no site. */
export const CONSULTAS = {
  categorias:
    'categorias?select=id,ordem,posicao,titulo,blurb,' +
    'produtos(id,posicao,titulo,descricao,preco_base,preco_a_partir,arte,imagem_id,imagem_id_nova,sem_fundo,esgotado,tag,' +
    'grupos_opcoes(id,posicao,titulo,minimo,maximo,modelo_preco,fracionado,' +
    'opcoes(id,posicao,titulo,descricao,preco,esgotado,imagem_id,imagem_id_nova,sem_fundo)))' +
    '&order=posicao.asc&produtos.order=posicao.asc&produtos.grupos_opcoes.order=posicao.asc' +
    '&produtos.grupos_opcoes.opcoes.order=posicao.asc',
  loja:
    'loja?select=nome,tagline,endereco,telefone,whatsapp,instagram,logo_id,atende_salao,atende_retirada,' +
    'atende_delivery,cidades,pedido_minimo,taxa_servico,entrega_min,entrega_max,retirada_min,retirada_max,fuso',
  horarios: 'horarios?select=dia,posicao,inicio,fim&order=dia.asc,posicao.asc',
  bairros: 'bairros?select=id,posicao,cidade,nome,taxa,ativo&order=posicao.asc',
  cupons: 'cupons?select=codigo,posicao,tipo,valor,rotulo,ativo&order=posicao.asc',
} as const;

/* ── Formato das linhas que a API devolve ─────────────────────────────────── */
interface OpcaoDB { id: string; titulo: string; descricao: string; preco: number; esgotado: boolean; imagem_id: string | null; imagem_id_nova?: string | null; sem_fundo?: boolean | null }
interface GrupoDB { id: string; titulo: string; minimo: number; maximo: number; modelo_preco: string; fracionado: boolean; opcoes: OpcaoDB[] }
interface ProdutoDB {
  id: string; titulo: string; descricao: string; preco_base: number; preco_a_partir: number; arte: string;
  imagem_id: string | null; imagem_id_nova?: string | null; sem_fundo?: boolean | null; esgotado: boolean; tag: string; grupos_opcoes: GrupoDB[];
}
interface CategoriaDB { id: string; ordem: number; titulo: string; blurb: string; produtos: ProdutoDB[] }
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
    order: c.ordem,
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
 *  ou se o banco estiver vazio — quem chama decide o que fazer (dados.ts usa o
 *  cardápio salvo no projeto). */
/* Resumo do corpo de erro do PostgREST (ou do gateway do Supabase) para o log: só o `code` e a `message`.
   Separa, por exemplo, 42501 "permission denied for table loja" (falta GRANT ou política para o anon) de
   "Invalid API key" (chave de outro projeto). Nunca leva `details` nem `hint` (podem trazer valores de linhas), nem a
   chave: a chave usada e qualquer coisa com cara de chave (sb_publishable_, sb_secret_, JWT) viram <chave>. */
const CODIGO_POSTGREST = /^(?:[0-9A-Z]{5}|PGRST\d{3})$/;
const PARECE_CHAVE = /sb_(?:publishable|secret)_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
export function resumirErroPostgrest(corpo: string, chave: string): { codigo?: string; mensagem?: string } {
  let json: unknown;
  try { json = JSON.parse(corpo.slice(0, 4000)); } catch { return {}; }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return {};
  const { code, message } = json as Record<string, unknown>;
  const codigo = typeof code === 'string' && CODIGO_POSTGREST.test(code) ? code : undefined;
  let mensagem = typeof message === 'string' ? message : undefined;
  if (mensagem) {
    if (chave.length >= 8) mensagem = mensagem.split(chave).join('<chave>');
    mensagem = mensagem.replace(PARECE_CHAVE, '<chave>').replace(/\s+/g, ' ').trim().slice(0, 160) || undefined;
  }
  return { codigo, mensagem };
}

export async function buscarCardapioSupabase(url: string, chave: string, buscar: Buscar = fetch): Promise<Cardapio> {
  const base = url.replace(/\/+$/, '');
  const pegar = async (consulta: string) => {
    const resp = await buscar(`${base}/rest/v1/${consulta}`, {
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, Accept: 'application/json' },
      /* Next.js guarda a resposta por 60 s; a edição no painel invalida a etiqueta 'cardapio'. */
      next: { revalidate: 60, tags: ['cardapio'] },
    });
    if (!resp.ok) {
      const tabela = consulta.split('?')[0];
      const { codigo, mensagem } = resumirErroPostgrest(await resp.text().catch(() => ''), chave);
      const resumo = [codigo, mensagem].filter(Boolean).join(': ');
      throw Object.assign(new Error(`Supabase respondeu ${resp.status} em ${tabela}${resumo ? ` (${resumo})` : ''}`),
        { status: resp.status, tabela, codigo, mensagem });
    }
    return resp.json();
  };
  const [categorias, loja, horarios, bairros, cupons] = await Promise.all([
    pegar(CONSULTAS.categorias), pegar(CONSULTAS.loja), pegar(CONSULTAS.horarios),
    pegar(CONSULTAS.bairros), pegar(CONSULTAS.cupons),
  ]);
  if (!Array.isArray(categorias) || !categorias.length || !Array.isArray(loja) || !loja.length) {
    throw new Error('Supabase: cardápio vazio (sem categorias ou sem dados da loja)');
  }
  return montarCardapio({ categorias, loja, horarios, bairros, cupons });
}
