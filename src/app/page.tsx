/* Página inicial — Sprint 1: grade do cardápio com cabeçalho e modal. Hero e
   carrinho entram no Sprint 2. Os dados vêm de carregarCardapio()
   (src/lib/dados.ts): hoje o JSON extraído do HTML, no Sprint 4 o Supabase. */
import { carregarCardapio } from '@/lib/dados';
import { ordenarCategorias } from '@/lib/menu';
import { CardapioCliente } from '@/components/menu/CardapioCliente';
import { PageClient } from './page-client';

export default async function Home() {
  const cardapio = await carregarCardapio();
  return (
    <>
      <PageClient loja={cardapio.loja} bairros={cardapio.bairros} cupons={cardapio.cupons} />
      <main className="min-h-full">
        <CardapioCliente menu={ordenarCategorias(cardapio.menu)} />
      </main>
    </>
  );
}
