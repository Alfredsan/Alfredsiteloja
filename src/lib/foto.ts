/* Foto sem fundo — lógica pura da v5 nova (linhas 970-995).
   "Foto sem fundo" (PNG/WebP transparente) aparece inteira, sem corte. Vale a marca `semFundo` do dado ou, para
   fotos sem a marca, a checagem dos 4 cantos: a v5 desenha a imagem num canvas de 24×24 e olha o alfa de cada canto.
   O canvas fica no componente (Foto.tsx, só em efeito); aqui só a conta, sobre o array RGBA, para ter teste. */

/** Lado do canvas de amostra (v5: 24×24). */
export const LADO_AMOSTRA = 24;
/** Um canto conta como transparente com alfa abaixo disto (v5: `< 200`). */
export const LIMITE_ALFA = 200;

/** Os 4 cantos têm alfa < 200? `rgba` é a imagem reduzida a lado×lado, 4 bytes por pixel. Leitura curta demais: false. */
export function cantosTransparentes(rgba: ArrayLike<number>, lado: number = LADO_AMOSTRA): boolean {
  if (!rgba || rgba.length < lado * lado * 4) return false;
  const alfa = (x: number, y: number) => rgba[(y * lado + x) * 4 + 3];
  return alfa(0, 0) < LIMITE_ALFA && alfa(lado - 1, 0) < LIMITE_ALFA
      && alfa(0, lado - 1) < LIMITE_ALFA && alfa(lado - 1, lado - 1) < LIMITE_ALFA;
}

/** Estado inicial do semFundo: a marca do dado, ou a detecção já guardada para a foto. */
export function semFundoInicial(marca: boolean | undefined, detectado: boolean | undefined): boolean {
  return !!marca || detectado === true;
}

/** A foto ainda precisa da checagem de cantos? Só sem marca no dado e sem detecção guardada. */
export function precisaDetectar(marca: boolean | undefined, detectado: boolean | undefined): boolean {
  return !marca && detectado === undefined;
}
