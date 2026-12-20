"""Compara o histórico registrado na homologação (supabase_migrations.schema_migrations) com os arquivos do repositório.

Uso: python -I comparar-migrations.py <historico.tsv> <pasta-main> <pasta-onda> <versao-detalhada> [<versao-referencia>]
  historico.tsv: version <TAB> name <TAB> ordem <TAB> statement em base64 (gerado pelo comparar-esquema-onda.sh)
  pasta-main / pasta-onda: arquivos .sql de origin/main e de origin/feat/onda1-dados (vazia no modo --sequencia-main; aí
  o arquivo da <versao-referencia> é o da main)
Conteúdo comparado por hash do texto normalizado (sem linhas de comentário, sem espaços, sem ';'). Nada do conteúdo é
impresso, exceto para <versao-detalhada>: lá sai a FORMA de cada statement (primeiras palavras), com textos entre
aspas e números trocados por marcadores. Com <versao-referencia>, diz se a <versao-detalhada> equivale a ela (texto
normalizado e lista de NOMES do que cada uma cria ou concede: funções, tabelas, políticas, grants e revokes).
Saída 0 = iguais; 1 = há diferenças (inclusive arquivo sem registro); 2 = erro de entrada ou erro interno.
"""
import base64
import hashlib
import os
import re
import sys
from collections import defaultdict


def normalizar(sql):
    linhas = [l for l in sql.splitlines() if not l.lstrip().startswith("--")]
    return re.sub(r"[\s;]+", "", "\n".join(linhas))


def h(txt):
    return hashlib.sha256(txt.encode("utf8")).hexdigest()[:12]


def forma(stmt):
    s = "\n".join(l for l in stmt.splitlines() if not l.lstrip().startswith("--"))
    s = re.sub(r"\$([A-Za-z_]*)\$.*?\$\1\$", "$<corpo>$", s, flags=re.S)
    s = re.sub(r"'(?:[^']|'')*'", "'<texto>'", s)
    s = re.sub(r"\b\d+(\.\d+)?\b", "<n>", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:110] + ("…" if len(s) > 110 else "")


def assinaturas(sql):
    """Nomes (sem valores) do que o SQL cria ou concede: funções, tabelas, políticas, grants e revokes."""
    s = "\n".join(l for l in sql.splitlines() if not l.lstrip().startswith("--")).lower()
    s = re.sub(r"\$([a-z_]*)\$.*?\$\1\$", "$<corpo>$", s, flags=re.S)
    r = set()
    for m in re.finditer(r"create\s+(?:or\s+replace\s+)?function\s+([\w.\"]+)\s*\(([^)]*)\)", s):
        r.add("função " + m.group(1) + "(" + re.sub(r"\s+", " ", m.group(2)).strip() + ")")
    for m in re.finditer(r"create\s+table\s+(?:if\s+not\s+exists\s+)?([\w.\"]+)", s):
        r.add("tabela " + m.group(1))
    for m in re.finditer(r"create\s+policy\s+([\w\"]+)\s+on\s+([\w.\"]+)", s):
        r.add("política " + m.group(2) + " " + m.group(1))
    for m in re.finditer(r"\b(grant|revoke)\s+([a-z, ]+?)\s+on\s+(function|table|schema)?\s*([\w.\"]+)[^;]*?\b(to|from)\s+([\w, \"]+)", s):
        r.add(f"{m.group(1)} {re.sub(r'\s+', ' ', m.group(2)).strip()} em {m.group(4)} {m.group(5)} "
              + ",".join(sorted(x.strip() for x in m.group(6).split(","))))
    return r


def equivalencia(v, sql_v, ref, sql_ref_reg, arq_ref, pasta_ref):
    print(f"== A {v} equivale à {ref}?")
    sql_arq = ""
    if arq_ref:
        nome = [f for f in os.listdir(pasta_ref) if f.startswith(ref + "_")][0]
        with open(os.path.join(pasta_ref, nome), encoding="utf8") as fh:
            sql_arq = fh.read()
    for rotulo, outro in (("arquivo da " + ref, sql_arq), ("registro da " + ref + " na homologação", sql_ref_reg)):
        if not outro:
            print(f"   {rotulo}: ausente")
            continue
        igual = h(normalizar(sql_v)) == h(normalizar(outro))
        a, b = assinaturas(sql_v), assinaturas(outro)
        print(f"   contra o {rotulo}: texto normalizado {'IGUAL' if igual else 'DIFERENTE'}; "
              f"{len(a)} itens na {v}, {len(b)} no outro; só na {v}: {len(a - b)}; só no outro: {len(b - a)}")
        for x in sorted(a - b):
            print(f"      só na {v}: {x}")
        for x in sorted(b - a):
            print(f"      só no outro: {x}")


def arquivos(pasta):
    r = {}
    for f in sorted(os.listdir(pasta)):
        m = re.match(r"^(\d{14})_(.+)\.sql$", f)
        if m:
            with open(os.path.join(pasta, f), encoding="utf8") as fh:
                r[m.group(1)] = (m.group(2), h(normalizar(fh.read())))
    return r


def main():
    if len(sys.argv) not in (5, 6):
        print(__doc__, file=sys.stderr)
        return 2
    hist, pmain, ponda, detalhe = sys.argv[1:5]
    ref = sys.argv[5] if len(sys.argv) == 6 else None
    stmts, nomes = defaultdict(list), {}
    with open(hist, encoding="utf8") as f:
        for linha in f:
            linha = linha.rstrip("\n")
            if not linha:
                continue
            v, nome, ordem, b64 = (linha.split("\t") + ["", "", ""])[:4]
            nomes[v] = nome
            if ordem:
                stmts[v].append((int(ordem), base64.b64decode(b64).decode("utf8") if b64 else ""))
    if not nomes:
        raise ValueError("histórico vazio")
    amain, aonda = arquivos(pmain), arquivos(ponda)
    if not amain:
        raise ValueError("nenhuma migration na pasta da main")
    dif = 0
    print("== Histórico da homologação × arquivos do repositório")
    for v in sorted(nomes):
        texto = "\n".join(s for _, s in sorted(stmts[v]))
        hh = h(normalizar(texto))
        n = len(stmts[v])
        achado = []
        for origem, mapa in (("main", amain), ("onda1-dados", aonda)):
            if v in mapa:
                nome_arq, ha = mapa[v]
                achado.append(f"{origem}: conteúdo {'IGUAL' if ha == hh else 'DIFERENTE'}"
                              f"{'' if nome_arq == nomes[v] else ', NOME DIFERENTE'}")
        if not achado:
            achado.append("SEM ARQUIVO no repositório (main nem onda1-dados)")
        ok = any("IGUAL" in a and "NOME" not in a for a in achado)
        dif += 0 if ok else 1
        print(f"   {v} {nomes[v]} ({n} statements): " + "; ".join(achado))
        if v == detalhe:
            print(f"   -- forma dos statements registrados em {v} (sem valores):")
            for o, s in sorted(stmts[v]):
                print(f"      {o:3}: {forma(s)}")
    if ref and detalhe in nomes:
        arq, pasta = (aonda.get(ref), ponda) if ref in aonda else (amain.get(ref), pmain)
        equivalencia(detalhe, "\n".join(s for _, s in sorted(stmts[detalhe])), ref,
                     "\n".join(s for _, s in sorted(stmts.get(ref, []))), arq, pasta_ref=pasta)
    faltam = sorted(set(amain) - set(nomes))
    faltam_onda = sorted(set(aonda) - set(amain) - set(nomes))
    print(f"-- arquivos da main sem registro na homologação: {len(faltam)} {' '.join(faltam)}")
    print(f"-- arquivos só da onda1-dados sem registro na homologação: {len(faltam_onda)} {' '.join(faltam_onda)}")
    dif += len(faltam) + len(faltam_onda)
    print(f"== Versões com diferença: {dif}")
    return 1 if dif else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # python -I ignora PYTHONIOENCODING; no Windows sairia cp1252
    sys.stderr.reconfigure(encoding="utf-8")
    try:
        sys.exit(main())
    except Exception as e:  # um traceback sairia com 1, igual a "há diferenças"; a mensagem não traz conteúdo
        print(f"erro de entrada: {type(e).__name__}", file=sys.stderr)
    sys.exit(2)
