/* Mapa id da foto → arquivo em /public/fotos. Gerado a partir de
   migration/fase-3/substituicoes.json (as mesmas 40 referências do HTML otimizado). */
export const FOTOS: Record<string, string> = {
  "logo": "/fotos/logo.webp",
  "generico": "/fotos/generico.webp",
  "calabresa": "/fotos/calabresa.webp",
  "alho": "/fotos/alho.webp",
  "marguerita": "/fotos/marguerita.webp",
  "milho-1": "/fotos/milho-1.webp",
  "milho-2": "/fotos/milho-2.webp",
  "mussarela": "/fotos/mussarela.webp",
  "napolitano": "/fotos/napolitano.webp",
  "branca-de-neve": "/fotos/branca-de-neve.webp",
  "bacon": "/fotos/bacon.webp",
  "frango-mussarela": "/fotos/frango-mussarela.webp",
  "atum": "/fotos/atum.webp",
  "americana": "/fotos/americana.webp",
  "caipira": "/fotos/caipira.webp",
  "caletos": "/fotos/caletos.webp",
  "palmito": "/fotos/palmito.webp",
  "portuguesa-2": "/fotos/portuguesa-2.webp",
  "quatro-queijos": "/fotos/quatro-queijos.webp",
  "suprema": "/fotos/suprema.webp",
  "toscana": "/fotos/toscana.webp",
  "vegetariana": "/fotos/vegetariana.webp",
  "maysa": "/fotos/maysa.webp",
  "frango-cream-cheese": "/fotos/frango-cream-cheese.webp",
  "a-moda-chefe-paulista": "/fotos/a-moda-chefe-paulista.webp",
  "a-moda-do-fregues": "/fotos/a-moda-do-fregues.webp",
  "mista": "/fotos/mista.webp",
  "peperoni": "/fotos/peperoni.webp",
  "romeu-e-julieta": "/fotos/romeu-e-julieta.webp",
  "frango-catupiry": "/fotos/frango-catupiry.webp",
  "bauru": "/fotos/bauru.webp",
  "baiana": "/fotos/baiana.webp",
  "portuguesa-1": "/fotos/portuguesa-1.webp",
  "baiacatu": "/fotos/baiacatu.webp",
  "francheddar": "/fotos/francheddar.webp",
  "a8310cf2cf2a19781037de2724ba38b0": "/fotos/montagem-pizza.webp",
  "combo-1": "/fotos/combo-1.jpg",
  "combo-2": "/fotos/combo-2.webp",
  "combo-3": "/fotos/combo-3.webp",
  "3e2b8507876e47e3567ed6fb504ed274": "/fotos/logo.webp",
};

/** Ids fixos que o HTML original usava como constantes. */
export const LOGOTIPO = '3e2b8507876e47e3567ed6fb504ed274';
export const FOLHA_MONTAGEM = 'a8310cf2cf2a19781037de2724ba38b0';

/** Igual ao fotoUrl do original: mapa primeiro; senão o caminho de blob do artifact. */
export const fotoUrl = (id: string): string => FOTOS[id] || '/_blob/' + id;
