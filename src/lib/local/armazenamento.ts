/* Acesso seguro ao localStorage do dispositivo (Onda 1, D2).
   Perfil, favoritos e cupons usados vivem só neste navegador: sem login, sem
   servidor e sem banco. Aqui ficam as guardas comuns — SSR sem `window`,
   storage bloqueado (aba anônima, política do navegador) e JSON inválido. */

/** `true` só quando dá para gravar e ler de verdade (o teste de escrita evita
 *  descobrir o bloqueio só na hora de salvar). */
export function temArmazenamento(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const chave = '__chefepaulista_teste__';
    window.localStorage.setItem(chave, '1');
    window.localStorage.removeItem(chave);
    return true;
  } catch {
    return false;
  }
}

/** Lê e converte o JSON guardado. Qualquer falha devolve o padrão, nunca lança. */
export function lerJson<T>(chave: string, padrao: T): T {
  if (typeof window === 'undefined') return padrao;
  try {
    const bruto = window.localStorage.getItem(chave);
    if (!bruto) return padrao;
    const valor: unknown = JSON.parse(bruto);
    return valor === null || valor === undefined ? padrao : (valor as T);
  } catch {
    return padrao;
  }
}

/** Grava o JSON. Devolve `false` quando o storage recusa (não interrompe a UI). */
export function gravarJson(chave: string, valor: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(chave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

export function removerChave(chave: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(chave);
  } catch {
    /* storage indisponível: nada a limpar */
  }
}
