/* Totais, cupom e mensagem do WhatsApp — portados do CartDrawer do HTML
   original. As fórmulas e os textos são os mesmos, só saíram do componente. */
import type { Bairro, Cupom, LinhaCarrinho, Loja, Modo } from '@/types/cardapio';
import { brl } from './format';
import { hhmm, type Agendamento } from './hours';

export const PAGAMENTOS = [
  { id: 'pix',      nome: 'PIX',               nota: 'Chave enviada no WhatsApp' },
  { id: 'dinheiro', nome: 'Dinheiro',          nota: 'Informe o troco' },
  { id: 'credito',  nome: 'Cartão de crédito', nota: 'Mastercard, Elo, American Express' },
  { id: 'debito',   nome: 'Cartão de débito',  nota: 'Maestro e RedeShop' },
  { id: 'picpay',   nome: 'PicPay',            nota: 'Na entrega' },
] as const;

export interface Totais {
  subtotal: number;
  descontoProdutos: number;
  freteBase: number;
  freteFinal: number;
  servico: number;
  total: number;
  /** Quanto falta para o pedido mínimo (0 = atingido). */
  falta: number;
}

export function calcularTotais(args: {
  lines: LinhaCarrinho[]; modo: Modo; regiao?: Bairro | null; cupom?: Cupom | null;
  cfg: Pick<Loja, 'taxaServico' | 'pedidoMinimo'>;
}): Totais {
  const { lines, modo, regiao, cupom, cfg } = args;
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const freteBase = modo === 'delivery' ? (regiao ? Number(regiao.taxa) || 0 : 0) : 0;

  let descontoProdutos = 0;
  let freteFinal = freteBase;
  if (cupom) {
    if (cupom.tipo === 'percentual') descontoProdutos = subtotal * (Number(cupom.valor) / 100);
    if (cupom.tipo === 'valor') descontoProdutos = Math.min(Number(cupom.valor), subtotal);
    if (cupom.tipo === 'frete') freteFinal = 0;
  }
  const servico = lines.length ? Number(cfg.taxaServico) || 0 : 0;
  const total = Math.max(0, subtotal - descontoProdutos) + freteFinal + servico;
  const falta = Math.max(0, Number(cfg.pedidoMinimo) - subtotal);
  return { subtotal, descontoProdutos, freteBase, freteFinal, servico, total, falta };
}

/** Valida o código digitado. Mesmas mensagens do botão "Aplicar" original.
 *  `usados` (opcional, retrocompatível) é a lista de cupons já usados neste
 *  dispositivo: cupom sem `usoUnico: false` só vale uma vez. */
export const CUPOM_JA_USADO = 'Este cupom já foi usado.';

export function validarCupom(input: string, cupons: Cupom[], modo: Modo, usados?: Iterable<string> | null):
  { ok: true; cupom: Cupom } | { ok: false; erro: string; limpar: boolean } | null {
  const code = input.trim().toUpperCase();
  if (!code) return null;
  const c = cupons.find((x) => String(x.codigo || '').toUpperCase() === code && x.ativo !== false);
  if (!c) return { ok: false, erro: 'Cupom não encontrado ou expirado.', limpar: true };
  if ((c as Cupom & { usoUnico?: boolean }).usoUnico !== false) {
    const lista = usados ? Array.from(usados).map((x) => String(x).trim().toUpperCase()) : [];
    if (lista.includes(code)) return { ok: false, erro: CUPOM_JA_USADO, limpar: false };
  }
  if (c.tipo === 'frete' && modo !== 'delivery') return { ok: false, erro: 'Este cupom só vale para entrega.', limpar: false };
  return { ok: true, cupom: c };
}

/** Meios de pagamento aceitos com a loja fechada (pedido agendado): dinheiro e
 *  PicPay só valem com a loja aberta, como na referência. */
export const PAGAMENTOS_SO_LOJA_ABERTA = ['dinheiro', 'picpay'] as const;

export function meiosPagamentoDisponiveis(lojaAberta: boolean) {
  return lojaAberta
    ? PAGAMENTOS
    : PAGAMENTOS.filter((p) => !(PAGAMENTOS_SO_LOJA_ABERTA as readonly string[]).includes(p.id));
}

/** Corrige uma seleção que deixou de ser aceita (ex.: dinheiro com a loja
 *  fechada) para o PIX, sem deixar o formulário com um meio inválido. */
export function corrigirPagamento(pagamento: string, lojaAberta: boolean): string {
  return meiosPagamentoDisponiveis(lojaAberta).some((p) => p.id === pagamento) ? pagamento : 'pix';
}

export function montarMensagem(args: {
  lines: LinhaCarrinho[]; totais: Totais; cupom?: Cupom | null; modo: Modo;
  regiao?: Bairro | null; nome: string; endereco: string; pagamento: string; troco: string;
  cfg: Pick<Loja, 'nome'>;
  /** Só quando a loja está fechada. Sem ele a mensagem é idêntica à do original. */
  agendamento?: Agendamento | null;
}): string {
  const { lines, totais, cupom, modo, regiao, nome, endereco, pagamento, troco, cfg, agendamento } = args;
  const { subtotal, descontoProdutos, freteFinal, servico, total } = totais;
  const L: string[] = [];
  // formato da v5 (decisão de 16/10): a linha de agendamento vem antes do título e sem entrega/retirada
  if (agendamento) {
    L.push(`*PEDIDO AGENDADO para ${agendamento.quando} às ${hhmm(agendamento.horario)}* (enviado com a loja fechada)`);
    L.push('');
  }
  L.push(`*Pedido — ${cfg.nome}*`);
  L.push('');
  lines.forEach((l) => {
    L.push(`${l.qty}x ${l.title} — ${brl(l.unitPrice * l.qty)}`);
    l.choices.forEach((c) => L.push(`   • ${c.fraction || c.title}`));
    if (l.note) L.push(`   obs: ${l.note}`);
  });
  L.push('');
  L.push(`Subtotal: ${brl(subtotal)}`);
  if (descontoProdutos > 0 && cupom) L.push(`Desconto (${cupom.codigo}): -${brl(descontoProdutos)}`);
  L.push(modo === 'delivery'
    ? `Entrega (${regiao ? regiao.nome : '—'}): ${freteFinal ? brl(freteFinal) : 'grátis'}`
    : 'Retirada no balcão');
  L.push(`Taxa de serviço: ${brl(servico)}`);
  L.push(`*Total: ${brl(total)}*`);
  L.push('');
  L.push(`Cliente: ${nome || '—'}`);
  if (modo === 'delivery') L.push(`Endereço: ${endereco || '—'}, ${regiao ? regiao.nome : '—'}`);
  const pg = PAGAMENTOS.find((p) => p.id === pagamento);
  L.push(`Pagamento: ${pg ? pg.nome : '—'}${pagamento === 'dinheiro' && troco ? ` (troco para ${troco})` : ''}`);
  return L.join('\n');
}

export const numeroWhatsApp = (whatsapp?: string): string => String(whatsapp || '').replace(/\D/g, '');

export const linkWhatsApp = (zap: string, mensagem: string): string =>
  `https://wa.me/${zap}?text=${encodeURIComponent(mensagem)}`;
