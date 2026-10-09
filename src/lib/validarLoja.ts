/* T19 — confere os dados da loja antes de gravar no Supabase.
   O original não validava nada (gravava o que estivesse no formulário); aqui o
   painel recusa o que quebraria o site: WhatsApp que não abre o chat, horário
   que o relógio da loja não entende, tempos invertidos, nenhum jeito de atender.
   Roda no navegador (para mostrar o erro na hora) e de novo no servidor. */
import type { Loja, Semana } from '@/types/cardapio';
import type { HorarioDB, LojaDB } from './cardapioSupabase';

export type ErrosLoja = Record<string, string>;
export type ResultadoLoja = { ok: true; loja: Loja } | { ok: false; erros: ErrosLoja };

const HORA = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const txt = (v: unknown) => String(v ?? '').trim();

export function validarLoja(entrada: Loja): ResultadoLoja {
  const erros: ErrosLoja = {};

  const nome = txt(entrada.nome);
  if (!nome) erros.nome = 'Informe o nome da loja.';

  /* Aceita com máscara ("+55 (27) 99844-2939") e guarda só os números. */
  const whatsapp = txt(entrada.whatsapp).replace(/\D/g, '');
  if (!whatsapp) erros.whatsapp = 'Informe o WhatsApp com números: 55, DDD e o número.';
  else if (!/^55\d{10,11}$/.test(whatsapp)) erros.whatsapp = 'WhatsApp precisa começar com 55 e o DDD (ex.: 5527999999999).';

  const instagram = txt(entrada.instagram);
  if (instagram && !/^https:\/\/\S+$/.test(instagram)) erros.instagram = 'Use o endereço completo, começando com https://';

  const dinheiro = (campo: 'pedidoMinimo' | 'taxaServico', rotulo: string) => {
    const v = Number(entrada[campo]);
    if (!Number.isFinite(v) || v < 0) { erros[campo] = `${rotulo} precisa ser um valor de 0 para cima.`; return 0; }
    return Math.round(v * 100) / 100;
  };
  const pedidoMinimo = dinheiro('pedidoMinimo', 'Pedido mínimo');
  const taxaServico = dinheiro('taxaServico', 'Taxa de serviço');

  const minutos = (campo: 'entregaMin' | 'entregaMax' | 'retiradaMin' | 'retiradaMax') => {
    const v = Number(entrada[campo] ?? 0);
    if (!Number.isInteger(v) || v < 0) { erros[campo] = 'Use minutos inteiros, de 0 para cima.'; return 0; }
    return v;
  };
  const entregaMin = minutos('entregaMin'), entregaMax = minutos('entregaMax');
  const retiradaMin = minutos('retiradaMin'), retiradaMax = minutos('retiradaMax');
  if (!erros.entregaMax && !erros.entregaMin && entregaMax < entregaMin) erros.entregaMax = 'O máximo da entrega não pode ser menor que o mínimo.';
  if (!erros.retiradaMax && !erros.retiradaMin && retiradaMax < retiradaMin) erros.retiradaMax = 'O máximo da retirada não pode ser menor que o mínimo.';

  const atendeSalao = !!entrada.atendeSalao, atendeRetirada = !!entrada.atendeRetirada, atendeDelivery = !!entrada.atendeDelivery;
  if (!atendeSalao && !atendeRetirada && !atendeDelivery) erros.servicos = 'Marque pelo menos um serviço: salão, retirada ou delivery.';

  /* Faixas por dia: "HH:MM" de 00:00 a 23:59; fim menor que início = passa da meia-noite. */
  const semana: Semana = {};
  for (let dia = 0; dia < 7; dia++) {
    const faixas = entrada.semana?.[dia] || entrada.semana?.[String(dia)] || [];
    semana[String(dia)] = faixas.map((f, i) => {
      const ini = txt(f?.[0]), fim = txt(f?.[1]);
      if (!HORA.test(ini) || !HORA.test(fim)) erros[`semana.${dia}.${i}`] = 'Horário inválido: use HH:MM, de 00:00 a 23:59.';
      else if (ini === fim) erros[`semana.${dia}.${i}`] = 'O horário de abrir e o de fechar não podem ser iguais.';
      return [ini, fim] as [string, string];
    });
  }

  if (Object.keys(erros).length) return { ok: false, erros };

  const loja: Loja = {
    nome,
    tagline: txt(entrada.tagline),
    endereco: txt(entrada.endereco),
    telefone: txt(entrada.telefone),
    whatsapp,
    instagram,
    atendeSalao, atendeRetirada, atendeDelivery,
    cidades: txt(entrada.cidades),
    pedidoMinimo, taxaServico,
    entregaMin, entregaMax, retiradaMin, retiradaMax,
    fuso: txt(entrada.fuso) || 'America/Sao_Paulo',
    semana,
  };
  if (txt(entrada.logoId)) loja.logoId = txt(entrada.logoId);
  return { ok: true, loja };
}

/** Converte a loja já validada para as linhas das tabelas `loja` e `horarios`. */
export function lojaParaBanco(l: Loja): { loja: LojaDB; horarios: (HorarioDB & { posicao: number })[] } {
  const loja: LojaDB = {
    nome: l.nome,
    tagline: l.tagline ?? '',
    endereco: l.endereco ?? '',
    telefone: l.telefone ?? '',
    whatsapp: l.whatsapp ?? '',
    instagram: l.instagram ?? '',
    logo_id: l.logoId ?? null,
    atende_salao: !!l.atendeSalao,
    atende_retirada: !!l.atendeRetirada,
    atende_delivery: !!l.atendeDelivery,
    cidades: l.cidades ?? '',
    pedido_minimo: l.pedidoMinimo,
    taxa_servico: l.taxaServico,
    entrega_min: l.entregaMin ?? 0,
    entrega_max: l.entregaMax ?? 0,
    retirada_min: l.retiradaMin ?? 0,
    retirada_max: l.retiradaMax ?? 0,
    fuso: l.fuso || 'America/Sao_Paulo',
  };
  const horarios: (HorarioDB & { posicao: number })[] = [];
  for (let dia = 0; dia < 7; dia++) {
    (l.semana[dia] || l.semana[String(dia)] || []).forEach(([inicio, fim], posicao) => horarios.push({ dia, posicao, inicio, fim }));
  }
  return { loja, horarios };
}
