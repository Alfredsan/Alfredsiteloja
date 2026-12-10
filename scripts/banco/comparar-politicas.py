"""Compara uma leitura das políticas (CSV) com a referência montada das migrations (#93, 09/12).

Uso: python -I scripts/banco/comparar-politicas.py LEITURA.csv [--referencia supabase/conferencia/referencia-politicas.csv]

- A LEITURA pode ter a coluna schemaname (saída do supabase/conferencia/politicas.sql) ou não ter (exportação do
  SQL Editor com "where schemaname = 'public'"); sem ela, a leitura conta como só do public e a referência é filtrada.
- Compara as 7 colunas: tablename, policyname, cmd, roles, permissive, qual, with_check. Vazio e "null" valem o mesmo.
- Saída 0 e "zero diferenças" só se as duas listas forem iguais; senão, a lista das diferenças e saída 1.
Não conecta em banco nenhum: só lê os dois arquivos.
"""
import csv
import sys

COLUNAS = ["cmd", "roles", "permissive", "qual", "with_check"]


def ler(caminho):
    with open(caminho, encoding="utf-8-sig", newline="") as f:
        linhas = list(csv.DictReader(f))
    tem_schema = bool(linhas) and "schemaname" in linhas[0]
    politicas = {}
    for n, l in enumerate(linhas, start=2):
        l = {k.strip(): (v or "").strip() for k, v in l.items() if k is not None}
        for c in COLUNAS + ["tablename", "policyname"]:
            if c not in l:
                sys.exit(f"{caminho}: falta a coluna {c}")
        for c in ("qual", "with_check"):
            if l[c] == "":
                l[c] = "null"
        chave = (l.get("schemaname", "public") if tem_schema else "public", l["tablename"], l["policyname"])
        if chave in politicas:
            sys.exit(f"{caminho}: política repetida {chave}")
        politicas[chave] = {c: l[c] for c in COLUNAS}
    return politicas, tem_schema


def main(argv):
    sys.stdout.reconfigure(encoding="utf-8")
    if not argv or argv[0].startswith("-"):
        sys.exit(__doc__)
    leitura_arq = argv[0]
    ref_arq = "supabase/conferencia/referencia-politicas.csv"
    if len(argv) == 3 and argv[1] == "--referencia":
        ref_arq = argv[2]
    elif len(argv) != 1:
        sys.exit(__doc__)
    lido, tem_schema = ler(leitura_arq)
    ref, _ = ler(ref_arq)
    if not tem_schema:
        ref = {k: v for k, v in ref.items() if k[0] == "public"}
    escopo = "public e catalogo" if tem_schema else "public"
    difs = []
    for k in sorted(ref.keys() - lido.keys()):
        difs.append(f"FALTA   {k[0]}.{k[1]} \"{k[2]}\"")
    for k in sorted(lido.keys() - ref.keys()):
        difs.append(f"A MAIS  {k[0]}.{k[1]} \"{k[2]}\" {lido[k]}")
    for k in sorted(ref.keys() & lido.keys()):
        for c in COLUNAS:
            if ref[k][c] != lido[k][c]:
                difs.append(f"DIFERE  {k[0]}.{k[1]} \"{k[2]}\" {c}: esperado [{ref[k][c]}] lido [{lido[k][c]}]")
    if difs:
        print(f"{len(difs)} diferença(s) ({escopo}; referência {len(ref)}, leitura {len(lido)}):")
        print("\n".join(difs))
        return 1
    print(f"zero diferenças ({escopo}; {len(ref)} políticas; colunas tablename, policyname, {', '.join(COLUNAS)})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
