"""Compara dois catálogos gerados por esquema-catalogo.sql (18/12).

Uso: python -I comparar-esquema.py <local.tsv> <homolog.tsv>
Imprime só NOMES de objetos e de atributos. Atributos de comportamento curtos (booleanos, tipo, comando, papéis,
dono) saem com os dois valores; código (atributos *_md5) sai só como "difere". Nenhum dado de tabela entra aqui.
Saída 0 = iguais; 1 = há diferenças; 2 = erro de entrada.
"""
import sys
from collections import defaultdict

MOSTRA_VALOR = {"tipo", "rls", "rls_forcada", "opcoes", "dono", "not_null", "identidade_gerada", "linguagem",
                "security_definer", "volatilidade", "retorno", "permissiva", "comando", "papeis", "login", "herda",
                "bypassrls", "superuser", "createrole_createdb", "membro_de", "esquema", "existe", "config"}
GRANTS = {"grant_esquema", "grant_tabela", "grant_sequencia", "grant_funcao", "grant_coluna_explicito",
          "privilegio_padrao"}


def ler(caminho):
    fatos = {}
    with open(caminho, encoding="utf8") as f:
        for linha in f:
            linha = linha.rstrip("\n")
            if not linha:
                continue
            partes = linha.split("\t")
            if len(partes) != 4:
                print(f"linha inesperada em {caminho}: {len(partes)} campos", file=sys.stderr)
                sys.exit(2)
            cat, obj, atr, val = partes
            if cat == "guarda":
                continue
            fatos[(cat, obj, atr)] = val
    return fatos


def main():
    if len(sys.argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    local, homolog = ler(sys.argv[1]), ler(sys.argv[2])
    objs_l = {(c, o) for c, o, _ in local}
    objs_h = {(c, o) for c, o, _ in homolog}
    dif = 0

    # 1. por NOME (objeto só de um lado). Grants de um papel/objeto ausente ficam só na seção do objeto.
    so_l = sorted(k for k in objs_l - objs_h if k[0] not in GRANTS)
    so_h = sorted(k for k in objs_h - objs_l if k[0] not in GRANTS)
    print("== 1. Diferenças por NOME")
    for titulo, conj in (("só no banco local (main + onda)", so_l), ("só na homologação", so_h)):
        print(f"-- {titulo}: {len(conj)}")
        for c, o in conj:
            print(f"   {c:12} {o}")
        dif += len(conj)

    # 2. por COMPORTAMENTO (mesmo objeto, atributo diferente)
    print("== 2. Diferenças por COMPORTAMENTO (mesmo nome)")
    por_cat = defaultdict(list)
    for chave in sorted(set(local) | set(homolog)):
        c, o, a = chave
        if (c, o) not in objs_l or (c, o) not in objs_h:
            continue
        vl, vh = local.get(chave, "(ausente)"), homolog.get(chave, "(ausente)")
        if vl == vh:
            continue
        if c in GRANTS:
            por_cat[c].append(f"{o} {a}: local={vl} homolog={vh}")
        elif a.endswith("_md5"):
            por_cat[c].append(f"{o}: {a[:-4]} difere")
        elif a in MOSTRA_VALOR:
            por_cat[c].append(f"{o}: {a} local={vl} homolog={vh}")
        else:
            por_cat[c].append(f"{o}: {a} difere")
    for c in sorted(por_cat):
        print(f"-- {c}: {len(por_cat[c])}")
        for item in por_cat[c]:
            print(f"   {item}")
        dif += len(por_cat[c])

    # 3. grants de objetos/papéis que só existem de um lado (resumo por contagem, sem listar)
    g_l = sum(1 for (c, o, a), v in local.items() if c in GRANTS and (c, o) not in objs_h and v == "true")
    g_h = sum(1 for (c, o, a), v in homolog.items() if c in GRANTS and (c, o) not in objs_l and v == "true")
    print(f"== 3. Grants concedidos em objetos/papéis de um lado só: local={g_l} homolog={g_h} (ver seção 1)")
    print(f"== Total de diferenças: {dif}")
    return 1 if dif else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # python -I ignora PYTHONIOENCODING; no Windows sairia cp1252
    sys.exit(main())
