/* Página inicial, na ordem do App original: cabeçalho, topo (Hero), Destaques,
   faixa do cupom, cardápio com a barra de categorias e a seção da loja.
   Os dados vêm de carregarCardapio() (src/lib/dados.ts): hoje o JSON extraído
   do HTML, no Sprint 4 o Supabase. */
import { carregarCardapio } from '@/lib/dados';
import { ordenarCategorias } from '@/lib/menu';
import { CardapioCliente } from '@/components/menu/CardapioCliente';
import { Carregando } from '@/components/home/Carregando';
import { Hero } from '@/components/home/Hero';
import { Loja } from '@/components/home/Loja';
import { ProdutoModalProvider } from '@/components/product/ProdutoModalProvider';
import { PageClient } from './page-client';

export default async function Home() {
  const cardapio = await carregarCardapio();
  // Onda 2 (integração): ProdutoModalProvider acima do PageClient e do cardápio —
  // sem ele, useProdutoModal() lança erro e a home responde 500. Dentro do CartProvider (layout).
  return (
    <ProdutoModalProvider>
      <div className="min-h-full pb-24 lg:pb-0">{/* pb-24 até lg: espaço para a barra inferior (v5 linha 6836). */}
        <Carregando logoId={cardapio.loja.logoId} />
        <PageClient loja={cardapio.loja} bairros={cardapio.bairros} cupons={cardapio.cupons} menu={ordenarCategorias(cardapio.menu)} />
        <main>
          <Hero cfg={cardapio.loja} bairros={cardapio.bairros} />
          <CardapioCliente menu={ordenarCategorias(cardapio.menu)} loja={cardapio.loja} cupons={cardapio.cupons} />
          <Loja cfg={cardapio.loja} bairros={cardapio.bairros} />
        </main>
      </div>
    </ProdutoModalProvider>
  );
}
