# Revisão da lista leve do CI-MIN (`.github/ci-leve.txt`)

Revisão feita no SHA `8458619` (12/12), pedida pelo Alfredo depois do parecer do ChatGPT sobre o #104.

Para cada documento da lista foram procurados, em todo arquivo rastreado que não é documento (código, testes,
roteiros, workflow, `package.json`, configurações e SQL):

- **Referências diretas:** o caminho ou o nome do arquivo.
- **Leituras por glob ou diretório:** `readdirSync`, `glob`, `git ls-files`, `find -name` e filtros por `.md`.
- **Caminhos montados por scripts:** pedaços como `docs/`, `tarefas/`, `tasks/` e o nome sem extensão.

**Regra:** documento com consumo incerto sai da lista. Nenhum saiu nesta revisão.

## Leituras por glob ou diretório encontradas

- `tests/sem-marcas-de-conflito.test.ts` lê todos os arquivos rastreados (`git ls-files`). Roda **também** no caminho leve,
  então a mudança num documento da lista continua testada por ele.
- As outras leituras de pasta não alcançam documentos da lista:
  - `scripts/e2e-homolog.mjs` lê pastas de resultado do Playwright;
  - `tests/e2e-homolog/conferir-ref.ts` lê `.next`;
  - `scripts/ficha-e2e.mjs` lê a pasta do registro;
  - `scripts/preparar-fontes.mjs` lê CSS e fontes;
  - `scripts/arq03-passo2.mjs` lê `public/fotos`;
  - `scripts/ci/sanitizar.mjs` lê `test-results`;
  - os testes `e2e-homolog-travas` e `ficha-e2e` leem `tests/e2e` e uma pasta temporária;
  - `.githooks/instalar.mjs` lê os hooks.
- Caminho montado com `docs/`: `scripts/banco-local/rodar-etapa4.sh` monta só `docs/arquitetura/ddl-alvo-testes.sql`,
  que é `.sql` e não está na lista. `.claude/skills/idea-refine` usa `docs/ideas`, fora da lista e fora do CI.

## Documento por documento

| Documento | Referências diretas fora da lista | Glob ou diretório | Caminho montado | Decisão |
|---|---|---|---|---|
| `KANBAN.md` | `.gitignore` (comentário ou lista de ignorados); `.plandexignore` (comentário ou lista de ignorados); `package.json` (scripts `kanban` e `kanban:watch`, fora do CI); `scripts/gerar-painel-kanban.mjs` (gerador do painel: só `npm run kanban` e o hook local, nunca no CI) | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/adr/001-multi-loja.md` | `docs/historico/20261009120000_salvar_loja.sql` (só comentário) | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arq-08-avaliacao-rascunhos.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/AGENTS_v3.6.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/CLAUDE_v3.6.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/adendo-v3.7.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/arq-07-integracao-app.md` | `supabase/migrations/20261203200006_arq07_cupons_categoria_validade.sql` (só comentário); `supabase/migrations/20261203200007_arq07_fn_cotar_pedido_web.sql` (só comentário); `supabase/migrations/20261203200008_arq07_limitador.sql` (só comentário); `supabase/tests/arq07_fatia_a_test.sql` (só comentário) | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/arq-07-parecer-gov01.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/arq-07-plano.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/ddl-alvo-parecer-gov01-r2.md` | `docs/arquitetura/ddl-alvo-contrato.sql` (só comentário); `docs/arquitetura/ddl-alvo-testes.sql` (só comentário) | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/ddl-alvo-parecer-gov01.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/ddl-alvo.md` | `docs/arquitetura/ddl-alvo-contrato.sql` (só comentário); `docs/arquitetura/ddl-alvo-testes.sql` (só comentário); `supabase/migrations/20261203200001_catalogo_base.sql` (só comentário); `supabase/migrations/20261203200003_vw_bairros_web.sql` (só comentário) | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/estado-atual.md` | `docs/historico/20261009120000_salvar_loja.sql` (só comentário) | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/host-01-hospedagem.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/arquitetura/reconciliacao-v36.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/banco/desvio-homolog-0912.md` | `supabase/migrations/20261212090002_seg02_cupons_publicos_so_ativos.sql` (só comentário) | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/equivalencia-fontes.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `docs/gov-02-codex.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/001-readme.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/002-temas-tokens.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/003-trava-rolagem-modal.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/004-animacoes.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/005-comparacao-v5.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/005a-1-regras-da-gaveta.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/005a-2-tela-gaveta-v5.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/005a-2a-gaveta.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/005a-2b-checkout.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/005a-2c-modal-combo.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/005a-2d-cabecalho-grade.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/006-supabase-loja-no-pc.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/007-tema-banco-servidor.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/008-tema-painel-cores.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/009-cardapio-servidor.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/010-cardapio-painel.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/011-grupos-painel.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/012-fotos-storage.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/013-fotos-painel.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/014-bairros-cupons-servidor.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/015-bairros-cupons-painel.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/016-revisao-seguranca.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/017-next-image.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/018-folha-sprites.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/019-pedido-mesa.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/020-publicar-vercel.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/021-qrcodes-documentacao.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tarefas/INF-04-kanban-automatico.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tasks/plan.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |
| `tasks/todo.md` | nenhuma | só o teste de marcas de conflito (roda no leve) | nenhum | fica |

`tests/ci-min.test.ts` confere que cada linha da lista aparece nesta tabela.
