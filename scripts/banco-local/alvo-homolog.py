"""Identifica o alvo da HOMOLOG_DB_URL ANTES de qualquer conexão (parecer GOV-01 sobre o PR 0, 19/12).

Uso: HOMOLOG_DB_URL=... python -I alvo-homolog.py <supabase-alvo.sh>
A URL vem só do ambiente. As refs conhecidas (homologação e produção) vêm do supabase-alvo.sh, que é a fonte única.
Aceita SÓ a homologação conhecida, em uma de duas formas:
  db.<ref>.supabase.co com usuário postgres, ou *.pooler.supabase.com com usuário postgres.<ref>; porta 5432 (sessão).
Recusa a produção (a ref dela em qualquer parte da URL) e todo alvo desconhecido, inclusive parâmetro na URL: a libpq
deixa "?host=" trocar o servidor depois da conferência.
Saída 0: seis linhas (host, porta, usuário, banco, ref, senha), para o chamador guardar em variáveis, nunca imprimir.
Saída 2: recusado, com o motivo em stderr, sem nenhum valor da URL.
"""
import os
import re
import sys
from urllib.parse import unquote, urlsplit


class Recusa(Exception):
    pass


def refs(caminho):
    with open(caminho, encoding="utf8") as f:
        texto = f.read()
    achadas = []
    for nome in ("REF_HOMOLOG_CONHECIDO", "REF_PRODUCAO"):
        r = re.findall(r"^" + nome + r"=([a-z]{20})(?=\s|$)", texto, flags=re.M)
        if len(r) != 1:
            raise Recusa(f"{nome} não está definida uma única vez no supabase-alvo.sh")
        achadas.append(r[0])
    if achadas[0] == achadas[1]:
        raise Recusa("as refs conhecidas da homologação e da produção são iguais no supabase-alvo.sh")
    return achadas


def alvo(url, homolog, producao):
    if not url:
        raise Recusa("HOMOLOG_DB_URL vazia")
    if producao in url.lower() or producao in unquote(url).lower():
        raise Recusa("o alvo é a PRODUÇÃO")
    try:
        u = urlsplit(url)
        host, porta, usuario, senha = u.hostname or "", u.port, unquote(u.username or ""), unquote(u.password or "")
    except ValueError:
        raise Recusa("a URL não pôde ser interpretada (caractere especial na senha vai codificado, %XX)") from None
    if u.scheme not in ("postgres", "postgresql") or not host or not usuario:
        raise Recusa("formato diferente de postgres[ql]://usuario:senha@host:porta/banco")
    if not senha:
        raise Recusa("a URL não tem senha")
    if u.query or u.fragment or "?" in url or "#" in url:
        raise Recusa("a URL tem parâmetro ou fragmento (a libpq aceitaria trocar o servidor por ali)")
    if any(ord(c) < 32 or ord(c) == 127 for c in usuario + senha + host):
        raise Recusa("a URL tem caractere de controle")
    direta = host == f"db.{homolog}.supabase.co" and usuario == "postgres"
    pooler = re.fullmatch(r"[a-z0-9-]+\.pooler\.supabase\.com", host) and usuario == f"postgres.{homolog}"
    if not (direta or pooler):
        raise Recusa("alvo DESCONHECIDO: host e usuário não são os da homologação conhecida")
    if porta not in (None, 5432):
        raise Recusa("porta diferente de 5432 (o modo transação do pooler não guarda a trava de somente leitura)")
    if u.path != "/postgres":
        raise Recusa("banco diferente de postgres")
    return [host, "5432", usuario, "postgres", homolog, senha]


def main():
    if len(sys.argv) != 2:
        raise Recusa("uso: alvo-homolog.py <supabase-alvo.sh>")
    partes = alvo(os.environ.get("HOMOLOG_DB_URL", ""), *refs(sys.argv[1]))
    sys.stdout.buffer.write("".join(p + "\n" for p in partes).encode("utf8"))   # \n puro também no Windows


if __name__ == "__main__":
    sys.stderr.reconfigure(encoding="utf-8")
    try:
        main()
    except Recusa as e:
        print(f"alvo recusado: {e}", file=sys.stderr)
        sys.exit(2)
    except Exception as e:  # nunca um traceback, que poderia trazer a URL
        print(f"alvo recusado: erro interno ({type(e).__name__})", file=sys.stderr)
        sys.exit(2)
