'use client';

/* Passo 1 do carrinho (Entrega/Retirada) — Onda 2: porte da v5 nova com CEP
   (referencia.html 5009–5190). O CEP é o primeiro campo: preenche rua e bairro
   sozinho (ViaCEP → BrasilAPI) e define a taxa. Quem não sabe o CEP escolhe o
   bairro na lista manual. O mapa mostra a rota da loja até o endereço; no modo
   retirada, um botão calcula a rota da localização do aparelho até a loja. */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import type { Bairro, Loja } from '@/types/cardapio';
import { brl } from '@/lib/format';
import { bairroDoCep, formatarCep, soDigitos } from '@/lib/mapa/geo';
import { consultarCep, type EnderecoDoCep } from '@/lib/mapa/cep';
import type { EnderecoEncontrado } from '@/components/mapa/MapaLeaflet';
import { MapaEntrega } from '@/components/mapa/MapaEntrega';
import { MapaRetirada } from '@/components/mapa/MapaRetirada';
import { Icone } from './Icone';
import { SeletorBairro } from './SeletorBairro';
import { CampoErro } from './CampoErro';
import { campoCls } from './estilos';

const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

type TipoCep = 'idle' | 'buscando' | 'ok' | 'fora' | 'naoachou' | 'semBairro' | 'erro';
interface CepEstado { tipo: TipoCep; info: EnderecoDoCep | null }

interface PassoEntregaProps {
  loja: Loja;
  bairros: Bairro[];
  modo: 'delivery' | 'retirada';
  onChangeModo: (modo: 'delivery' | 'retirada') => void;
  nome: string;
  setNome: (v: string) => void;
  cep: string;
  setCep: (v: string) => void;
  endereco: string;
  setEndereco: (v: string) => void;
  numero: string;
  setNumero: (v: string) => void;
  complemento: string;
  setComplemento: (v: string) => void;
  manual: boolean;
  setManual: (v: boolean) => void;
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
  loja, bairros, modo, onChangeModo, nome, setNome, cep, setCep, endereco, setEndereco, numero, setNumero,
  complemento, setComplemento, manual, setManual, bairro, setBairro, regiao, porCidade, onListaAberta,
  parado, tentou, tocados, tocar,
}: PassoEntregaProps) {
  const [cepEstado, setCepEstado] = useState<CepEstado>({ tipo: 'idle', info: null });
  const [rotaStatus, setRotaStatus] = useState('');
  const [rotaSolicitada, setRotaSolicitada] = useState(0);
  const [localizacaoSolicitada, setLocalizacaoSolicitada] = useState(0);
  /* Rua preenchida automaticamente (CEP ou localização): não sobrescreve edição
     da pessoa enquanto ela não apagar ou confirmar (regra da v5). */
  const ruaAutoRef = useRef('');
  const enderecoRef = useRef(endereco);
  enderecoRef.current = endereco;

  const cepDigitos = soDigitos(cep);

  /* Máquina do CEP: buscando -> ok | fora (bairro sem entrega) | naoachou |
     semBairro | erro. Fora de 8 dígitos, volta ao repouso e limpa o bairro
     automático (a v5 só limpa o bairro se a pessoa não está no modo manual). */
  useEffect(() => {
    if (cepDigitos.length !== 8) {
      setCepEstado((e) => (e.tipo === 'idle' ? e : { tipo: 'idle', info: null }));
      if (!manual && bairro) setBairro('');
      return;
    }
    let vivo = true;
    setCepEstado({ tipo: 'buscando', info: null });
    consultarCep(cepDigitos).then((info) => {
      if (!vivo) return;
      if (!info) { setCepEstado({ tipo: 'naoachou', info: null }); if (!manual) setBairro(''); return; }
      if (info.rua) {
        const atual = enderecoRef.current;
        if (!atual.trim() || atual.trim() === ruaAutoRef.current) setEndereco(info.rua);
        ruaAutoRef.current = info.rua;
      }
      if (!info.bairro) { setCepEstado({ tipo: 'semBairro', info }); setManual(true); return; }
      const b = bairroDoCep(bairros, info);
      if (b) { setBairro(b.id); setManual(false); setCepEstado({ tipo: 'ok', info }); }
      else { setBairro(''); setCepEstado({ tipo: 'fora', info }); }
    }).catch(() => { if (vivo) setCepEstado({ tipo: 'erro', info: null }); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cepDigitos, bairros, manual]);

  /* A localização do aparelho preenche o endereço (e volta para o manual quando
     o reverso não traz CEP mas traz bairro reconhecido). */
  const aoEncontrarEndereco = (info: EnderecoEncontrado) => {
    if (info.cep) setCep(formatarCep(info.cep));
    if (info.rua) { setEndereco(info.rua); ruaAutoRef.current = info.rua; }
    if (info.numero) setNumero(info.numero);
    if (!info.cep && info.bairro) {
      const correspondencia = bairroDoCep(bairros, { bairro: info.bairro, cidade: info.cidade });
      if (correspondencia) setBairro(correspondencia.id);
      setManual(true);
    }
  };

  const erros = {
    nome: !nome.trim() ? 'Diga como devemos chamar você.' : '',
    bairro: modo !== 'delivery' || bairro ? ''
      : manual ? 'Escolha o bairro da entrega.'
      : cepDigitos.length < 8 ? 'Informe o CEP da entrega.'
      : cepEstado.tipo === 'buscando' ? 'Aguarde, buscando o CEP…'
      : cepEstado.tipo === 'fora' ? 'Ainda não entregamos neste bairro.'
      : 'Confira o CEP.',
    endereco: modo === 'delivery' && !endereco.trim() ? 'Informe a rua.' : '',
    numero: modo === 'delivery' && !numero.trim() ? 'Informe o número (ou S/N).' : '',
  };
  const mostraErro = (k: keyof typeof erros) => ((tentou || tocados[k]) && erros[k]) || '';
  const cepResolvido = cepDigitos.length === 8 && ['ok', 'fora', 'semBairro'].includes(cepEstado.tipo);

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

      <AnimatePresence initial={false}>
        {modo === 'delivery' && (
          <motion.div key="entrega" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }} transition={parado ? { duration: 0 } : { duration: 0.25, ease: EASE }}
                      className="space-y-6">
            {/* CEP — primeiro campo: acha a rua, o bairro e a taxa sozinho */}
            <div>
              <label htmlFor="cep" className="font-display text-sm uppercase tracking-wider text-ink">CEP</label>
              <p className="mt-0.5 text-xs text-muted">O endereço e a taxa de entrega aparecem sozinhos.</p>
              <div className="relative">
                <input id="cep" value={cep} onChange={(e) => setCep(formatarCep(e.target.value))} onBlur={() => tocar('cep')}
                       inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" maxLength={9}
                       aria-invalid={Boolean(!manual && mostraErro('bairro'))} aria-describedby="erro-cep cep-status"
                       className={`${campoCls(!manual && mostraErro('bairro'))} pr-11 tabular-nums tracking-wider`} />
                {cepEstado.tipo === 'buscando' && (
                  <span aria-hidden="true" className="absolute right-4 top-1/2 mt-1 -translate-y-1/2">
                    <motion.span animate={{ rotate: 360 }} transition={{ duration: 0.8, ease: 'linear', repeat: Infinity }}
                                 className="block h-5 w-5 rounded-full border-2 border-accent border-t-transparent" />
                  </span>
                )}
                {cepEstado.tipo === 'ok' && (
                  <span aria-hidden="true" className="absolute right-3.5 top-1/2 mt-1 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-ok text-white">
                    <Icone nome="check" size={14} />
                  </span>
                )}
              </div>
              <CampoErro id="erro-cep" texto={!manual ? mostraErro('bairro') : ''} parado={parado} />
              <div id="cep-status" aria-live="polite">
                <AnimatePresence mode="wait" initial={false}>
                  {cepEstado.tipo === 'ok' && regiao && (
                    <motion.div key={`ok-${regiao.id}`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                                transition={parado ? { duration: 0 } : undefined}
                                className="mt-2.5 flex items-start gap-2.5 rounded-[var(--r-card)] border border-accent/25 bg-accent/10 p-3">
                      <Icone nome="pino" size={18} className="mt-0.5 shrink-0 text-accent" />
                      <div className="min-w-0 text-xs leading-relaxed text-ink">
                        <p className="font-semibold">{regiao.nome} — {cepEstado.info?.cidade}/{cepEstado.info?.uf}</p>
                        <p className="mt-0.5 text-accent">Entrega: <strong className="tabular-nums">{brl(regiao.taxa)}</strong></p>
                      </div>
                    </motion.div>
                  )}
                  {cepEstado.tipo === 'fora' && (
                    <motion.p key="fora" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                              className="mt-2.5 rounded-[var(--r-card)] border border-line bg-surface2 p-3 text-xs leading-relaxed text-muted">
                      Ainda não entregamos em <strong className="text-ink">{cepEstado.info?.bairro}</strong> ({cepEstado.info?.cidade}).
                      {loja.atendeRetirada !== false && ' Dá para escolher Retirada lá em cima.'}
                    </motion.p>
                  )}
                  {cepEstado.tipo === 'naoachou' && (
                    <motion.p key="nao" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                              className="mt-2 text-xs text-closed">CEP não encontrado. Confira os números.</motion.p>
                  )}
                  {(cepEstado.tipo === 'erro' || cepEstado.tipo === 'semBairro') && (
                    <motion.p key="erro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                              className="mt-2 text-xs text-muted">
                      {cepEstado.tipo === 'erro' ? 'Não deu para consultar o CEP agora.' : 'Este CEP não informa o bairro.'} Escolha o bairro na lista abaixo.
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
              {!cepResolvido && (
                <motion.button type="button" whileTap={parado ? undefined : { scale: 0.97 }} transition={MOLA}
                  onClick={() => { setRotaStatus(''); setLocalizacaoSolicitada((n) => n + 1); }}
                  className="mt-2 inline-flex items-center gap-[6px] rounded-pill border border-line px-3 py-2 font-cond text-xs uppercase tracking-widest text-accent transition-colors hover:border-accent hover:bg-accent/5">
                  <Icone nome="pino" size={15} /> Usar minha localização
                </motion.button>
              )}
              <MapaEntrega
                className="mt-3"
                destino={cepResolvido ? `${cepDigitos}|${endereco.trim()}|${numero.trim()}` : ''}
                localizacaoSolicitada={localizacaoSolicitada}
                bairroDestino={cepEstado.info?.bairro || regiao?.nome || ''}
                cidadeDestino={cepEstado.info?.cidade || regiao?.cidade || ''}
                ufDestino={cepEstado.info?.uf || 'ES'}
                aoAtualizarRota={setRotaStatus}
                aoEncontrarEndereco={aoEncontrarEndereco}
              />
              {rotaStatus && <p role="status" className="mt-2 text-xs text-muted">{rotaStatus}</p>}
              {!manual && cepEstado.tipo !== 'buscando' && (
                <button type="button" onClick={() => setManual(true)}
                        className="mt-2 font-cond text-xs uppercase tracking-widest text-muted underline-offset-4 hover:text-ink hover:underline">
                  Não sei o CEP — escolher bairro
                </button>
              )}
            </div>

            {/* Seleção manual: só quando a pessoa pede ou o CEP não resolve */}
            <AnimatePresence initial={false}>
              {manual && (
                <motion.div key="manual" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }} transition={parado ? { duration: 0 } : { duration: 0.22, ease: EASE }}
                            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) tocar('bairro'); }}>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="bairro" className="font-display text-sm uppercase tracking-wider text-ink">Bairro</label>
                    {cepEstado.tipo !== 'erro' && (
                      <button type="button" onClick={() => { setManual(false); if (cepEstado.tipo !== 'ok') setBairro(''); }}
                              className="font-cond text-xs uppercase tracking-widest text-muted hover:text-ink">Usar o CEP</button>
                    )}
                  </div>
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
                </motion.div>
              )}
            </AnimatePresence>

            <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
              <div className="min-w-0">
                <label htmlFor="end" className="font-display text-sm uppercase tracking-wider text-ink">Rua</label>
                <input id="end" value={endereco} onChange={(e) => setEndereco(e.target.value)} onBlur={() => tocar('endereco')}
                       autoComplete="address-line1" placeholder="Nome da rua"
                       aria-invalid={Boolean(mostraErro('endereco'))} aria-describedby="erro-end"
                       className={campoCls(mostraErro('endereco'))} />
                <CampoErro id="erro-end" texto={mostraErro('endereco')} parado={parado} />
              </div>
              <div className="min-w-0">
                <label htmlFor="num" className="font-display text-sm uppercase tracking-wider text-ink">Número</label>
                <input id="num" value={numero} onChange={(e) => setNumero(e.target.value)} onBlur={() => tocar('numero')}
                       inputMode="text" autoComplete="off" placeholder="Nº"
                       aria-invalid={Boolean(mostraErro('numero'))} aria-describedby="erro-num"
                       className={campoCls(mostraErro('numero'))} />
                <CampoErro id="erro-num" texto={mostraErro('numero')} parado={parado} />
              </div>
            </div>
            <div>
              <label htmlFor="comp" className="font-display text-sm uppercase tracking-wider text-ink">Complemento <span className="font-body text-xs normal-case tracking-normal text-muted">(opcional)</span></label>
              <textarea id="comp" rows={3} value={complemento} onChange={(e) => setComplemento(e.target.value)}
                        autoComplete="address-line2" placeholder="Apto, bloco, ponto de referência, instruções para o entregador…"
                        className={`${campoCls(false)} resize-y`} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div>
        <label htmlFor="nome" className="font-display text-sm uppercase tracking-wider text-ink">Seu nome</label>
        <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} onBlur={() => tocar('nome')}
               autoComplete="name" placeholder="Como devemos chamar você"
               aria-invalid={Boolean(mostraErro('nome'))} aria-describedby="erro-nome"
               className={campoCls(mostraErro('nome'))} />
        <CampoErro id="erro-nome" texto={mostraErro('nome')} parado={parado} />
      </div>

      {/* Retirada: onde fica a loja + botão de rota pela localização do aparelho */}
      {modo === 'retirada' && (
        <div className="rounded-[var(--r-card)] border border-line bg-surface p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-sm uppercase tracking-wider text-ink">Onde retirar</p>
              {loja.endereco && <p className="mt-0.5 text-xs leading-snug text-muted">{loja.endereco}</p>}
            </div>
            <button type="button" onClick={() => { setRotaStatus(''); setRotaSolicitada((n) => n + 1); }}
                    className="shrink-0 rounded-pill border border-accent px-4 py-2 font-cond text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-bg active:scale-95">
              Calcular rota
            </button>
          </div>
          <MapaRetirada className="mt-3" rotaSolicitada={rotaSolicitada} aoAtualizarRota={setRotaStatus} />
          {rotaStatus && <p role="status" className="mt-2 text-xs text-muted">{rotaStatus}</p>}
        </div>
      )}
    </div>
  );
}
