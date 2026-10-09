'use client';

/* T19 — porte literal do LojaAdmin do HTML original.
   Diferenças em relação ao original:
   - valida antes de gravar (validarLoja) e mostra o erro em cada campo;
   - grava pelo servidor (salvarLoja) e avisa "Salvo" quando termina;
   - a troca do logotipo vem junto com o envio de fotos (T22). */
import { useState, useTransition } from 'react';
import type { Loja } from '@/types/cardapio';
import { NOMES_DIA } from '@/lib/hours';
import { validarLoja, type ErrosLoja } from '@/lib/validarLoja';
import { salvarLoja } from '@/app/admin/loja/acoes';
import { Erro, Field, MiniBtn, Num, Toggle, Txt, inputCls } from './campos';

export function LojaAdmin({ cfg }: { cfg: Loja }) {
  const [d, setD] = useState<Loja>(() => JSON.parse(JSON.stringify(cfg)));
  const [erros, setErros] = useState<ErrosLoja>({});
  const [aviso, setAviso] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);
  const [salvando, iniciar] = useTransition();

  const set = <K extends keyof Loja>(k: K, v: Loja[K]) => { setD((x) => ({ ...x, [k]: v })); setAviso(null); };

  const faixasDe = (dia: number) => d.semana[dia] || d.semana[String(dia)] || [];
  const setSemana = (dia: number, faixas: [string, string][]) => set('semana', { ...d.semana, [dia]: faixas });
  const setFaixa = (dia: number, i: number, campo: 0 | 1, valor: string) =>
    setSemana(dia, faixasDe(dia).map((f, j) => (j === i ? (campo === 0 ? [valor, f[1]] : [f[0], valor]) : f)));
  const addFaixa = (dia: number) => setSemana(dia, [...faixasDe(dia), ['18:00', '23:00']]);
  const delFaixa = (dia: number, i: number) => setSemana(dia, faixasDe(dia).filter((_, j) => j !== i));

  const onSave = () => {
    const r = validarLoja(d);
    if (!r.ok) {
      setErros(r.erros);
      setAviso({ tom: 'erro', texto: 'Corrija os campos marcados em vermelho. Nada foi salvo.' });
      return;
    }
    setErros({});
    iniciar(async () => {
      const resp = await salvarLoja(r.loja);
      if (resp.ok) {
        setD(JSON.parse(JSON.stringify(resp.loja)));
        setAviso({ tom: 'ok', texto: 'Loja salva. O site já mostra os dados novos.' });
      } else {
        setErros(resp.erros || {});
        setAviso({ tom: 'erro', texto: resp.erro || 'Não foi possível salvar.' });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome da loja" erro={erros.nome}><Txt value={d.nome} onChange={(v) => set('nome', v)} /></Field>
        <Field label="Linha de apoio"><Txt value={d.tagline} onChange={(v) => set('tagline', v)} /></Field>
        <Field label="Endereço" className="sm:col-span-2">
          <Txt value={d.endereco} onChange={(v) => set('endereco', v)} placeholder="Rua, número — bairro, cidade - UF" />
        </Field>
        <Field label="Telefone mostrado" hint="como o cliente lê">
          <Txt value={d.telefone} onChange={(v) => set('telefone', v)} placeholder="(27) 99999-9999" />
        </Field>
        <Field label="WhatsApp" hint="só números, com 55 e DDD — é o que abre o chat" erro={erros.whatsapp}>
          <Txt value={d.whatsapp} onChange={(v) => set('whatsapp', v.replace(/\D/g, ''))}
               inputMode="numeric" placeholder="5527999999999" />
        </Field>
        <Field label="Instagram" className="sm:col-span-2" hint="endereço completo do perfil" erro={erros.instagram}>
          <Txt value={d.instagram} onChange={(v) => set('instagram', v)} placeholder="https://www.instagram.com/…" />
        </Field>
        <Field label="Pedido mínimo" erro={erros.pedidoMinimo}><Num value={d.pedidoMinimo} onChange={(v) => set('pedidoMinimo', v)} /></Field>
        <Field label="Taxa de serviço" erro={erros.taxaServico}><Num value={d.taxaServico} onChange={(v) => set('taxaServico', v)} /></Field>
        <Field label="Entrega — mínimo (min)" erro={erros.entregaMin}><Num step="1" value={d.entregaMin} onChange={(v) => set('entregaMin', v)} /></Field>
        <Field label="Entrega — máximo (min)" erro={erros.entregaMax}><Num step="1" value={d.entregaMax} onChange={(v) => set('entregaMax', v)} /></Field>
        <Field label="Retirada — mínimo (min)" erro={erros.retiradaMin}><Num step="1" value={d.retiradaMin} onChange={(v) => set('retiradaMin', v)} /></Field>
        <Field label="Retirada — máximo (min)" erro={erros.retiradaMax}><Num step="1" value={d.retiradaMax} onChange={(v) => set('retiradaMax', v)} /></Field>
      </div>

      <div className="rounded-[var(--r-sm)] border border-line bg-bg p-3">
        <p className="font-cond text-[11px] uppercase tracking-[.16em] text-muted">Logotipo</p>
        <p className="mt-0.5 text-[11px] text-muted/70">
          Aparece no cabeçalho no lugar do nome. A troca do logotipo chega junto com o envio de fotos; até lá, fica o atual.
        </p>
      </div>

      <div className="rounded-[var(--r-sm)] border border-line bg-bg p-3">
        <p className="font-cond text-[11px] uppercase tracking-[.16em] text-muted">Serviços</p>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
          <Toggle checked={d.atendeSalao} onChange={(v) => set('atendeSalao', v)} label="Salão" />
          <Toggle checked={d.atendeRetirada} onChange={(v) => set('atendeRetirada', v)} label="Retirada no local" />
          <Toggle checked={d.atendeDelivery} onChange={(v) => set('atendeDelivery', v)} label="Delivery" />
        </div>
        <Erro>{erros.servicos}</Erro>
        {d.atendeDelivery && (
          <div className="mt-3">
            <Field label="Cidades atendidas" hint="texto mostrado ao cliente">
              <Txt value={d.cidades} onChange={(v) => set('cidades', v)} placeholder="Cariacica, Vila Velha e Vitória" />
            </Field>
          </div>
        )}
      </div>

      <div>
        <p className="font-cond text-[11px] uppercase tracking-[.16em] text-muted">
          Horários — fuso {d.fuso}
        </p>
        <div className="mt-2 space-y-2">
          {NOMES_DIA.map((nome, dia) => {
            const faixas = faixasDe(dia);
            return (
              <div key={dia} className="rounded-[var(--r-sm)] border border-line bg-bg p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-cond text-sm uppercase tracking-wider text-ink">{nome}</span>
                  <div className="flex items-center gap-2">
                    {faixas.length === 0 && <span className="text-xs text-muted">fechado</span>}
                    <MiniBtn tone="accent" onClick={() => addFaixa(dia)}>+ Faixa</MiniBtn>
                  </div>
                </div>
                {faixas.map((f, i) => (
                  <div key={i}>
                    <div className="mt-2 flex items-center gap-2">
                      <input type="time" value={f[0]} onChange={(e) => setFaixa(dia, i, 0, e.target.value)}
                             aria-label={`${nome}, faixa ${i + 1}: abre`} className={`${inputCls} tabular-nums`} />
                      <span className="text-muted">até</span>
                      <input type="time" value={f[1]} onChange={(e) => setFaixa(dia, i, 1, e.target.value)}
                             aria-label={`${nome}, faixa ${i + 1}: fecha`} className={`${inputCls} tabular-nums`} />
                      <MiniBtn tone="danger" title={`Apagar faixa ${i + 1} de ${nome}`} onClick={() => delFaixa(dia, i)}>×</MiniBtn>
                    </div>
                    <Erro>{erros[`semana.${dia}.${i}`]}</Erro>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <MiniBtn tone="accent" onClick={onSave} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar loja'}</MiniBtn>
        {aviso && (
          <p role="status" className={`text-sm ${aviso.tom === 'ok' ? 'text-ok' : 'text-closed'}`}>{aviso.texto}</p>
        )}
      </div>
    </div>
  );
}
