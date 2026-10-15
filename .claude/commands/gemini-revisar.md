Peça ao Gemini uma revisão de código (modo `revisar` da ponte).

Arquivos ou foco: $ARGUMENTS

1. Se não houver arquivos em $ARGUMENTS, use o diff não commitado: `git diff | python ai/gemini_bridge.py revisar - -c "<o que mudou>"`.
2. Caso contrário: `python ai/gemini_bridge.py revisar <arquivos> --foco "<foco>" -c "<o que mudou>"`.
3. Antes de dar a tarefa como pronta, confira cada ponto no código. A revisão do Gemini não substitui `npm test`, `npm run typecheck`, `npm run build` e `verificar`.
4. Ao terminar, diga ao Alfredo o que o Gemini apontou, o que foi aceito e o que foi rejeitado, e por quê.
