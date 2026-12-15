'use client';

/* Cartão de carimbos local (Onda 1, D2). Conta apenas as pizzas dos pedidos
   registrados neste dispositivo pelo botão do WhatsApp. Não é a fidelidade
   oficial: o texto deixa claro que a contagem é local e ainda não há
   fidelidade conectada ao servidor. Cores só por tokens do tema. */
import { Icone } from '@/components/cart/Icone';

const TOTAL_CARIMBOS = 10;

export function CartaoFidelidade({ pizzas, pontos }: { pizzas: number; pontos: number }) {
  const total = Math.max(0, Math.floor(Number(pizzas) || 0));
  const feitas = total % TOTAL_CARIMBOS;
  const faltam = TOTAL_CARIMBOS - feitas;

  return (
    <section aria-labelledby="t-cartao"
             className="relative isolate overflow-hidden rounded-[22px] border border-accent/30 bg-gradient-to-br from-hot via-accent to-hot2 p-5 text-onhot shadow-card">
      <div aria-hidden="true" className="ember-field pointer-events-none absolute inset-0 opacity-30" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="t-cartao" className="font-display text-[22px] uppercase leading-none tracking-wide text-hotmark">Cartão fidelidade</h2>
          <p className="mt-1.5 font-cond text-[13px] font-semibold uppercase leading-tight tracking-wide text-onhot/90">
            Contagem local neste dispositivo
          </p>
        </div>
        <span className="shrink-0 rounded-pill border border-onhot/40 bg-onhot/10 px-3 py-1 font-cond text-xs uppercase tracking-widest text-onhot">
          {pontos} pts
        </span>
      </div>

      <ol className="relative mt-4 grid grid-cols-5 gap-2 rounded-[16px] border border-onhot/20 bg-onhot/10 p-3">
        {Array.from({ length: TOTAL_CARIMBOS }, (_, i) => {
          const n = i + 1;
          const ganho = n <= feitas;
          const atual = n === feitas + 1;
          return (
            <li key={n} aria-label={`Pizza ${n} de ${TOTAL_CARIMBOS}: ${ganho ? 'carimbo ganho' : atual ? 'próximo carimbo' : 'vazio'}`}
                className={`grid aspect-square place-items-center rounded-pill border ${ganho
                  ? 'border-hotmark bg-hotmark text-hot2'
                  : atual ? 'border-onhot bg-onhot/15 text-onhot' : 'border-onhot/25 text-onhot/45'}`}>
              <Icone nome="pizza" size={20} />
            </li>
          );
        })}
      </ol>

      <p className="relative mt-4 text-center text-sm leading-snug text-onhot">
        {feitas === 0
          ? <>Cada pizza de um pedido enviado pelo WhatsApp vira um <strong>carimbo</strong> aqui.</>
          : <>{feitas} de {TOTAL_CARIMBOS} carimbos. {faltam === 0 ? 'Você completou a cartela!' : `Faltam ${faltam} para completar a cartela.`}</>}
      </p>
      <p className="relative mt-2 text-center text-[11px] leading-snug text-onhot/80">
        Este cartão é uma contagem local e não representa a fidelidade oficial da loja. A fidelidade conectada ainda não está disponível.
      </p>
    </section>
  );
}
