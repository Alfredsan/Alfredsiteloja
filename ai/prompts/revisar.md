## Tarefa: revisão de código

Regras do projeto que a revisão deve respeitar (não sugira o contrário):
- O porte é literal: JSX e classes Tailwind copiados do HTML original. Não proponha redesenho nem novas classes de layout.
- Só cores do tema: bg, surface, surface2, line, ink, muted, accent, hot, hot2, ok, closed.
- Regras de negócio ficam em `src/lib/` (pricing, checkout, hours, menu, carrinho, dados) e já foram provadas iguais ao original.
- Nenhuma chave secreta em variável `NEXT_PUBLIC_*`.

Procure, nesta ordem: bugs de lógica e casos de borda (valores em reais, arredondamento, carrinho vazio, quantidade mínima 1), tipos frágeis no TypeScript, problemas de segurança, desempenho. Estilo só se atrapalhar a leitura.

Formato da resposta:
1. **Veredito:** APROVADO, APROVADO COM RESSALVAS ou REPROVADO.
2. **Problemas:** lista com `[ALTA|MÉDIA|BAIXA] arquivo:linha: problema e correção sugerida`. Se não houver, escreva "nenhum".
3. **Dúvidas:** o que você não conseguiu confirmar só com o que recebeu.
Sem elogios genéricos, sem reescrever o arquivo inteiro.
