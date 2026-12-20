"""Compara dois catálogos gerados por esquema-catalogo.sql (18/12).

Uso: python -I comparar-esquema.py <local.tsv> <homolog.tsv>
Imprime só NOMES de objetos e de atributos. Atributos de comportamento curtos (booleanos, tipo, comando, papéis,
dono) saem com os dois valores; código (atributos *_md5) sai só como "difere". Nenhum dado de tabela entra aqui.
Saída 0 = iguais; 1 = há diferenças; 2 = erro de entrada (arquivo ausente, linha malformada, catálogo vazio, sem a guarda
READ ONLY ou sem inventário de namespaces, ou qualquer erro interno). Erro nunca sai como 0 nem como 1.
"""
import sys
from collections import defaultdict

MOSTRA_VALOR = {"tipo", "rls", "rls_forcada", "opcoes", "dono", "not_null", "identidade_gerada", "linguagem",
                "security_definer", "volatilidade", "retorno", "permissiva", "comando", "papeis", "login", "herda",
                "bypassrls", "superuser", "createrole_createdb", "membro_de", "esquema", "existe", "config", "classe"}
GRANTS = {"grant_esquema", "grant_tabela", "grant_sequencia", "grant_funcao", "grant_coluna",
          "grant_coluna_explicito", "acl_esquema", "acl_relacao", "acl_funcao", "privilegio_padrao"}
# ACLs explícitas: só existe linha quando algum papel recebeu algo, então a ausência de um lado é diferença.
SO_QUANDO_CONCEDIDO = {"grant_coluna_explicito", "acl_esquema", "acl_relacao", "acl_funcao", "privilegio_padrao"}


class ErroDeEntrada(Exception):
    pass


def ler(caminho):
    fatos, guarda = {}, False
    with open(caminho, encoding="utf8") as f:
        for linha in f:
            linha = linha.rstrip("\n")
            if not linha:
                continue
            partes = linha.split("\t")
            if len(partes) != 4:
                raise ErroDeEntrada(f"linha inesperada: {len(partes)} campos")
            cat, obj, atr, val = partes
            if cat == "guarda":
                guarda = guarda or (obj, atr, val) == ("transacao", "read_only", "on")
                continue
            fatos[(cat, obj, atr)] = val
    if not guarda:
        raise ErroDeEntrada("catálogo sem a guarda READ ONLY")
    if not any(c == "namespace" for c, _, _ in fatos):
        raise ErroDeEntrada("catálogo sem o inventário de namespaces")
    return fatos


def alvo_do_grant(obj):
    """Objeto de um fato de grant ("papel em objeto"); None para o que não tem essa forma (privilégio padrão)."""
    return obj.split(" em ", 1)[1] if " em " in obj else None


def main():
    if len(sys.argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    local, homolog = ler(sys.argv[1]), ler(sys.argv[2])
    objs_l = {(c, o) for c, o, _ in local}
    objs_h = {(c, o) for c, o, _ in homolog}
    dif = 0

    # 0. inventário de namespaces dos dois lados (os da plataforma também contam: cada diferença pede explicação)
    ns_l = {o: v for (c, o, _), v in local.items() if c == "namespace"}
    ns_h = {o: v for (c, o, _), v in homolog.items() if c == "namespace"}
    print(f"== 0. Inventário de namespaces: local={len(ns_l)} homolog={len(ns_h)}")
    for o in sorted(set(ns_l) | set(ns_h)):
        onde = "nos dois" if o in ns_l and o in ns_h else ("SÓ NO LOCAL" if o in ns_l else "SÓ NA HOMOLOGAÇÃO")
        print(f"   {o} ({ns_l.get(o) or ns_h.get(o)}): {onde}")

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
    nomes_l = {o for c, o in objs_l if c not in GRANTS}
    nomes_h = {o for c, o in objs_h if c not in GRANTS}
    um_lado_l = um_lado_h = 0
    for chave in sorted(set(local) | set(homolog)):
        c, o, a = chave
        if (c, o) not in objs_l or (c, o) not in objs_h:
            # Grant que só um lado tem: se o objeto existe nos dois, é diferença de privilégio (ex.: PUBLIC ou um papel
            # fora da lista recebeu algo). Se o objeto, ou o papel, só existe de um lado, já está contado na seção 1.
            if c not in GRANTS:
                continue
            obj = alvo_do_grant(o)
            comum = c == "privilegio_padrao" or (obj in nomes_l and obj in nomes_h)
            if not (comum and c in SO_QUANDO_CONCEDIDO):
                um_lado_l += chave in local and local[chave] != "false"
                um_lado_h += chave in homolog and homolog[chave] != "false"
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
    print(f"== 3. Grants concedidos em objetos/papéis de um lado só: local={um_lado_l} homolog={um_lado_h} (ver seção 1)")
    print(f"== Total de diferenças: {dif}")
    return 1 if dif else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # python -I ignora PYTHONIOENCODING; no Windows sairia cp1252
    sys.stderr.reconfigure(encoding="utf-8")
    try:
        sys.exit(main())
    except ErroDeEntrada as e:
        print(f"erro de entrada: {e}", file=sys.stderr)
    except Exception as e:  # um traceback sairia com 1, igual a "há diferenças"
        print(f"erro de entrada: {type(e).__name__}", file=sys.stderr)
    sys.exit(2)
