/* Barril 3D das bebidas (P2d) — contas portadas da v5 nova (pizzaria-referencia.html): BarrilFace (1647–1688),
   BarrilGarrafa (1825–1842) e BarrilInterno (1844–1960). Só as contas; o desenho fica nos componentes de
   src/components/bebidas. Provado igual à v5 por tests/barril.test.ts (os valores esperados vêm de executar o código dela).
   Cores: as cores que a v5 escreve nas sombras e no reflexo (preto, branco e o dourado do 2,5 L) vêm de variáveis do
   globals.css (`--barril-sombra`, `--barril-brilho`, `--barril-anel`, ADR-021); aqui só aparecem como `var(...)`. */

/** Largura e altura do cartão (desktop) ou da garrafa (celular). v5: linha 1856. */
export const medidasDoBarril = (celular: boolean): { w: number; h: number } => (celular ? { w: 120, h: 230 } : { w: 176, h: 292 });

/** Ângulo entre dois cartões (graus). */
export const passoDoBarril = (n: number): number => 360 / n;

/** Raio do cilindro: o suficiente para os cartões vizinhos não se tocarem, mais 14 px de folga. */
export const raioDoBarril = (n: number, w: number): number => Math.round(w / 2 / Math.tan(Math.PI / n)) + 14;

/** Qual cartão está na frente para o ângulo de destino `alvo` (graus). */
export const indiceDaFrente = (ang: number, passo: number, n: number): number => ((Math.round(-ang / passo) % n) + n) % n;

/** Destino ao girar `d` cartões (botões e setas): encaixa no cartão mais próximo e anda `d` passos. */
export const alvoAoGirar = (alvo: number, passo: number, d: number): number => Math.round(alvo / passo) * passo - d * passo;

/** Destino ao tocar no cartão `i` fora da frente: traz ele para a frente pelo lado mais curto. */
export function alvoAoTrazer(alvo: number, passo: number, n: number, i: number): number {
  const atual = Math.round(-alvo / passo);
  let d = (((i - atual) % n) + n) % n;
  if (d > n / 2) d -= n;
  return -(atual + d) * passo;
}

/** Encaixe no cartão mais próximo (ao soltar a roda horizontal). */
export const alvoAoEncaixar = (alvo: number, passo: number): number => Math.round(alvo / passo) * passo;

/** Destino ao soltar o arraste: encaixa levando em conta a velocidade do dedo. */
export const alvoAoSoltar = (alvo: number, velocidadeX: number, passo: number): number => Math.round((alvo + velocidadeX * 0.08) / passo) * passo;

/** Ângulo do cartão `i` em relação à frente (0° = de frente, 180° = atrás), com o barril girado `rot` graus. */
export const anguloDaFace = (i: number, passo: number, rot: number): number => i * passo + rot;

/* ── Desktop: o que sai do ângulo de cada cartão ── */
/** 1 = de frente, 0 = atrás. */
export const proximidadeDaFace = (a: number): number => (Math.cos((a * Math.PI) / 180) + 1) / 2;
export const senoDaFace = (a: number): number => Math.sin((a * Math.PI) / 180);
/** O do centro cresce; os do lado encolhem. */
export const escalaDaFace = (c: number): number => 0.74 + 0.34 * Math.pow(c, 2.2);
/** Atrás: vidro, deixa ver a curva. */
export const opacidadeDaFace = (v: number): number => (v < 0.5 ? 0.1 + 0.34 * v : 0.28 + 0.72 * Math.pow(v, 1.6));
export const filtroDaFace = (v: number): string =>
  `brightness(${(0.5 + 0.5 * Math.pow(v, 1.3)).toFixed(3)}) saturate(${(0.65 + 0.35 * v).toFixed(3)}) blur(${v < 0.5 ? ((0.5 - v) * 3).toFixed(2) : 0}px)`;
/** Sombra direcional; o 2,5 L ganha o anel dourado (`--barril-anel`). */
export const sombraDaFace = (sn: number, max: boolean): string =>
  `${max ? '0 0 0 2px var(--barril-anel), ' : ''}${(-sn * 24).toFixed(1)}px 18px 30px -8px rgb(var(--barril-sombra) / .42)`;
/** Faixa de luz que desliza pela garrafa enquanto o barril gira. */
export function reflexoDaFace(sn: number): string {
  const p = 50 - sn * 95;
  return `linear-gradient(105deg, transparent ${(p - 14).toFixed(1)}%, rgb(var(--barril-brilho) / .5) ${p.toFixed(1)}%, transparent ${(p + 14).toFixed(1)}%)`;
}
export const opacidadeDoReflexo = (v: number): number => Math.pow(v, 2.5);
export const toqueDaFace = (v: number): 'none' | 'auto' => (v < 0.45 ? 'none' : 'auto');

/* ── Celular: só escala e opacidade, por distância ao centro (em passos) ── */
export const distanciaDaGarrafa = (ang: number, passo: number): number => Math.abs((((ang) % 360) + 540) % 360 - 180) / passo;
/** Pontos de parada da v5: distância 0, 1, 2, 3 e 6 passos. */
export const DISTANCIAS_DA_GARRAFA = [0, 1, 2, 3, 6] as const;
export const ESCALAS_DA_GARRAFA = [1, 0.65, 0.45, 0.32, 0.28] as const;
export const OPACIDADES_DA_GARRAFA = [1, 0.85, 0.55, 0.3, 0.14] as const;
export const toqueDaGarrafa = (d: number): 'none' | 'auto' => (d > 1.4 ? 'none' : 'auto');
