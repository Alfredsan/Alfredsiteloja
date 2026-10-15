#!/usr/bin/env python
"""Ponte Claude Code <-> Gemini.

Envia uma pergunta (e, se quiser, arquivos do projeto) ao Gemini e imprime a
resposta no stdout. Cada consulta fica registrada em ai/logs/.

Uso:
  python ai/gemini_bridge.py perguntar "Qual a melhor forma de ...?" [-f arquivo ...]
  python ai/gemini_bridge.py revisar src/lib/pricing.ts [-f outro.ts] [--foco "arredondamento"]
  python ai/gemini_bridge.py validar src/data/cardapio.json [--regras "preço > 0, sem ids repetidos"]
  git diff | python ai/gemini_bridge.py revisar -      (lê o diff pela entrada padrão)
  python ai/gemini_bridge.py modelos                   (lista os modelos da sua conta)

Provedor (IA_PROVEDOR ou --provedor em qualquer comando):
  router   Perplexity Router API: um só endpoint/chave para modelos de Google, Anthropic,
           OpenAI, xAI e Perplexity (troca de modelo = trocar o slug "criador/modelo").
  gemini   API do Gemini direto (padrão do projeto).
  Sem nada definido: usa "gemini". "router" só quando pedido com IA_PROVEDOR=router ou -p router.

Configuração (variável de ambiente ou .env.local na raiz do projeto; o .env não é lido):
  Router:
    PERPLEXITY_API_KEY    chave da API (console.perplexity.ai)
    ROUTER_MODEL          slug do modelo principal (ex.: google/gemini-...). Veja os válidos com `modelos`.
    ROUTER_MODEL_RESERVA  slug usado se o principal estiver lotado ou fora do seu plano (opcional)
  Gemini direto:
    GEMINI_API_KEY        chave da API
    GEMINI_MODEL          modelo principal (padrão: gemini-3.8-flash)
    GEMINI_MODEL_RESERVA  usado se o principal estiver lotado (padrão: gemini-3.5-flash-lite)
"""
from __future__ import annotations

import argparse
import datetime as dt
import fnmatch
import os
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PASTA_PROMPTS = RAIZ / "ai" / "prompts"
PASTA_LOGS = RAIZ / "ai" / "logs"
MODELO_PADRAO = "gemini-3.8-flash"
MODELO_RESERVA = "gemini-3.5-flash-lite"   # usado quando o principal está lotado

# Perplexity Router API (compatível com o SDK da OpenAI). ROUTER_BASE_URL só existe para testes.
ROUTER_URL = os.environ.get("ROUTER_BASE_URL") or "https://api.perplexity.ai/router/v1"
ESPERA_MAXIMA_429 = 60   # segundos; acima disso não vale a pena esperar o Retry-After

LIMITE_POR_ARQUIVO = 200_000   # caracteres
LIMITE_TOTAL = 600_000         # caracteres somando todos os anexos

# Nunca enviar ao Gemini: segredos, chaves e dependências.
BLOQUEADOS = [
    ".env*", "*.pem", "*.key", "*.p12", "*.pfx", "id_rsa*",
    "*secret*", "*segredo*", "*credentials*", "*service-account*",
]
PASTAS_BLOQUEADAS = {"node_modules", ".git", ".next"}
EXEMPLOS_LIBERADOS = {".env.example"}

INSTRUCAO_BASE = (
    "Você é um revisor sênior trabalhando em dupla com o Claude (outro assistente de IA) "
    "no projeto 'Pizzaria Chefe Paulista': cardápio digital em Next.js 15 + TypeScript + "
    "Tailwind, migrado de um HTML original sem refazer o design. "
    "Sua resposta será lida pelo Claude, que decide o que aplicar. Seja direto, técnico e em "
    "português do Brasil. Aponte incertezas como incertezas. Não invente APIs nem arquivos "
    "que você não viu."
)


def erro(msg: str, codigo: int = 1) -> None:
    print(f"[gemini_bridge] ERRO: {msg}", file=sys.stderr)
    sys.exit(codigo)


def carregar_env() -> None:
    """Lê só o .env.local da raiz (sem sobrescrever variáveis já definidas).
    O .env não é lido de propósito: a chave do Gemini fica no .env.local."""
    for nome in (".env.local",):
        arq = RAIZ / nome
        if not arq.is_file():
            continue
        for linha in arq.read_text(encoding="utf-8-sig").splitlines():  # utf-8-sig: tira BOM do Windows
            linha = linha.strip()
            if not linha or linha.startswith("#") or "=" not in linha:
                continue
            chave, valor = linha.split("=", 1)
            chave = chave.strip()
            valor = valor.strip().strip('"').strip("'")
            if chave and valor and chave not in os.environ:
                os.environ[chave] = valor


def arquivo_bloqueado(caminho: Path) -> bool:
    if caminho.name in EXEMPLOS_LIBERADOS:
        return False
    if any(parte in PASTAS_BLOQUEADAS for parte in caminho.parts):
        return True
    # confere cada parte do caminho: pega também pastas tipo secrets/ ou credenciais/
    return any(fnmatch.fnmatch(parte.lower(), padrao) for parte in caminho.parts for padrao in BLOQUEADOS)


def ler_anexos(caminhos: list[str]) -> list[tuple[str, str]]:
    anexos: list[tuple[str, str]] = []
    total = 0
    for c in caminhos:
        if c == "-":
            if sys.stdin.isatty():
                erro("'-' pede conteúdo pela entrada padrão (ex.: git diff | ...), mas nada foi enviado.")
            # bytes em UTF-8: no Windows o stdin padrão é cp1252 e estragaria acentos do diff
            conteudo = sys.stdin.buffer.read().decode("utf-8", errors="replace")
            if not conteudo.strip():
                erro("entrada padrão (stdin) vazia; nada a revisar.")
            rotulo = "entrada padrão (stdin)"
        else:
            p = Path(c).expanduser()
            if not p.is_absolute():
                p = (Path.cwd() / p).resolve()
            if not p.is_file():
                erro(f"arquivo não encontrado: {c}")
            if arquivo_bloqueado(p):
                erro(f"'{c}' BLOQUEADO: arquivos .env* e segredos nunca são enviados ao Gemini. Nada foi enviado.")
            try:
                conteudo = p.read_text(encoding="utf-8")
            except UnicodeDecodeError:
                erro(f"'{c}' não é texto UTF-8 (imagem ou binário?). Envie só arquivos de texto.")
            try:
                rotulo = str(p.relative_to(RAIZ)).replace("\\", "/")
            except ValueError:
                rotulo = str(p)
        if len(conteudo) > LIMITE_POR_ARQUIVO:
            erro(f"'{c}' tem {len(conteudo):,} caracteres (limite {LIMITE_POR_ARQUIVO:,}). Envie um trecho.")
        total += len(conteudo)
        if total > LIMITE_TOTAL:
            erro(f"anexos somam mais de {LIMITE_TOTAL:,} caracteres. Divida a consulta.")
        anexos.append((rotulo, conteudo))
    return anexos


def instrucao_do_modo(modo: str) -> str:
    arq = PASTA_PROMPTS / f"{modo}.md"
    extra = arq.read_text(encoding="utf-8") if arq.is_file() else ""
    return f"{INSTRUCAO_BASE}\n\n{extra}".strip()


def montar_pedido(args: argparse.Namespace, anexos: list[tuple[str, str]]) -> str:
    partes: list[str] = []
    if args.modo == "perguntar":
        partes.append(f"## Pergunta\n{args.texto}")
    elif args.modo == "revisar":
        partes.append("## Pedido\nRevise o código abaixo.")
        if args.foco:
            partes.append(f"Foco especial: {args.foco}")
    elif args.modo == "validar":
        partes.append("## Pedido\nValide os dados abaixo.")
        if args.regras:
            partes.append(f"Regras que os dados devem cumprir: {args.regras}")
    if getattr(args, "contexto", None):
        partes.append(f"## Contexto dado pelo Claude\n{args.contexto}")
    for rotulo, conteudo in anexos:
        partes.append(f"## Arquivo: {rotulo}\n```\n{conteudo}\n```")
    return "\n\n".join(partes)


def chamar_gemini(modelos: list[str], instrucao: str, pedido: str, temperatura: float) -> tuple[str, str]:
    """Tenta cada modelo em ordem; passa para o próximo se o atual estiver lotado ou indisponível."""
    try:
        from google import genai
        from google.genai import types
    except ImportError:
        erro("SDK do Gemini não instalado. Rode: pip install -r ai/requirements.txt")

    client = genai.Client()  # lê GEMINI_API_KEY do ambiente
    config = types.GenerateContentConfig(system_instruction=instrucao, temperature=temperatura)
    sinais_temporarios = ("429", "500", "503", "UNAVAILABLE", "RESOURCE_EXHAUSTED", "high demand", "overloaded")

    ultima_falha: Exception | None = None
    for modelo in modelos:
        for tentativa in range(2):
            try:
                resp = client.models.generate_content(model=modelo, contents=pedido, config=config)
                texto = (resp.text or "").strip()
                if not texto:
                    erro("o Gemini devolveu resposta vazia (pode ter sido bloqueada por filtro).", 3)
                return texto, modelo
            except Exception as exc:  # noqa: BLE001 - o SDK usa várias classes de erro
                ultima_falha = exc
                msg = str(exc)
                aposentado = "no longer available" in msg or "NOT_FOUND" in msg or "404" in msg
                temporario = any(c in msg for c in sinais_temporarios)
                if aposentado:
                    print(f"[gemini_bridge] modelo {modelo} indisponível para a sua conta.", file=sys.stderr)
                    break
                if not temporario:
                    erro(f"chamada ao Gemini falhou ({modelo}): {exc}", 2)
                if tentativa == 0:
                    print(f"[gemini_bridge] {modelo} ocupado, tentando de novo em 3s...", file=sys.stderr)
                    time.sleep(3)
        if modelo != modelos[-1]:
            print(f"[gemini_bridge] trocando para o modelo reserva.", file=sys.stderr)
    erro(f"nenhum modelo respondeu. Última falha: {ultima_falha}", 2)
    return "", ""  # inalcançável


def listar_modelos() -> None:
    try:
        from google import genai
    except ImportError:
        erro("SDK do Gemini não instalado. Rode: pip install -r ai/requirements.txt")
    client = genai.Client()
    for m in client.models.list():
        acoes = getattr(m, "supported_actions", None) or []
        if not acoes or "generateContent" in acoes:
            print(m.name.removeprefix("models/"))


# ---------------------------------------------------------------- Perplexity Router API

def cliente_router():
    try:
        from openai import OpenAI
    except ImportError:
        erro("SDK da OpenAI não instalado (usado pelo Router). Rode: pip install -r ai/requirements.txt")
    # max_retries=0: as novas tentativas ficam por nossa conta, respeitando o Retry-After.
    return OpenAI(api_key=os.environ["PERPLEXITY_API_KEY"], base_url=ROUTER_URL, max_retries=0, timeout=180)


def mensagem_da_api(exc: Exception) -> str:
    """Tira a mensagem do envelope {"error": {"message": ...}} sem expor cabeçalhos nem a chave."""
    corpo = getattr(exc, "body", None)
    if isinstance(corpo, dict):
        detalhe = corpo.get("error", corpo)
        if isinstance(detalhe, dict) and detalhe.get("message"):
            return str(detalhe["message"])
    return getattr(exc, "message", None) or exc.__class__.__name__


def segundos_retry_after(exc: Exception, padrao: float = 3.0) -> float:
    resposta = getattr(exc, "response", None)
    valor = resposta.headers.get("retry-after") if resposta is not None else None
    try:
        return max(0.0, float(valor)) if valor is not None else padrao
    except ValueError:
        return padrao


def slugs_router() -> list[str]:
    return [m.id for m in cliente_router().models.list()]


def chamar_router(modelos: list[str], instrucao: str, pedido: str, temperatura: float) -> tuple[str, str]:
    """Chat Completions no Router. Passa para o modelo reserva se o atual estiver lotado,
    fora do catálogo (400 de modelo) ou fora do plano da conta (402)."""
    import openai

    client = cliente_router()
    mensagens = [{"role": "system", "content": instrucao}, {"role": "user", "content": pedido}]
    ultima_falha = ""
    for modelo in modelos:
        for tentativa in range(2):
            try:
                resp = client.chat.completions.create(model=modelo, messages=mensagens, temperature=temperatura)
            except openai.AuthenticationError:
                erro("Router recusou a chave (401). Confira PERPLEXITY_API_KEY; se ela vazou, gere outra no console.perplexity.ai.", 2)
            except openai.PermissionDeniedError as exc:
                erro(f"Router negou acesso (403): {mensagem_da_api(exc)}. O Router está em preview privado: "
                     "peça acesso em api@perplexity.ai.", 2)
            except openai.APIStatusError as exc:
                status = exc.status_code
                ultima_falha = f"{status} {mensagem_da_api(exc)}"
                if status == 402:
                    print(f"[gemini_bridge] {modelo} não está liberado no plano da sua conta (402).", file=sys.stderr)
                    break
                if status == 400:
                    msg = mensagem_da_api(exc)
                    if "model" in msg.lower():
                        print(f"[gemini_bridge] {modelo} recusado: {msg}. Veja os slugs válidos com `modelos`.", file=sys.stderr)
                        break
                    erro(f"pedido inválido (400) para {modelo}: {msg}", 2)
                if status == 429 or status >= 500:
                    espera = segundos_retry_after(exc)
                    if tentativa == 0 and espera <= ESPERA_MAXIMA_429:
                        print(f"[gemini_bridge] {modelo} ocupado ({status}), tentando de novo em {espera:g}s...", file=sys.stderr)
                        time.sleep(espera)
                        continue
                    break
                erro(f"chamada ao Router falhou ({modelo}): {ultima_falha}", 2)
            except openai.APIConnectionError as exc:
                ultima_falha = f"sem conexão: {exc.__class__.__name__}"
                if tentativa == 0:
                    print("[gemini_bridge] falha de conexão com o Router, tentando de novo em 3s...", file=sys.stderr)
                    time.sleep(3)
                    continue
                break
            else:
                texto = (resp.choices[0].message.content or "").strip()
                if not texto:
                    erro(f"o Router devolveu resposta vazia (finish_reason={resp.choices[0].finish_reason}).", 3)
                if resp.usage:
                    print(f"[gemini_bridge] tokens: entrada {resp.usage.prompt_tokens}, saída {resp.usage.completion_tokens}",
                          file=sys.stderr)
                return texto, modelo
        if modelo != modelos[-1]:
            print("[gemini_bridge] trocando para o modelo reserva.", file=sys.stderr)
    erro(f"nenhum modelo respondeu no Router. Última falha: {ultima_falha}", 2)
    return "", ""  # inalcançável


def listar_modelos_router() -> None:
    for m in cliente_router().models.list():
        preco = getattr(m, "pricing", None) or {}
        if isinstance(preco, dict) and "input" in preco:
            print(f"{m.id}  (US$ {preco.get('input')} entrada / {preco.get('output')} saída por 1M tokens)")
        else:
            print(m.id)


def provedor_escolhido(args: argparse.Namespace) -> str:
    escolha = (args.provedor or os.environ.get("IA_PROVEDOR") or "").strip().lower()
    if not escolha:
        escolha = "gemini"
    if escolha not in ("router", "gemini"):
        erro(f"provedor desconhecido: {escolha!r} (use 'router' ou 'gemini').")
    return escolha


def registrar(modo: str, modelo: str, pedido: str, resposta: str) -> Path:
    PASTA_LOGS.mkdir(parents=True, exist_ok=True)
    agora = dt.datetime.now()
    arq = PASTA_LOGS / f"{agora:%Y%m%d-%H%M%S}-{modo}.md"
    arq.write_text(
        f"# Consulta ao Gemini: {modo}\n\n"
        f"- Data: {agora:%Y-%m-%d %H:%M:%S}\n- Modelo: {modelo}\n\n"
        f"## Enviado\n\n{pedido}\n\n## Resposta\n\n{resposta}\n",
        encoding="utf-8",
    )
    return arq


def main() -> None:
    for fluxo in (sys.stdout, sys.stderr):  # acentos certos no console do Windows
        try:
            fluxo.reconfigure(encoding="utf-8")
        except AttributeError:
            pass

    parser = argparse.ArgumentParser(description="Consulta o Gemini como segunda opinião.")
    sub = parser.add_subparsers(dest="modo", required=True)

    def comuns(p: argparse.ArgumentParser) -> None:
        p.add_argument("-f", "--arquivo", action="append", default=[], help="anexa um arquivo (repita para vários; '-' = stdin)")
        p.add_argument("-c", "--contexto", help="contexto extra (o que mudou, o que se espera)")
        p.add_argument("-m", "--modelo", help="sobrescreve o modelo nesta chamada (sem reserva)")
        p.add_argument("-p", "--provedor", choices=["router", "gemini"], help="sobrescreve IA_PROVEDOR")
        p.add_argument("-t", "--temperatura", type=float, default=0.2)
        p.add_argument("--sem-log", action="store_true", help="não grava em ai/logs/")

    p = sub.add_parser("perguntar", help="segunda opinião livre")
    p.add_argument("texto")
    comuns(p)

    p = sub.add_parser("revisar", help="revisão de código")
    p.add_argument("alvos", nargs="+", help="arquivos a revisar ('-' = diff pela entrada padrão)")
    p.add_argument("--foco", help="aspecto a priorizar na revisão")
    comuns(p)

    p = sub.add_parser("validar", help="validação de dados (JSON, CSV...)")
    p.add_argument("alvos", nargs="+")
    p.add_argument("--regras", help="regras que os dados devem cumprir")
    comuns(p)

    p = sub.add_parser("modelos", help="lista os modelos disponíveis na sua conta")
    p.add_argument("-p", "--provedor", choices=["router", "gemini"], help="sobrescreve IA_PROVEDOR")

    args = parser.parse_args()
    carregar_env()
    provedor = provedor_escolhido(args)
    if provedor == "router":
        if not os.environ.get("PERPLEXITY_API_KEY"):
            erro("PERPLEXITY_API_KEY não definida. Crie a chave em https://console.perplexity.ai e defina no "
                 "seu terminal (ex.: setx PERPLEXITY_API_KEY \"...\") ou no .env.local. Não cole a chave em chats.")
    elif not os.environ.get("GEMINI_API_KEY") and not os.environ.get("GOOGLE_API_KEY"):
        erro("GEMINI_API_KEY não definida (variável de ambiente ou .env.local na raiz).")

    if args.modo == "modelos":
        listar_modelos_router() if provedor == "router" else listar_modelos()
        return

    anexos = ler_anexos(getattr(args, "alvos", []) + args.arquivo)
    if provedor == "router":
        principal = args.modelo or os.environ.get("ROUTER_MODEL")
        if not principal:
            google = [s for s in slugs_router() if s.startswith("google/")]
            sugestao = ", ".join(google) or "(nenhum google/* no seu catálogo; rode `modelos`)"
            erro(f"defina ROUTER_MODEL com um slug do seu catálogo. Opções do Google: {sugestao}")
        reserva = os.environ.get("ROUTER_MODEL_RESERVA") or principal
    else:
        principal = args.modelo or os.environ.get("GEMINI_MODEL") or MODELO_PADRAO
        reserva = os.environ.get("GEMINI_MODEL_RESERVA") or MODELO_RESERVA
    modelos = [principal] if args.modelo or reserva == principal else [principal, reserva]
    pedido = montar_pedido(args, anexos)
    chamar = chamar_router if provedor == "router" else chamar_gemini
    resposta, modelo = chamar(modelos, instrucao_do_modo(args.modo), pedido, args.temperatura)

    print(resposta)
    if not args.sem_log:
        log = registrar(args.modo, f"{modelo} (via {provedor})", pedido, resposta)
        print(f"\n[gemini_bridge] {provedor} | modelo: {modelo} | log: {log.relative_to(RAIZ)}", file=sys.stderr)


if __name__ == "__main__":
    main()
