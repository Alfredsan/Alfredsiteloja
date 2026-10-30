# 005a-2d — Cabeçalho e grade da referência nova (porte literal)

**Executor:** DeepSeek (OpenCode)
**Revisão:** 🧠 (Claude Code revisa o diff antes do merge)
**Branch:** `deepseek/005a-2d` (a partir da `main`)
**Origem:** auditoria de 25/10 da `claude/ui-polimento` contra a referência nova (itens NÃO EXISTE e PARCIAL do cabeçalho e da grade); PEN-11; índice em `tarefas/005a-2-tela-gaveta-v5.md`
**Dependências:** —
**Status:** criada em 25/10. Fase 1 (medição) feita pelo Claude Code em 29/10; plano aprovado pelo Alfredo. Porte feito pelo DeepSeek em 29/10; aguardando revisão do Claude Code (restam dois artefatos finos de rasterização no `cabecalho` e no `visual`).

> Leia o `AGENTS.md` antes de começar. Só tela: `src/components/layout/` e os componentes da grade.
> **Proibido:** `src/lib/**`, dados do cardápio e as ferramentas.

## 1. Objetivo

Trazer o cabeçalho e a grade do cardápio para as mesmas medidas, classes e animações da referência nova.
**Porte literal:** copie o JSX, as classes Tailwind e as animações de `SITE_ORIGEM\referencia\pizzaria-referencia.html`.

## 2. O que mudar (auditoria de 25/10)

| Item | Na referência | Hoje |
|---|---|---|
| Botão do carrinho | `h-11 w-11` (44 px) | `h-10 w-10` (40 px) |
| Linha do cabeçalho | `border-line/80 bg-bg/80 backdrop-blur-xl` | `bg-bg/95 backdrop-blur` |
| Grade | Sem a diferença de altura | **+226 / +258 px** de diferença; origem localizada em 29/10 (ver 2.2) |

**Esta tarefa fecha a PEN-11** (pílula, "ABERTA" e carrinho 2–4 px fora de posição: consequência do carrinho de 40 px) **e a C10** (grade mais baixa que a v5; os "+226/+258 px" são a própria C10).

### 2.1 Plano aprovado pelo Alfredo (29/10)

Medição da Fase 1 feita pelo Claude Code em 29/10, na `main` (app `dda8dda`, tools `b8d5130`). Ferramenta: **opção A** (não mudar nada agora; rodar a 2d contra a régua de hoje).

1. **Header** (`src/components/layout/Header.tsx`): carrinho `h-11 w-11`; rolado com `border-line/80 bg-bg/80 backdrop-blur-xl` e `duration-300`; lista da navegação `bg-surface/70 backdrop-blur` com a pílula `layoutId="nav-pilula"` (`LayoutGroup`); `animate-ping` no ponto do "ABERTA"; `motion.header` de entrada, mola do botão do carrinho e `AnimatePresence` no número de itens. Fecha a PEN-11.
2. **Grade** (`CardapioGrid.tsx`): `py-12 md:py-16`, `pb-14` em cada seção, `mt-6` na grade; título da seção com o número (`01`, `text-4xl md:text-5xl text-line leading-none`), `border-b border-line pb-4` e `leading-none` no `h2`. Fecha a C10.
3. **Card** (`ProductCard.tsx`): porte literal do `ItemCard` normal da v5 (`anel`, `p-2`, `rounded-[var(--r-lg)]`, foto com cantos `rounded-[calc(var(--r-lg)-6px)]` e degradê, corpo `px-1.5 pb-1 pt-3`, "+" `h-9 w-9`). O card `destaque` fica fora (é da seção Destaques). `anel`, `--r-lg`, `rail` e `clamp2` já existem no `globals.css`: não é preciso sair de `src/components/`.
4. **Barra de categorias** (`CategoryRail` em `CardapioGrid.tsx`): `top` 68 px (casa com o carrinho de 44 px), `bg-bg/80 backdrop-blur-xl`, `gap-1.5`, pílula `layoutId="cat-pilula"`, `transition-colors`. Manter a rolagem só da barra (defeito do original que não se copia).
5. > ⚠️ **CUIDADO OBRIGATÓRIO — padrão `montado`/`animar`.** Na v5 o título da seção é `motion.div initial={{ opacity: 0, x: -20 }} whileInView=…`. **Não copie o `initial` direto.** O `visual` renderiza a grade como HTML de servidor, sem JavaScript: um `initial` copiado vai para o HTML como `opacity:0` e os títulos somem da captura (reprovação falsa) e do site sem JavaScript. Use o mesmo padrão que a grade já usa (`useMontado` + `animar = montado && !parado`): sem `animar`, renderize o elemento comum, já no estado final. Vale para o título, os cards (`variants={subir}`) e tudo que tiver `initial` na grade.

### 2.2 Origem dos +226 / +258 px (medida no DOM, 29/10)

A soma das seções fecha exatamente nos dois tamanhos. Tudo vem de `CardapioGrid.tsx` e `ProductCard.tsx`.

| Origem | Celular | Desktop |
|---|---|---|
| Espaço em cima e embaixo da grade: `py-12 md:py-16` (v5) × `py-10 md:py-14` (app) | +16 | +16 |
| Espaço no fim de cada seção: `pb-14` × `pb-12` (10 seções) | +80 | +80 |
| Espaço entre o título e os cards: `mt-6` × `mt-5` (10 seções) | +40 | +40 |
| Título da seção: número "01", `border-b pb-4`, `leading-none`; no celular, em "promocionais" e "tradicionais", o "Montar do zero" desce de linha por causa do número (+46 px cada) | +242 | +218 |
| Cards de pizza 8 px mais baixos na v5 (miolo diferente; bebidas e promoções têm a mesma altura) | −152 | −96 |
| **Total** | **+226** | **+258** |

Celular: 18878 × 18426 px de imagem (DPR 2) = 226 px CSS. Cards: 55/55; fotos: 36/36.

## 3. Passos

1. Criar a branch `deepseek/005a-2d` a partir da `main`.
2. **Antes de portar a grade:** localizar a origem dos +226/+258 px (qual seção, cartão ou espaçamento soma a altura) e escrever no fim da tarefa. Se a origem estiver fora de `src/components/`, **pare** e avise.
3. Porte literal do cabeçalho e da grade, sem mudar lógica.
4. Rodar `npm test`, `npm run typecheck`, `npm run build` e `npm run test:e2e`.
5. Em `tools\`: `npm run cabecalho` e `npm run visual` (grade).
6. Parar e avisar o Claude Code para revisar o diff. **Não faça merge.**

## 4. Critério de pronto (trava)

- **Etapas cabecalho e visual do `verificar` APROVADAS.**
- Porte literal da referência nova (JSX, classes e animações); movimento reduzido respeitado.
- Só cores do tema.
- `npm run typecheck`, `npm test`, `npm run build`, e2e e CI verdes.
- Nenhum teste existente removido ou enfraquecido.
- A seleção de bairro continua isolada num componente (não é tocada nesta tarefa).

## 5. Não faz parte desta tarefa

- Gaveta, checkout e modal (005a-2a, 2b, 2c).
- Mudar a referência, o `verificar` ou `--limite`.

## 6. Lista proibida do DeepSeek

A mesma da seção 7 de `tarefas/005a-2-tela-gaveta-v5.md` (e do `AGENTS.md`).

## 7. Resumo do porte (DeepSeek, 29/10)

**Feito (só `src/components/`):**

- `Header.tsx`: carrinho `h-11 w-11`; rolado com `border-line/80 bg-bg/80 backdrop-blur-xl` e `duration-300`; navegação `bg-surface/70 backdrop-blur` com pílula `layoutId="nav-pilula"` (`LayoutGroup`); `animate-ping` no ponto do "ABERTA"; entrada `motion.header`, mola do carrinho e `AnimatePresence` no contador. Padrão `montado`/`animar`: sem JS o header e os títulos aparecem no estado final. Acompanhamento da seção ativa ao rolar (como a v5).
- `CardapioGrid.tsx`: `py-12 md:py-16`, `pb-14`, `mt-6`; título com número (`01`), `border-b border-line pb-4` e `leading-none`; barra `top` 68 px, `bg-bg/80 backdrop-blur-xl`, `gap-1.5`, pílula `layoutId="cat-pilula"`; rolagem só da barra (defeito do original não copiado). A barra só vira `sticky` depois de montar: sem JS ela não cobre a captura do `visual` (o HTML do servidor continua com todos os títulos e cards visíveis).
- `ProductCard.tsx`: porte literal do `ItemCard` normal (anel, `p-2`, `rounded-[var(--r-lg)]`, foto com cantos `rounded-[calc(var(--r-lg)-6px)]`, degradê, corpo `px-1.5 pb-1 pt-3`, "+" `h-9 w-9`). O card `destaque` ficou fora.
- Ajustes de hidratação: `tabIndex={0}` explícito nos `motion.button` com `whileHover`/`whileTap` (o Framer adiciona `tabindex` só no cliente, o que abria o overlay do Next no dev e interceptava cliques). O contador não anima na primeira aparição (vindo do `localStorage`), só nas mudanças seguintes.
- O embrulho da etiqueta do card recebeu `text-[14px] leading-[1.5]` para reproduzir a métrica herdada do `body` da v5 (o `body` do app é 16 px/1.5); sem isso a etiqueta ficava 2 px mais baixa.

**Comandos (29/10):**

- `npm run typecheck`: OK.
- `npm test`: 168/168.
- `npm run build`: OK.
- `npx playwright test`: 19 passaram, 1 pulado (admin sem credenciais), 0 falhas.
- Em `tools\`:
  - `npm run cabecalho`: **claro APROVADO** (6/6 casos, 0–2/255); **noturno REPROVADO** em 3 casos de desktop, 40/255 no canto direito da pílula da navegação (13–16 px). Com `--com-animacoes` dá 0/255 nos 6 casos. Geometria, estilos computados e texto são idênticos; a diferença é de rasterização/composição (o `cabecalho` bloqueia o Framer na referência, mas o app tem Framer na página inteira). **Precisa do Claude Code.**
  - `npm run visual`: alturas agora **iguais** (7677,5 / 9437,75; cards 55/55 e fotos 36/36). Reprova só por diferenças finas de rasterização: claro 0,32% (celular, 80/255) e 1,16% (desktop, 26/255); noturno 0,34% (celular, 73/255) e 1,11% (desktop, 25/255), nos cantos da pílula do "+" e na arte/tag; não há diferença de estrutura, espaçamento ou título. **Precisa do Claude Code.**

**Pendente:** revisão do Claude Code (especialmente os dois artefatos de rasterização acima). Nada foi mergeado.
