export function deveRecolherFoto(scrollTop: number, recolhida: boolean): boolean {
  if (recolhida) {
    return scrollTop > 16;
  }
  return scrollTop > 72;
}
