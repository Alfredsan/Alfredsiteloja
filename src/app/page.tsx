/* Página inicial — Sprint 1: só a grade do cardápio, para comparar os cards
   lado a lado com o HTML original. Cabeçalho, hero, modal e carrinho entram
   no Sprint 2. Os dados vêm do JSON extraído do HTML; no Sprint 4 passam a
   vir do Supabase. */
import dados from '@/data/cardapio.json';
import type { Cardapio } from '@/types/cardapio';
import { ordenarCategorias } from '@/lib/menu';
import { CardapioCliente } from '@/components/menu/CardapioCliente';

const cardapio = dados as unknown as Cardapio;

export default function Home() {
  return (
    <main className="min-h-full">
      <CardapioCliente menu={ordenarCategorias(cardapio.menu)} />
    </main>
  );
}
