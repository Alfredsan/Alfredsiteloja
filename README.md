# Pizzaria Chefe Paulista — app Next.js (Sprint 1)

Migração progressiva do HTML para Next.js + TypeScript + Tailwind, **sem refazer o design**.
Este é o Sprint 1: a fundação do projeto e a grade do cardápio.

## Como rodar

Precisa do Node.js 18.18 ou mais novo (`node -v`).

```powershell
cd "C:\Users\alfre\Downloads\fotos pizza\SITE (2) INOVAÇÃO\app-next"
npm install        # só na primeira vez (baixa Next, React, Tailwind…)
npm run dev        # abre em http://localhost:3000
```

> Se o servidor antigo (`node server.js`) estiver rodando, pare com **Ctrl+C** antes —
> senão o Next sobe na porta 3001.

**Alvo do Supabase (#90, 08/12):**
- `npm run dev` sem `NEXT_PUBLIC_SUPABASE_URL` no `.env.local` sobe com o cardápio salvo (`cardapio.json`), sem banco, e
  avisa no terminal. Para falar com a homologação: `npm run dev:homolog`. Apontado para a produção, o `npm run dev`
  recusa.
- No CI, a etapa "Conferir o alvo" garante URL de homologação; a chave só é aceita pelo projeto da URL. Ela confere a URL; a chave pública não é vinculada ao projeto pelo
  código: o Supabase só aceita a chave do projeto da URL, então uma chave errada falha nas chamadas, não nessa etapa.

Outros comandos:

| Comando | O que faz |
|---|---|
| `npm test` | roda os testes das regras de negócio e da camada de dados (11 casos, incluindo os pedidos reais da Fase 3) |
| `npm run build` | gera a versão de produção (também confere os tipos) |
| `npm run fotos` | recopia as fotos de `../assets/images` para `public/fotos` (roda sozinho antes do `dev` e do `build`) |

**Antes de cada push**, varredura mascarada do que a branch acrescenta (segredo, ref de projeto, e-mail, IP, CPF, telefone):
`git fetch origin` e `python -I scripts/seguranca/varre.py . <branch>`. Sai 0 se varreu e não achou, 1 com achado e 2 se não conseguiu
varrer. Ela vê só o diff final; os commits intermediários ficam com o gitleaks. Rodar os dois.

## O que já está pronto

- **Tema idêntico ao HTML**: mesmas cores, fontes (Anton, Barlow, Barlow Condensed), bordas, sombras e animações — `tailwind.config.ts` + `src/app/globals.css`.
- **Dados**: lidos só por `src/lib/dados.ts` (`carregarCardapio()`), que hoje usa `src/data/cardapio.json` e no Sprint 4 passa a usar o Supabase — o cardápio, a loja, os bairros e os cupons do HTML, com a configuração completa da loja (o HTML completava WhatsApp e telefone em tempo de execução).
- **Fotos**: copiadas das imagens validadas na Fase 3, sem recompressão.
- **Regras de negócio em `src/lib/`** (TypeScript, fora dos componentes):
  - `pricing.ts` — preço (meio a meio cobra o sabor mais caro), validação dos grupos, montagem do item do carrinho
  - `checkout.ts` — totais, cupons, taxa de serviço, pedido mínimo, mensagem e link do WhatsApp
  - `hours.ts` — aberto/fechado e "abre às…"
  - `menu.ts` — grade de sabores, ordem das categorias
- **Componentes**: `ProductCard`, `Foto` (com a ilustração de reserva), ilustrações SVG, `Badge`, grade do cardápio.

## Como foi verificado

Para refazer as verificações abaixo no seu PC: pasta `tools`, `npm run verificar` (instruções em `tools/README.md`).


- **Regras**: 161.554 comparações com as funções originais do HTML (casos aleatórios de produtos, cupons, bairros, horários) — todas idênticas.
- **Visual**: a grade nova comparada pixel a pixel com a do HTML original, no celular e no desktop — mesmos 55 cards, mesma altura, diferença máxima de 4/255 (suavização de borda nos desenhos SVG).
- **Tipos**: `src/lib` e `src/types` sem erros no TypeScript estrito.

## O que ainda NÃO está aqui (próximos passos)

Clicar num card só registra no console do navegador por enquanto.

- **Sprint 2**: cabeçalho, hero com a montagem da pizza, barra de categorias, modal do produto, carrinho e checkout.
- Sprint 3: `next/image` e otimização das fotos (inclusive AVIF e a folha de sprites).
- Sprint 4: Supabase (banco, login do admin).

O HTML original continua intacto em `../pizzaria-chefe-paulista.V,5.html` e a versão otimizada em `../migration/fase-3/`.

## Painel Kanban automático

O `painel-kanban.html` é gerado a partir do `KANBAN.md` (`npm run kanban`). Para não depender de lembrar:

- **Ao salvar o `KANBAN.md`:** `npm run kanban:watch` regenera o painel a cada salvamento. Ctrl+C encerra.
- **Ao trocar de branch, dar `git pull` ou `git merge`:** ligue os ganchos uma vez por clone com `npm run hooks:instalar`.
  Se o repositório já tiver `core.hooksPath` ou ganchos em `.git/hooks`, o instalador só avisa e não muda nada.
- **Desligar os ganchos:** `git config --unset core.hooksPath`.

Os ganchos ficam em `.githooks/` e nunca travam o git: se o painel não puder ser gerado, mostram só uma linha de aviso.
**No WSL**, o gancho precisa de Node instalado no próprio WSL; sem ele, aparece só o aviso e o painel não é regenerado.
