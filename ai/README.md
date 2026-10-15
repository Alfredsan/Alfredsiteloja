# Ponte Claude Code ↔ Gemini

O Claude Code escreve o código; quando precisa de uma segunda opinião, roda `ai/gemini_bridge.py`,
lê a resposta e decide o que aproveitar. As regras de quando e como consultar estão no `CLAUDE.md`.

## Instalar (uma vez)

```powershell
pip install -r ai/requirements.txt
python ai/gemini_bridge.py modelos      # confirma chave e lista os modelos da sua conta
```

## Provedor: Perplexity Router (padrão quando há chave) ou Gemini direto

A ponte fala com dois provedores. Os comandos são os mesmos nos dois.

- **gemini** (padrão do projeto): API do Gemini direto, com a chave em `GEMINI_API_KEY` no `.env.local`.
- **router** (opcional, só se pedido): [Perplexity Router API](https://docs.perplexity.ai/docs/gateway/quickstart).
  Usa `PERPLEXITY_API_KEY`. Só entra com `IA_PROVEDOR=router` no `.env.local` ou `-p router` numa chamada.

A ponte **não lê o `.env`**, só o `.env.local`. Não crie nem edite `.env*` pelo Claude Code.

Configurar o Router (no seu PowerShell, nunca colar a chave em chat):

```powershell
setx PERPLEXITY_API_KEY "sua-chave"          # vale para terminais abertos depois disso
# abra um terminal novo e liste os slugs que a SUA chave pode usar:
python ai/gemini_bridge.py modelos -p router
setx ROUTER_MODEL "google/<slug-da-lista>"   # modelo principal
setx ROUTER_MODEL_RESERVA "<outro-slug>"     # opcional: usado se o principal lotar
```

A lista do `modelos` é também a lista do que é permitido: slug fora dela dá erro 400; modelo fora do plano
da conta dá 402. Nos dois casos a ponte tenta o reserva. Em 429 (lotado) ela espera o `Retry-After`
e tenta de novo uma vez. 401 = chave errada; se a chave vazar, gere outra no console.perplexity.ai.

### Gemini direto

A chave vem da variável `GEMINI_API_KEY` do `.env.local` (ou do ambiente do terminal).
Modelos: `gemini-3.8-flash` por padrão; se estiver lotado, cai sozinho no `gemini-3.5-flash-lite`.
Para trocar: `GEMINI_MODEL=...` e `GEMINI_MODEL_RESERVA=...` no `.env.local`, ou `-m <modelo>` numa chamada (sem reserva).

## Modos

| Comando | Para quê |
|---|---|
| `python ai/gemini_bridge.py perguntar "..." [-f arq]` | segunda opinião livre |
| `python ai/gemini_bridge.py revisar arq1 arq2 [--foco "..."]` | revisão de código |
| `git diff \| python ai/gemini_bridge.py revisar -` | revisão do que não foi commitado |
| `python ai/gemini_bridge.py validar src/data/cardapio.json [--regras "..."]` | validação de dados |

Opções comuns: `-c "contexto"`, `-m modelo`, `-p router|gemini`, `-t temperatura` (padrão 0.2), `--sem-log`.
No PowerShell, `.\scripts\gemini.ps1` aceita os mesmos argumentos.

## Proteções

- Recusa `.env*`, `*.key`, `*.pem`, arquivos com "secret"/"credentials" no nome, `node_modules`, `.git`.
- Limite de 200 mil caracteres por arquivo e 600 mil por consulta.
- Tenta de novo sozinha em erro temporário (429/503).
- Toda consulta vai para `ai/logs/` (fora do git): o que foi enviado e o que voltou.

Os modelos de resposta de cada modo ficam em `ai/prompts/` e podem ser editados à vontade.
