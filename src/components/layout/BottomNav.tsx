'use client';

/* Barra inferior do celular — porte da v5 nova (linhas 6527–6572). A colina desliza até a aba
   ativa; o ícone dessa aba sobe e ganha preenchimento (.f, CSS .nav-* no globals.css).
   Some a partir de lg. Movimento reduzido: as transições CSS caem para .01ms (globals.css). */
import type { ReactNode } from 'react';

export type AbaNav = 'inicio' | 'cardapio' | 'favoritos' | 'perfil';

const ABAS_NAV: { id: AbaNav; rotulo: string; icone: ReactNode }[] = [
  { id: 'inicio', rotulo: 'Início', icone: (<><path className="f" d="M3.5 11 12 3.5l8.5 7.5" /><path className="f" d="M5.5 9.8V20h4.2v-5.5h4.6V20h4.2V9.8" /></>) },
  { id: 'cardapio', rotulo: 'Cardápio', icone: (<><path className="f" d="M12 3 3.5 7.8 12 21l8.5-13.2L12 3Z" /><circle className="dot" cx="10.3" cy="9.3" r=".8" fill="currentColor" /><circle className="dot" cx="13.6" cy="11.4" r=".8" fill="currentColor" /><circle className="dot" cx="11.6" cy="14.5" r=".8" fill="currentColor" /></>) },
  { id: 'favoritos', rotulo: 'Favoritos', icone: (<path className="f" d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8.2 3.4 4.8 6.8 4.6c2-.1 3.6 1 5.2 2.9 1.6-1.9 3.2-3 5.2-2.9 3.4.2 5.3 3.6 4.1 6.7-1.8 4.6-9.3 9.2-9.3 9.2z" />) },
  { id: 'perfil', rotulo: 'Perfil', icone: (<><circle className="f" cx="12" cy="8.2" r="3.7" /><path className="f" d="M4.8 20c.6-3.6 3.5-5.8 7.2-5.8s6.6 2.2 7.2 5.8" /></>) },
];

export function BottomNav({ aba, onPick }: { aba: AbaNav; onPick: (id: AbaNav) => void }) {
  const i = Math.max(0, ABAS_NAV.findIndex((a) => a.id === aba));
  return (
    <nav aria-label="Navegação principal"
         className="fixed inset-x-4 z-[38] h-[68px] lg:hidden"
         style={{ bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))' }}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0"
           style={{ filter: 'drop-shadow(0 10px 16px rgb(var(--c-shadow) / .22)) drop-shadow(0 4px 6px rgb(var(--c-shadow) / .1))' }}>
        <div className="absolute inset-0 rounded-[22px] border border-line bg-surface" />
        <div className="nav-colina absolute"
             style={{ top: -13, height: 14, width: 'min(80px, calc((100% - 44px) / 4 + 2px))',
                      left: `calc(22px + (100% - 44px) * ${(i * 2 + 1) / 8})`, transform: 'translateX(-50%)' }}>
          <svg viewBox="0 0 80 14" preserveAspectRatio="none" width="100%" height="100%" style={{ display: 'block', overflow: 'visible' }}>
            <path d="M-1 14H0C20 14 24 1 40 1C56 1 60 14 80 14H81Z" fill="rgb(var(--c-surface))" />
            <path d="M-1 13.5H0C20 13.5 24 .5 40 .5C56 .5 60 13.5 80 13.5H81" fill="none" stroke="rgb(var(--c-line))" strokeWidth="1" />
          </svg>
        </div>
      </div>
      <div className="relative flex h-full px-[22px]">
        {ABAS_NAV.map((a, n) => {
          const on = n === i;
          return (
            <button key={a.id} type="button" onClick={() => onPick(a.id)} aria-current={on ? 'page' : undefined}
                    className={`nav-aba flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] ${on ? 'text-hot2' : 'text-muted'}`}>
              <span className="nav-ic relative grid h-[30px] w-[30px] place-items-center"
                    style={{ transform: on ? 'translateY(-9px)' : 'none' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
                     strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{a.icone}</svg>
              </span>
              <span className="nav-lb font-cond text-[12px] uppercase tracking-[.02em]"
                    style={{ transform: on ? 'translateY(-3px)' : 'none', fontWeight: on ? 700 : 500 }}>{a.rotulo}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
