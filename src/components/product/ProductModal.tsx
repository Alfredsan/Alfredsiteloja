'use client';

/* Modal do produto da v5 nova (ProductModal, linhas 2290-2760), porte literal.
   - Trocas do porte: tipos, funções de src/lib (linePrice, isValid, groupError, alternarOpcao, formaDoGrupo,
     capaDoSabor, nomeEspecifico, tituloDoGrupo), Foto, Stepper, ValorAnimado, fotoUrl e brl do projeto.
   - Favorito (Onda 1): coração ao lado do título, local por dispositivo (sem
     login). A chave é a mesma do card: produto ou produto:sabor inicial.
   - Movimento reduzido: <MotionConfig reducedMotion="user"> (a v5 faz o mesmo na raiz) tira as molas e os giros;
     o resto é CSS (transitions zeradas no globals.css) e o scroll até o grupo que falta fica sem 'smooth'.
     Não há useReducedMotion no render: o modal só abre no navegador, e o HTML do servidor não tem o que divergir. */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import type { Product, Selecao, LinhaCarrinho } from '@/types/cardapio';
import { Foto } from './Foto';
import { Marcador } from './Marcador';
import { CarrosselSabores } from './CarrosselSabores';
import { Stepper } from '@/components/ui/Stepper';
import { Icone } from '@/components/cart/Icone';
import { ValorAnimado } from '@/components/cart/ValorAnimado';
import { fotoUrl } from '@/lib/fotos';
import { brl } from '@/lib/format';
import { formaDoGrupo, capaDoSabor, nomeEspecifico, tituloDoGrupo } from '@/lib/modal';
import { linePrice, isValid, groupError, alternarOpcao } from '@/lib/pricing';
import { travarRolagem } from '@/lib/rolagem';
import { alternarFavorito, chaveFavorito, useFavoritos } from '@/lib/local/favoritos';
import { Coracao } from '@/components/favorites/Coracao';

/* Molas copiadas da v5 (MOLA, MOLA_MACIA, entrada da caixa e da foto). */
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const MOLA_MACIA = { type: 'spring', stiffness: 220, damping: 28 } as const;

interface ProductModalProps {
  product: Product;
  inicial?: Selecao | null;
  onClose: () => void;
  onAdd: (linha: LinhaCarrinho) => void;
}

export function ProductModal({ product, inicial, onClose, onAdd }: ProductModalProps) {
  const [sel, setSel] = useState<Selecao>(() => {
    const base: Selecao = {};
    if (inicial) Object.keys(inicial).forEach((k) => { base[k] = [...inicial[k]]; });
    return base;
  });
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  /* Bebida (garrafa/lata): modal enxuto, sem observação, com o total em destaque. */
  const soBebida = product.art === 'bottle' || product.art === 'can';
  const [touched, setTouched] = useState(false);
  /* Sem barra de rolagem, nada avisa que a lista continua: o véu embaixo faz
     esse papel e some quando não há mais nada para rolar. */
  const [noFim, setNoFim] = useState(true);

  const caixaRef = useRef<HTMLDivElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);

  /* ── FAVORITO (local por dispositivo) ── a chave é a mesma do card: produto, ou produto:sabor. */
  const chaveFav = chaveFavorito(product, inicial);
  const { itens: favoritos } = useFavoritos();
  const favoritado = Boolean(favoritos[chaveFav]);
  const [erroFav, setErroFav] = useState('');
  const alternarFavoritoModal = () => {
    setErroFav('');
    const r = alternarFavorito(chaveFav);
    if (!r.gravou) setErroFav('Não deu para salvar agora.');
  };

  const medirFim = (el: HTMLDivElement | null) => {
    if (!el) return;
    setNoFim(el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
  };

  /* Título do topo acompanha a seção: vale a última cujo topo já chegou ao
     alto da lista. Antes da primeira (foto e nome na tela), volta o produto. */
  const [secaoAtual, setSecaoAtual] = useState('');
  const medirSecao = (el: HTMLDivElement) => {
    const topo = el.getBoundingClientRect().top;
    let atual = '';
    el.querySelectorAll('[data-secao]').forEach((s) => {
      if (s.getBoundingClientRect().top - topo <= 4) atual = s.getAttribute('data-secao') || '';
    });
    setSecaoAtual((a) => (a === atual ? a : atual));
  };

  const onRolar = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    medirSecao(el);
    medirFim(el);
  };

  /* A altura da lista muda com o teclado do celular, então o véu é remedido a cada mudança de tamanho. */
  useEffect(() => {
    const el = listaRef.current;
    if (!el) return;
    medirFim(el);
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => medirFim(el));
    obs.observe(el);
    return () => obs.disconnect();
  }, [product.id]);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement;
    const foco = () => Array.from(
      caixaRef.current ? caixaRef.current.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')
        : []
    ).filter((el) => (el as HTMLElement).offsetParent !== null || el === document.activeElement) as HTMLElement[];

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab') return;
      const alvos = foco();
      if (!alvos.length) return;
      const primeiro = alvos[0], ultimo = alvos[alvos.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    };

    document.addEventListener('keydown', onKey);
    const destravar = travarRolagem();
    if (caixaRef.current) caixaRef.current.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      destravar();
      if (anterior && anterior.focus) anterior.focus();
    };
  }, [onClose]);

  const unit = linePrice(product, sel);
  const ok = isValid(product, sel);
  const groups = product.groups || [];

  const confirm = () => {
    setTouched(true);
    if (!ok) {
      const bad = groups.find((g) => groupError(g, sel[g.id] || []));
      const el = bad && document.getElementById(`grp-${bad.id}`);
      if (el) {
        const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth', block: 'center' });
      }
      return;
    }
    onAdd({
      productId: product.id, title: product.title, art: product.art,
      imageId: product.imageId || '',
      qty, unitPrice: unit, note,
      choices: groups.flatMap((g) => {
        const escolhidas = (sel[g.id] || [])
          .map((id) => g.options.find((x) => x.id === id))
          .filter((o): o is NonNullable<typeof o> => Boolean(o));
        const n = escolhidas.length;
        return escolhidas.map((o) => ({
          groupId: g.id, groupTitle: g.title, optionId: o.id,
          title: o.title, price: o.price,
          fraction: g.fractional && n > 1 ? `1/${n} ${o.title}` : null,
        }));
      }),
    });
    onClose();
  };

  /* Quantos grupos obrigatórios já estão resolvidos — vira a barrinha acima do total. */
  const obrigatorios = groups.filter((g) => g.min > 0);
  const resolvidos = obrigatorios.filter((g) => !groupError(g, sel[g.id] || [])).length;
  const pendente = groups.find((g) => groupError(g, sel[g.id] || []));

  /* A foto grande mostra o sabor escolhido (a pizza recortada), como na referência;
     sem sabor com foto, fica a foto do produto. */
  const capa = capaDoSabor(product, sel);
  /* Título específico: o nome do(s) sabor(es) escolhido(s), sem o número do cardápio. */
  const nomeDoModal = nomeEspecifico(product, sel);

  return (
    <MotionConfig reducedMotion="user">
    <motion.div role="dialog" aria-modal="true" aria-labelledby={`titulo-${product.id}`}
         onMouseDown={(e) => e.target === e.currentTarget && onClose()}
         initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}
         className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[2px] sm:items-center sm:p-4">
      <motion.div ref={caixaRef} tabIndex={-1}
           initial={{ y: 60, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }}
           exit={{ y: 40, opacity: 0, scale: 0.98, transition: { duration: 0.18 } }}
           transition={{ type: 'spring', stiffness: 340, damping: 32 }}
           className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-line bg-bg shadow-card focus:outline-none sm:rounded-t-[32px] sm:rounded-b-[var(--r-lg)]">

        {/* ── BARRA DE CIMA: altura fixa, não rola e não muda de tamanho.
            touch-none: arrastar aqui não rola nada, nem o modal nem a página. ── */}
        <div className="relative shrink-0 touch-none border-b border-line bg-bg">
          <div className="flex h-14 items-center gap-3 py-2 pl-5 pr-16">
            <div className="relative h-6 min-w-0 flex-1 overflow-hidden" aria-live="polite">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.p key={secaoAtual || 'produto'}
                          initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }}
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                          className={`absolute inset-x-0 top-0 truncate uppercase leading-6 ${
                            secaoAtual
                              ? 'font-display text-base tracking-wide text-ink'
                              : 'font-cond text-[11px] tracking-[.22em] text-accent'}`}>
                  {secaoAtual || product.title}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>

          {/* text-sm leading-normal: na v5 o ✕ herda o font: 14px do invólucro do Artifact (PEN-21). */}
          <motion.button type="button" onClick={onClose} aria-label="Fechar"
                         whileHover={{ rotate: 90 }} whileTap={{ scale: 0.9 }} transition={MOLA}
                         className="absolute right-2 top-1.5 z-10 grid h-11 w-11 place-items-center rounded-pill border border-line bg-bg/70 text-sm leading-normal text-muted backdrop-blur hover:text-ink">✕</motion.button>

        </div>

        {/* scroll-pt-16: quando o carrinho pula até um grupo, a linha não para
            escondida atrás do cabeçalho grudado. */}
        <div ref={listaRef} onScroll={onRolar}
             className="sem-barra min-h-0 flex-1 scroll-pt-16 overflow-y-auto overscroll-contain">
          {/* Foto e nome rolam junto com as opções. */}
          <div ref={heroRef} className="relative overflow-hidden">
            <div aria-hidden="true" className="ember-field pointer-events-none absolute inset-0 opacity-70" />
            <div className={`foto-modal relative overflow-hidden ${capa.imageId ? (capa.semFundo ? 'h-56 px-10 pt-4 sm:h-64' : 'h-48 sm:h-56') : 'h-[176px]'}`} aria-hidden="true">
              {capa.semFundo && <div className="absolute left-1/2 top-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/10 blur-2xl" />}
              <motion.div key={capa.imageId || 'arte'}
                          initial={{ scale: 0.85, rotate: -25, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 180, damping: 20, delay: 0.05 }}
                          className={capa.imageId ? 'relative h-full' : 'grid h-full place-items-center pt-3'}>
                <Foto item={capa} size={136} />
              </motion.div>
              {capa.imageId && !capa.semFundo && <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-bg to-transparent" />}
            </div>
            <div className="relative px-5 pb-2 pt-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 id={`titulo-${product.id}`} className="text-[22px] font-bold leading-tight text-ink">{nomeDoModal}</h2>
                </div>
                <motion.button type="button" onClick={alternarFavoritoModal}
                               aria-pressed={favoritado}
                               aria-label={favoritado ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
                               whileTap={{ scale: 0.8 }} transition={MOLA}
                               className={`grid h-11 w-11 shrink-0 place-items-center rounded-pill border transition-colors ${
                                 favoritado ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line bg-surface text-muted hover:text-accent'}`}>
                  <motion.span key={favoritado ? 'on' : 'off'} initial={{ scale: favoritado ? 0.4 : 1 }} animate={{ scale: 1 }}
                               transition={{ type: 'spring', stiffness: 500, damping: 14 }}>
                    <Coracao cheio={favoritado} />
                  </motion.span>
                </motion.button>
              </div>
              <p role="status" aria-live="polite" className={`text-right text-[11px] ${erroFav ? 'mt-1 text-closed' : 'sr-only'}`}>
                {erroFav || (favoritado ? 'Salvo nos favoritos' : '')}
              </p>
            </div>
          </div>

          {groups.map((g) => {
            const chosen = sel[g.id] || [];
            const err = groupError(g, chosen);
            const showErr = touched && err;
            const pronto = !err && chosen.length > 0;
            const unico = g.max === 1;
            const forma = formaDoGrupo(g);
            /* Tamanhos, sabores e adicionais: cabeçalho enxuto, só o título (o erro aparece se faltar). */
            const enxuto = forma === 'caixas' || forma === 'linhas' || g.fractional;
            const tituloGrupo = tituloDoGrupo(g);
            const escolher = (id: string) => { setTouched(true); setSel((prev) => alternarOpcao(prev, g, id)); };
            return (
              <section key={g.id} id={`grp-${g.id}`} data-secao={tituloGrupo} aria-labelledby={`grp-t-${g.id}`} className="pb-3">
                {/* Título do grupo: nome forte + regra discreta, como "Add Extra (optional)" */}
                <div className="flex items-end justify-between gap-3 px-5 pb-2.5 pt-4">
                  <div className="min-w-0">
                    <h3 id={`grp-t-${g.id}`} className="text-[15px] font-bold leading-tight text-ink">
                      {tituloGrupo}
                      {!enxuto && <>{' '}<span className="font-normal text-muted">({g.min > 0 ? 'obrigatório' : 'opcional'})</span></>}
                    </h3>
                    {/* Tamanhos (caixas lado a lado): só o título, sem regra nem contador. */}
                    {!enxuto && <p className="mt-0.5 text-[11px] text-muted">
                      {unico ? 'Escolha 1' : `Até ${g.max}`}
                      {g.priceModel === 'max' && ' · vale o sabor mais caro'}
                      {g.priceModel === 'avg' && ' · média dos sabores'}
                    </p>}
                  </div>
                  {(!enxuto || showErr) && <motion.span key={showErr ? 'e' : pronto ? 'p' : 'n'}
                               initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={MOLA}
                               role={showErr ? 'alert' : undefined}
                               className={`inline-flex shrink-0 items-center gap-1 rounded-pill px-2.5 py-1 text-[11px] font-semibold ${
                                 showErr ? 'bg-closed/20 text-closed' : pronto ? 'bg-ok/15 text-ok' : 'bg-surface2 text-muted'}`}>
                    {pronto && !showErr && <Icone nome="check" size={12} />}
                    {showErr ? err : `${chosen.length}/${g.max}`}
                  </motion.span>}
                </div>

                {/* ── TAMANHOS: caixas lado a lado ── */}
                {forma === 'caixas' && (
                  <div role={unico ? 'radiogroup' : 'group'} aria-labelledby={`grp-t-${g.id}`}
                       className="grid gap-2.5 px-4 pt-1"
                       style={{ gridTemplateColumns: `repeat(${g.options.length}, minmax(0, 1fr))` }}>
                    {g.options.map((o) => {
                      const on = chosen.includes(o.id);
                      const dis = o.soldOut || (!on && !unico && chosen.length >= g.max);
                      const [nome, detalhe] = String(o.title).split(/\s+[—–-]\s+/);
                      return (
                        <label key={o.id}
                               className={`relative flex min-h-[112px] flex-col items-center justify-center gap-1 rounded-[16px] border-2 px-1.5 py-3 text-center transition-[border-color,background-color,transform] duration-200 ${
                                 on ? 'border-accent bg-accent/10' : 'border-[rgb(var(--c-field))] bg-surface'} ${
                                 dis ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:border-muted/60 active:scale-[.97]'}`}>
                          <input type={unico ? 'radio' : 'checkbox'} name={`grp-input-${g.id}`}
                                 id={`opt-${g.id}-${o.id}`} checked={on} disabled={dis}
                                 onChange={() => escolher(o.id)} className="peer sr-only" />
                          <Marcador on={on} redondo={unico} />
                          <span className={`mt-1.5 text-[13px] font-semibold leading-tight ${on ? 'text-accent' : 'text-ink'}`}>{nome}</span>
                          {detalhe && <span className="text-[10.5px] leading-tight text-muted">{detalhe}</span>}
                          {o.description && <span className="text-[10.5px] leading-tight text-muted">{o.description}</span>}
                          {Number(o.price) > 0 && (
                            <span className="mt-1 text-[15px] font-bold tabular-nums text-ink">{brl(o.price)}</span>
                          )}
                          {o.soldOut && <span className="text-[10px] text-closed">esgotado</span>}
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* ── SABORES: carrossel horizontal ── */}
                {forma === 'lista' && (
                  <CarrosselSabores grupo={g} escolhidos={chosen} unico={unico} art={product.art}
                                    onEscolher={(o) => escolher(o.id)} />
                )}

                {/* ── ADICIONAIS: linhas horizontais — nome, preço e caixinha ── */}
                {forma === 'linhas' && (
                  <ul className="mx-4 mt-1 divide-y divide-line overflow-hidden rounded-[16px] bg-surface" role="list">
                    {g.options.map((o) => {
                      const on = chosen.includes(o.id);
                      const dis = o.soldOut || (!on && chosen.length >= g.max && !unico);
                      return (
                        <li key={o.id}>
                          <label className={`flex items-center gap-3 px-3.5 py-3 transition-colors ${
                            dis ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:bg-surface2/60'}`}>
                            <input type={unico ? 'radio' : 'checkbox'} name={`grp-input-${g.id}`}
                                   id={`opt-${g.id}-${o.id}`} checked={on} disabled={dis}
                                   onChange={() => escolher(o.id)} className="peer sr-only" />
                            {o.imageId && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={fotoUrl(o.imageId)} alt="" loading="lazy"
                                   className={`h-9 w-9 shrink-0 rounded-[10px] ${o.semFundo ? 'object-contain' : 'object-cover'}`} />
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-ink">{o.title}</span>
                              {o.description && <span className="block truncate text-[11px] text-muted">{o.description}</span>}
                            </span>
                            {Number(o.price) > 0 && (
                              <span className={`shrink-0 text-[13px] tabular-nums ${on ? 'font-bold text-accent' : 'text-muted'}`}>
                                + {brl(o.price)}
                              </span>
                            )}
                            <Marcador on={on} redondo={unico} />
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}

          {!soBebida && <div data-secao="Observação" className="px-5 pb-5 pt-4">
            <label htmlFor="obs" className="text-[15px] font-bold text-ink">Observação <span className="font-normal text-muted">(opcional)</span></label>
            <p className="mt-0.5 text-xs text-muted">Sem cebola, borda fina, ponto da massa…</p>
            <textarea id="obs" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Escreva aqui"
                      className="mt-2.5 w-full resize-none rounded-[12px] border border-[rgb(var(--c-field))] bg-surface p-3.5 text-sm text-ink placeholder:text-muted/70 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30" />
          </div>}

          {/* Véu grudado no rodapé da lista: mostra que ainda há sabor abaixo.
              -mt-12 tira a altura dele da conta, então não empurra nada.     */}
          <div aria-hidden="true"
               className={`pointer-events-none sticky bottom-0 -mt-12 h-12 bg-gradient-to-t from-bg via-bg/80 to-transparent transition-opacity duration-200 ${
                 noFim ? 'opacity-0' : 'opacity-100'}`} />
        </div>

        {/* ── RODAPÉ FIXO: quantidade + total, e o botão de finalizar em destaque ── */}
        <div className="shrink-0 border-t border-line bg-bg px-4 pt-3"
             style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
          {/* Barra dos obrigatórios: logo acima da linha do total */}
          {obrigatorios.length > 0 && (
            <div className="mb-3" role="progressbar" aria-label="Escolhas obrigatórias"
                 aria-valuemin={0} aria-valuemax={obrigatorios.length} aria-valuenow={resolvidos}>
              <div className="h-1 overflow-hidden rounded-pill bg-surface2">
                <motion.div initial={false} animate={{ scaleX: obrigatorios.length ? resolvidos / obrigatorios.length : 1 }}
                            transition={MOLA_MACIA}
                            className={`h-full origin-left rounded-pill ${resolvidos === obrigatorios.length ? 'bg-ok' : 'bg-gradient-to-r from-hot2 to-accent'}`} />
              </div>
            </div>
          )}
          <div className="mb-3 flex items-center justify-between gap-3">
            <Stepper qty={qty} onChange={setQty} small />
            <div className="text-right">
              <p className={`uppercase text-muted ${soBebida ? 'text-xs font-semibold tracking-[.2em]' : 'text-[10px] tracking-[.18em]'}`}>Total</p>
              <p className={`font-bold tabular-nums text-accent ${soBebida ? 'text-3xl leading-tight' : 'text-xl'}`}><ValorAnimado valor={unit * qty} /></p>
            </div>
          </div>
          <motion.button type="button" onClick={confirm} aria-disabled={!ok}
                  whileTap={ok ? { scale: 0.97 } : { x: [0, -6, 6, -4, 4, 0] }}
                  transition={ok ? MOLA : { duration: 0.35 }}
                  className={`relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-[16px] px-5 py-4 font-display text-[15px] uppercase tracking-[.12em] transition-colors ${
                    ok ? 'brilho-botao bg-accent text-bg shadow-card' : 'bg-surface2 text-muted'}`}>
            {ok ? <><Icone nome="check" size={16} /> Adicionar ao pedido</> : `Escolha: ${pendente ? pendente.title.toLowerCase() : ''}`}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
    </MotionConfig>
  );
}
