'use client';

/* Modal de feedback/sugestão/reclamação (Onda 1).
   Envia direto para `POST /api/feedback`, que entrega no Telegram da loja.
   Sem login, sem window.claude, sem gravar no navegador. Layout e textos
   seguem a referência validada, com os tokens do tema do Next. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import type { CategoriaFeedback } from '@/lib/feedbackClient';
import { enviarFeedback, FEEDBACK_ERRO_GENERICO, FEEDBACK_MAX, FEEDBACK_MIN } from '@/lib/feedbackClient';
import { travarRolagem } from '@/lib/rolagem';

const CATEGORIAS: { id: CategoriaFeedback; label: string; ativo: string }[] = [
  { id: 'elogio', label: 'Elogio', ativo: 'bg-ok/15 text-ok border-ok/40' },
  { id: 'sugestao', label: 'Sugestão', ativo: 'bg-accent/15 text-accent border-accent/40' },
  { id: 'reclamacao', label: 'Reclamação', ativo: 'bg-closed/15 text-closed border-closed/40' },
];

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const ANEL = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

function IconeMensagem({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.5-4.6A8 8 0 1 1 21 12z" />
    </svg>
  );
}

export function FeedbackModal({ onClose }: { onClose: () => void }) {
  const [categoria, setCategoria] = useState<CategoriaFeedback>('sugestao');
  const [texto, setTexto] = useState('');
  const [anonimo, setAnonimo] = useState(false);
  const [estado, setEstado] = useState<'form' | 'enviando' | 'ok' | 'erro'>('form');
  const [erro, setErro] = useState('');
  const caixaRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const pode = texto.trim().length >= FEEDBACK_MIN && estado !== 'enviando';

  useEffect(() => {
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const destravar = travarRolagem();
    caixaRef.current?.focus({ preventScroll: true });
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      e.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener('keydown', aoTeclar, true);
    return () => {
      window.removeEventListener('keydown', aoTeclar, true);
      destravar();
      anterior?.focus({ preventScroll: true });
    };
  }, []);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!pode) return;
    setEstado('enviando');
    setErro('');
    const r = await enviarFeedback({ categoria, texto, anonimo });
    if (r.ok) setEstado('ok');
    else { setErro(r.erro || FEEDBACK_ERRO_GENERICO); setEstado('erro'); }
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div data-feedback-modal="" role="dialog" aria-modal="true" aria-label="Enviar feedback"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
                  className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm"
                  onMouseDown={(e) => { if (e.target === e.currentTarget) onCloseRef.current(); }}>
        <motion.div ref={caixaRef} tabIndex={-1}
                    initial={{ opacity: 0, y: 18, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 12, scale: 0.98 }} transition={{ duration: 0.26, ease: EASE }}
                    className="w-full max-w-md rounded-[28px] border border-line bg-surface/90 p-5 shadow-card backdrop-blur-xl focus:outline-none">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-pill bg-hot2 text-onhot">
              <IconeMensagem size={18} />
            </span>
            <h2 className="min-w-0 flex-1 font-display text-xl uppercase leading-tight tracking-wide text-ink">Envie seu Feedback</h2>
            <button type="button" onClick={onClose} aria-label="Fechar"
                    className={`grid h-11 w-11 shrink-0 place-items-center rounded-pill border border-line text-muted hover:text-ink ${ANEL}`}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>

          {estado === 'ok' ? (
            <div className="py-8 text-center" role="status">
              <p className="font-display text-lg uppercase text-ink">Mensagem enviada!</p>
              <p className="mx-auto mt-2 max-w-xs text-sm text-muted">Obrigado por ajudar a Chefe Paulista a ficar melhor.</p>
              <button type="button" onClick={onClose}
                      className={`mt-5 rounded-pill bg-accent px-6 py-3 font-display text-sm uppercase tracking-[.1em] text-bg ${ANEL}`}>
                Fechar
              </button>
            </div>
          ) : (
            <form onSubmit={enviar} className="mt-5 space-y-4">
              <div>
                <p id="fb-cat" className="font-display text-sm uppercase tracking-wider text-ink">Tipo de mensagem</p>
                <div role="radiogroup" aria-labelledby="fb-cat" className="mt-2 grid grid-cols-3 gap-2">
                  {CATEGORIAS.map((c) => {
                    const on = categoria === c.id;
                    return (
                      <button key={c.id} type="button" role="radio" aria-checked={on} disabled={estado === 'enviando'}
                              onClick={() => setCategoria(c.id)}
                              className={`rounded-pill border px-2 py-2.5 font-cond text-xs uppercase tracking-widest transition-colors ${ANEL} ${
                                on ? `${c.ativo} font-semibold` : 'border-line bg-bg/40 text-muted hover:text-ink'}`}>
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="fb-texto" className="font-display text-sm uppercase tracking-wider text-ink">Sua mensagem</label>
                <textarea id="fb-texto" rows={6} maxLength={FEEDBACK_MAX} value={texto} disabled={estado === 'enviando'}
                          onChange={(e) => setTexto(e.target.value)}
                          placeholder="Conte o que você achou, o que podemos melhorar ou o que aconteceu no seu pedido…"
                          className="mt-2 w-full resize-y rounded-[16px] border border-[rgb(var(--c-field))] bg-bg/50 p-3.5 text-sm leading-relaxed text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30" />
                <p className="mt-1 text-right text-[11px] tabular-nums text-muted">{texto.length}/{FEEDBACK_MAX}</p>
              </div>

              <button type="button" role="switch" aria-checked={anonimo} disabled={estado === 'enviando'}
                      onClick={() => setAnonimo((v) => !v)}
                      className={`flex min-h-[56px] w-full items-center gap-3 rounded-[16px] border border-line bg-bg/40 p-3 text-left ${ANEL}`}>
                <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${anonimo ? 'bg-hot2' : 'bg-[rgb(var(--c-field))]'}`}>
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${anonimo ? 'left-[22px]' : 'left-0.5'}`} />
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-sm uppercase tracking-wider text-ink">Enviar como anônimo</span>
                  <span className="block text-xs text-muted">
                    {anonimo ? 'Sua mensagem será enviada sem identificação.' : 'Sua mensagem chega direto à equipe da loja.'}
                  </span>
                </span>
              </button>

              {estado === 'erro' && <p role="alert" className="text-xs text-closed">{erro || FEEDBACK_ERRO_GENERICO}</p>}

              <button type="submit" disabled={!pode}
                      className={`w-full rounded-pill bg-accent px-6 py-3.5 font-display text-sm uppercase tracking-[.12em] text-bg transition active:scale-[.98] disabled:opacity-45 ${ANEL}`}>
                {estado === 'enviando' ? 'Enviando…' : 'Enviar feedback'}
              </button>
            </form>
          )}
        </motion.div>
      </motion.div>
    </MotionConfig>
  );
}
