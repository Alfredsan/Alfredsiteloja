import 'server-only';

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import cardapio from '@/data/cardapio.json';
import type { Product, Selecao } from '@/types/cardapio';
import { isValid, linePrice } from '@/lib/pricing';
import { bairrosComTaxasDosPolos } from '@/lib/entrega';
import {
  DuplicateCheckoutAttemptError, persistPaymentCheck, savePendingOrder, updateLinkStatus,
} from './database';

const API = 'https://api.checkout.infinitepay.io';
const ONLINE = new Set(['pix', 'credito']);
const EVENTS = ['paid', 'refunded', 'canceled', 'payment_failed'];

type PedidoInput = {
  paymentMethod: string;
  mode: 'delivery' | 'retirada';
  requestId: string;
  lines: { productId: string; qty: number; choices: { groupId: string; optionId: string }[] }[];
  bairroId?: string;
  couponCode?: string;
};

export class CheckoutInputError extends Error {}
export { DuplicateCheckoutAttemptError };

function config() {
  const apiKey = (process.env.INFINITE_PAY_KEY || process.env.INFINITEPAY_API_KEY)?.trim();
  const handle = (process.env.INFINITEPAY_HANDLE || process.env.INFINITE_PAY_HANDLE || '').trim().replace(/^\$/, '');
  if (!apiKey || !/^inchk_[A-Za-z0-9_-]+$/.test(apiKey) || !handle || handle.length > 80) {
    throw new Error('InfinitePay não está configurada no servidor.');
  }
  return { apiKey, handle };
}

function createOrderNsu(amount: number) {
  const { apiKey } = config();
  const payload = ['v1', amount, Math.floor(Date.now() / 1000) + 900, randomBytes(8).toString('base64url')].join('.');
  const signature = createHmac('sha256', apiKey).update(payload).digest('base64url').slice(0, 22);
  return payload + '.' + signature;
}

export function readSignedOrder(orderNsu: unknown): { amount: number } | null {
  if (typeof orderNsu !== 'string' || orderNsu.length > 100) return null;
  const parts = orderNsu.split('.');
  if (parts.length !== 5 || parts[0] !== 'v1' || !/^\d{1,9}$/.test(parts[1]) ||
      !/^\d{10}$/.test(parts[2]) || !/^[A-Za-z0-9_-]{11}$/.test(parts[3]) ||
      !/^[A-Za-z0-9_-]{22}$/.test(parts[4])) return null;
  const amount = Number(parts[1]);
  if (!Number.isSafeInteger(amount) || amount < 100) return null;
  try {
    const { apiKey } = config();
    const expected = createHmac('sha256', apiKey).update(parts.slice(0, 4).join('.')).digest('base64url').slice(0, 22);
    const a = Buffer.from(expected);
    const b = Buffer.from(parts[4]);
    return a.length === b.length && timingSafeEqual(a, b) ? { amount } : null;
  } catch {
    return null;
  }
}

function cents(value: number) {
  if (!Number.isFinite(value) || value < 0) throw new CheckoutInputError('Valor de pedido inválido.');
  return Math.round(value * 100);
}

function calculate(input: PedidoInput) {
  if (!ONLINE.has(input.paymentMethod)) throw new CheckoutInputError('Checkout online disponível somente para Pix e crédito.');
  if (input.mode !== 'delivery' && input.mode !== 'retirada') throw new CheckoutInputError('Modalidade inválida.');
  if (typeof input.requestId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId)) {
    throw new CheckoutInputError('Identificador de tentativa inválido.');
  }
  if (!Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 30) throw new CheckoutInputError('Carrinho inválido.');

  const products = cardapio.menu.flatMap((category) => category.products) as Product[];
  const units: { price: number; fraction: number; description: string }[] = [];
  for (const line of input.lines) {
    if (!line || typeof line.productId !== 'string' || !Number.isInteger(line.qty) || line.qty < 1 || line.qty > 20 ||
        !Array.isArray(line.choices) || line.choices.length > 40) throw new CheckoutInputError('Item inválido.');
    const product = products.find((candidate) => candidate.id === line.productId);
    if (!product || product.soldOut) throw new CheckoutInputError('Um item do pedido não está disponível.');
    const selection: Selecao = {};
    for (const choice of line.choices) {
      if (!choice || typeof choice.groupId !== 'string' || typeof choice.optionId !== 'string') throw new CheckoutInputError('Opção inválida.');
      (selection[choice.groupId] ||= []).push(choice.optionId);
    }
    const invalidChoice = Object.entries(selection).some(([groupId, ids]) => {
      const group = product.groups?.find((candidate) => candidate.id === groupId);
      return !group || new Set(ids).size !== ids.length || ids.some((id) => !group.options.some((option) => option.id === id));
    });
    if (invalidChoice || !isValid(product, selection)) {
      throw new CheckoutInputError('Seleção de opções inválida.');
    }
    for (const group of product.groups || []) {
      if ((selection[group.id] || []).some((id) => group.options.find((option) => option.id === id)?.soldOut)) {
        throw new CheckoutInputError('Uma opção do pedido não está disponível.');
      }
    }
    const rawCents = linePrice(product, selection) * 100;
    if (!Number.isFinite(rawCents) || rawCents <= 0) throw new CheckoutInputError('Preço do item inválido.');
    const baseCents = Math.floor(rawCents);
    const fraction = rawCents - baseCents;
    const choices = (product.groups || []).flatMap((group) => (selection[group.id] || [])
      .map((id) => group.options.find((option) => option.id === id)?.title)
      .filter((title): title is string => Boolean(title)));
    const description = [product.title, ...choices].join(' · ').slice(0, 180);
    for (let i = 0; i < line.qty; i++) units.push({ price: baseCents, fraction, description });
  }

  const subtotal = Math.round(units.reduce((sum, item) => sum + item.price + item.fraction, 0));
  // Distribui centavos fracionários para manter o total do backend igual ao subtotal exibido.
  let centsToDistribute = subtotal - units.reduce((sum, item) => sum + item.price, 0);
  const remainders = units.map((item, index) => ({ index, fraction: item.fraction })).sort((a, b) => b.fraction - a.fraction);
  for (let i = 0; i < remainders.length && centsToDistribute > 0; i++, centsToDistribute--) {
    units[remainders[i].index].price++;
  }
  for (const item of units) item.fraction = 0;
  if (subtotal < cents(cardapio.loja.pedidoMinimo)) throw new CheckoutInputError('O pedido não atingiu o valor mínimo.');

  let discount = 0;
  let deliveryFee = 0;
  if (input.mode === 'delivery') {
    if (typeof input.bairroId !== 'string') throw new CheckoutInputError('Selecione um bairro atendido.');
    const area = bairrosComTaxasDosPolos(cardapio.bairros).find((item) => item.id === input.bairroId && item.ativo !== false);
    if (!area) throw new CheckoutInputError('Bairro não atendido ou inválido.');
    deliveryFee = cents(Number(area.taxa));
  }

  if (input.couponCode) {
    if (typeof input.couponCode !== 'string' || input.couponCode.length > 40) throw new CheckoutInputError('Cupom inválido.');
    const coupon = cardapio.cupons.find((item) => item.ativo !== false && item.codigo.toUpperCase() === input.couponCode!.trim().toUpperCase());
    if (!coupon || (coupon.tipo === 'frete' && input.mode !== 'delivery')) throw new CheckoutInputError('Cupom inválido ou indisponível.');
    if (coupon.tipo === 'percentual') discount = Math.min(subtotal, Math.round(subtotal * Number(coupon.valor) / 100));
    if (coupon.tipo === 'valor') discount = Math.min(subtotal, cents(Number(coupon.valor)));
    if (coupon.tipo === 'frete') deliveryFee = 0;
  }

  // Desconto unitário por centavo: a soma dos itens enviada à API fecha exatamente.
  const discounted = units.map((item) => ({ ...item }));
  if (discount > 0) {
    const shares = discounted.map((item, index) => {
      const raw = discount * item.price / subtotal;
      return { index, cents: Math.floor(raw), remainder: raw - Math.floor(raw) };
    });
    let remaining = discount - shares.reduce((sum, share) => sum + share.cents, 0);
    shares.sort((a, b) => b.remainder - a.remainder);
    for (let i = 0; i < shares.length && remaining > 0; i++, remaining--) shares[i].cents++;
    for (const share of shares) discounted[share.index].price -= share.cents;
  }

  const items = discounted.filter((item) => item.price > 0)
    .map((item) => ({ quantity: 1, price: item.price, description: item.description }));
  if (deliveryFee > 0) items.push({ quantity: 1, price: deliveryFee, description: 'Taxa de entrega' });
  const serviceFee = units.length ? cents(Number(cardapio.loja.taxaServico)) : 0;
  if (serviceFee > 0) items.push({ quantity: 1, price: serviceFee, description: 'Taxa de serviço' });
  const amount = items.reduce((sum, item) => sum + item.quantity * item.price, 0);
  if (!Number.isSafeInteger(amount) || amount < 100) throw new CheckoutInputError('O valor total precisa ser de pelo menos R$ 1,00.');
  return { items, amount };
}

async function apiPost(path: string, body: unknown, apiKey: string) {
  const response = await fetch(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
    body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('Falha ao comunicar com a InfinitePay.');
  return response.json() as Promise<Record<string, unknown>>;
}

function publicOrigin(requestOrigin: string) {
  const source = process.env.INFINITEPAY_PUBLIC_URL?.trim();
  if (!source) throw new Error('URL pública HTTPS não configurada para a InfinitePay.');
  const url = new URL(source);
  if (url.protocol !== 'https:') throw new Error('Origem HTTPS não configurada.');
  return url.origin;
}

export async function createCheckoutLink(requestOrigin: string, input: PedidoInput) {
  const { apiKey, handle } = config();
  const { items, amount } = calculate(input);
  const order_nsu = createOrderNsu(amount);
  const origin = publicOrigin(requestOrigin);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await savePendingOrder({
    orderNsu: order_nsu,
    idempotencyKey: input.requestId,
    amountCents: amount,
    paymentMethod: input.paymentMethod as 'pix' | 'credito',
    mode: input.mode,
    items,
    expiresAt,
  });
  let result: Record<string, unknown>;
  try {
    result = await apiPost('/links', {
      handle, order_nsu, items,
      redirect_url: new URL('/pagamento/retorno', origin).toString(),
      webhook: { url: new URL('/api/infinitepay/webhook', origin).toString(), events: EVENTS },
      options: { single_payment: true, assured_installments: 0 },
      valid_until: expiresAt.toISOString(),
    }, apiKey);
  } catch (error) {
    await updateLinkStatus(order_nsu, 'RESULTADO_INDETERMINADO').catch(() => {});
    throw error;
  }
  const rawUrl = [result.url, result.checkout_url, result.payment_url].find((value) => typeof value === 'string');
  if (!rawUrl) {
    await updateLinkStatus(order_nsu, 'RESULTADO_INDETERMINADO');
    throw new Error('Link de checkout inválido.');
  }
  const parsed = new URL(rawUrl as string);
  if (parsed.protocol !== 'https:' || !(parsed.hostname === 'infinitepay.io' || parsed.hostname.endsWith('.infinitepay.io'))) {
    await updateLinkStatus(order_nsu, 'RESULTADO_INDETERMINADO');
    throw new Error('Destino de checkout inválido.');
  }
  await updateLinkStatus(order_nsu, 'DISPONIVEL');
  return { checkoutUrl: parsed.toString(), orderNsu: order_nsu, amount };
}

export async function confirmPayment(input: { orderNsu: unknown; transactionNsu: unknown; slug: unknown; webhookEvent?: string }) {
  const signed = readSignedOrder(input.orderNsu);
  if (!signed || typeof input.transactionNsu !== 'string' || !input.transactionNsu.length || input.transactionNsu.length > 160 ||
      typeof input.slug !== 'string' || !input.slug.length || input.slug.length > 160) return { verified: false, paid: false };
  const { apiKey, handle } = config();
  const result = await apiPost('/payment_check', {
    handle, order_nsu: input.orderNsu, transaction_nsu: input.transactionNsu, slug: input.slug,
  }, apiKey);
  const paidAmount = Number(result.paid_amount);
  const paidAmountCents = Number.isSafeInteger(paidAmount) && paidAmount >= 0 ? paidAmount : null;
  return persistPaymentCheck({
    orderNsu: input.orderNsu as string,
    expectedCents: signed.amount,
    transactionNsu: input.transactionNsu,
    slug: input.slug,
    paid: result.paid === true,
    paidAmountCents,
    providerStatus: typeof result.status === 'string' ? result.status : typeof result.payment_status === 'string' ? result.payment_status : null,
    webhookEvent: input.webhookEvent,
  });
}
