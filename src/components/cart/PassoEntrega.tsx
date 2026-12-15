'use client';

/* Passo 1 do carrinho (Entrega/Retirada): modo, nome, bairro e endereço.
   Extraído do CartDrawer sem mudar o visual nem o comportamento. */
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import type { Bairro, Loja } from '@/types/cardapio';
import { brl } from '@/lib/format';
import { Icone } from './Icone';
import { SeletorBairro } from './SeletorBairro';
import { CampoErro } from './CampoErro';
import { campoCls } from './estilos';

const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface PassoEntregaProps {
  loja: Loja;
  modo: 'delivery' | 'retirada';
  onChangeModo: (modo: 'delivery' | 'retirada') => void;
  nome: string;
  setNome: (v: string) => void;
  endereco: string;
  setEndereco: (v: string) => void;
  bairro: string;
  setBairro: (v: string) => void;
  regiao: Bairro | undefined;
  porCidade: [string, Bairro[]][];
  onListaAberta: (aberto: boolean) => void;
  parado: boolean;
  tentou: boolean;
  tocados: Record<string, boolean>;
  tocar: (campo: string) => void;
}

export function PassoEntrega({
  loja, modo, onChangeModo, nome, setNome, endereco, setEndereco, bairro, setBairro, regiao,
  porCidade, onListaAberta, parado, tentou, tocados, tocar,
}: PassoEntregaProps) {
  const erros = {
    nome: !nome.trim() ? 'Diga como devemos chamar você.' : '',
    bairro: modo === 'delivery' && !bairro ? 'Escolha o bairro da entrega.' : '',
    endereco: modo === 'delivery' && !endereco.trim() ? 'Informe rua, número e complemento.' : '',
  };
  const mostraErro = (k: keyof typeof erros) => ((tentou || tocados[k]) && erros[k]) || '';

  return (
    <div className="space-y-6 p-5 text-sm leading-normal">
      <fieldset>
        <legend className="font-display text-sm uppercase tracking-wider text-ink">Como você quer receber</legend>
        <LayoutGroup id="modo">
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {([['delivery', 'Entrega', `${loja.entregaMin || 30}–${loja.entregaMax || 60} min`, 'moto'],
              ['retirada', 'Retirada', `até ${loja.retiradaMax || 30} min`, 'loja']] as const).map(([id, t, s, ic]) => (
              <label key={id} className={`relative cursor-pointer rounded-[var(--r-md)] border p-4 transition-colors ${
                modo === id ? 'border-accent' : 'border-[rgb(var(--c-field))] bg-surface hover:border-muted/60'}`}>
                {modo === id && (
                  <motion.span layoutId="modo-fundo" aria-hidden="true" transition={parado ? { duration: 0 } : MOLA}
                               className="absolute inset-0 rounded-[var(--r-md)] bg-accent/10" />
                )}
                <input type="radio" name="modo" id={`modo-${id}`} value={id}
                       checked={modo === id} onChange={() => onChangeModo(id)} className="sr-only" />
                <span className="relative flex items-center justify-between">
                  <span className={`grid h-10 w-10 place-items-center rounded-[12px] ${modo === id ? 'bg-accent text-bg' : 'bg-surface2 text-accent'}`}>
                    <Icone nome={ic} />
                  </span>
                  <span className={`grid h-5 w-5 place-items-center rounded-pill border-2 ${modo === id ? 'border-accent bg-accent text-bg' : 'border-line'}`}>
                    {modo === id && <Icone nome="check" size={12} />}
                  </span>
                </span>
                <span className="relative mt-3 block font-display text-base uppercase text-ink">{t}</span>
                <span className="relative mt-0.5 block text-xs text-muted">{s}</span>
              </label>
            ))}
          </div>
        </LayoutGroup>
      </fieldset>

      <div>
        <label htmlFor="nome" className="font-display text-sm uppercase tracking-wider text-ink">Seu nome</label>
        <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} onBlur={() => tocar('nome')}
               autoComplete="name" placeholder="Como devemos chamar você"
               aria-invalid={Boolean(mostraErro('nome'))} aria-describedby="erro-nome"
               className={campoCls(mostraErro('nome'))} />
        <CampoErro id="erro-nome" texto={mostraErro('nome')} parado={parado} />
      </div>

      <AnimatePresence initial={false}>
        {modo === 'delivery' && (
          <motion.div key="entrega" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }} transition={parado ? { duration: 0 } : { duration: 0.25, ease: EASE }}
                      className="space-y-6">
            <div onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) tocar('bairro'); }}>
              <label htmlFor="bairro" className="font-display text-sm uppercase tracking-wider text-ink">Bairro</label>
              <p className="mt-0.5 text-xs text-muted">A taxa é por bairro cadastrado, não por distância.</p>
              <SeletorBairro id="bairro" value={bairro} onChange={setBairro} grupos={porCidade} onAberto={onListaAberta} parado={parado} />
              <CampoErro id="erro-bairro" texto={mostraErro('bairro')} parado={parado} />
              <AnimatePresence>
                {regiao && (
                  <motion.p key={regiao.id} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                            transition={parado ? { duration: 0 } : undefined}
                            className="mt-2 inline-flex items-center gap-2 rounded-pill bg-accent/10 px-3 py-1.5 text-xs text-accent">
                    <Icone nome="moto" size={14} /> Entrega em {regiao.nome}: <strong className="tabular-nums">{brl(regiao.taxa)}</strong>
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
            <div>
              <label htmlFor="end" className="font-display text-sm uppercase tracking-wider text-ink">Endereço</label>
              <input id="end" value={endereco} onChange={(e) => setEndereco(e.target.value)} onBlur={() => tocar('endereco')}
                     autoComplete="street-address" placeholder="Rua, número e complemento"
                     aria-invalid={Boolean(mostraErro('endereco'))} aria-describedby="erro-end"
                     className={campoCls(mostraErro('endereco'))} />
              <CampoErro id="erro-end" texto={mostraErro('endereco')} parado={parado} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
