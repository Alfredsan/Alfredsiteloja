/* Totais, cupom e mensagem do WhatsApp — portados do CartDrawer do HTML
   original. As fórmulas e os textos são os mesmos, só saíram do componente. */
import type { Bairro, Cupom, LinhaCarrinho, Loja, Modo } from '@/types/cardapio';
import { brl } from './format';
import { hhmm, type Agendamento } from './hours';

export const PAGAMENTOS = [
  { id: 'pix',      nome: 'PIX',               nota: 'Online pela InfinitePay ou chave no WhatsApp' },
  { id: 'dinheiro', nome: 'Dinheiro',          nota: 'Na entrega ou no balcão, com a loja aberta. Informe o troco.' },
  { id: 'credito',  nome: 'Cartão de crédito', nota: 'Visa, Mastercard, Elo e American Express · online ou maquininha' },
  { id: 'debito',   nome: 'Cartão de débito',  nota: 'Visa, Mastercard e Elo · maquininha na entrega ou balcão' },
  { id: 'picpay',   nome: 'PicPay',            nota: 'Com a loja aberta · finalizado pelo WhatsApp' },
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

/** Valida o código digitado. Mesmas mensagens do botão "Aplicar" original. */
export function validarCupom(input: string, cupons: Cupom[], modo: Modo):
  { ok: true; cupom: Cupom } | { ok: false; erro: string; limpar: boolean } | null {
  const code = input.trim().toUpperCase();
  if (!code) return null;
  const c = cupons.find((x) => String(x.codigo || '').toUpperCase() === code && x.ativo !== false);
  if (!c) return { ok: false, erro: 'Cupom não encontrado ou expirado.', limpar: true };
  if (c.tipo === 'frete' && modo !== 'delivery') return { ok: false, erro: 'Este cupom só vale para entrega.', limpar: false };
  return { ok: true, cupom: c };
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
