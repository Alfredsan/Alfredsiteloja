export function deveRecolherFoto(scrollY: number, fotoRecolhida: boolean): boolean {
  if (fotoRecolhida) {
    return scrollY > 16;
  } else {
    return scrollY > 72;
  }
}
