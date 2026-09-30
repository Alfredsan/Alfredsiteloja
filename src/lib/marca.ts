export function dividirNomeMarca(nome: string): { linha1: string; linha2: string } {
  const CATEGORIAS = ['pizzaria', 'pizzeria', 'restaurante', 'lanchonete', 'hamburgueria', 'bar'];
  const partes = String(nome || '').trim().split(/\s+/);

  if (partes.length > 1 && CATEGORIAS.includes(partes[0].toLowerCase())) {
    return {
      linha2: partes[0],
      linha1: partes.slice(1).join(' '),
    };
  }

  if (partes.length > 1) {
    return {
      linha2: partes[partes.length - 1],
      linha1: partes.slice(0, -1).join(' '),
    };
  }

  return {
    linha1: nome || '',
    linha2: '',
  };
}
