"""Compara o detalhe do contar-bairros (nome|taxa|ativo, um por linha) com a exportação de 06/12 do public.bairros
(bairros_rows.sql: um INSERT INTO public.bairros (id, posicao, cidade, nome, taxa, ativo, loja_id) VALUES (...), ...).

ADM-BAIRROS (#89), OK do Alfredo em 09/12. Só lê os dois arquivos; não conecta em nada.
A chave da comparação é o nome do bairro (NFC). Compara taxa (2 casas) e ativo. Nome repetido em qualquer lado = erro.

Uso:  python -I scripts/banco/comparar-bairros.py <detalhe.txt> <bairros_rows.sql>
Saída: o número de bairros de cada lado, o número de diferenças e uma linha por bairro que difere.
Códigos: 0 = nenhuma diferença; 1 = há diferença; 2 = erro de leitura ou formato (nada declarado).
Testes: scripts/banco/testar-contagem.sh.
"""
import re
import sys
import unicodedata
from decimal import Decimal, InvalidOperation

TUPLA = re.compile(
    r"\(\s*'((?:[^']|'')*)'\s*,\s*(-?\d+)\s*,\s*'((?:[^']|'')*)'\s*,\s*'((?:[^']|'')*)'\s*,\s*"
    r"(?:'(-?[0-9]+(?:\.[0-9]+)?)'|(-?[0-9]+(?:\.[0-9]+)?)|(null))\s*,\s*(true|false)\s*,\s*'((?:[^']|'')*)'\s*\)",
    re.IGNORECASE,
)
CABECALHO = re.compile(
    r"^\s*INSERT INTO public\.bairros\s*\(\s*id\s*,\s*posicao\s*,\s*cidade\s*,\s*nome\s*,\s*taxa\s*,\s*ativo\s*,"
    r"\s*loja_id\s*\)\s*VALUES\s*",
    re.IGNORECASE,
)


class ErroFormato(Exception):
    pass


def nfc(texto):
    return unicodedata.normalize("NFC", texto)


def taxa_de(texto):
    if texto in (None, "-", "null", "NULL"):
        return None
    try:
        return Decimal(texto).quantize(Decimal("0.01"))
    except InvalidOperation as e:
        raise ErroFormato(f"taxa inválida: {texto!r}") from e


def pondo(mapa, nome, valor, lado):
    if nome in mapa:
        raise ErroFormato(f"nome repetido no {lado}: {nome!r}")
    mapa[nome] = valor


def ler_detalhe(caminho):
    mapa = {}
    with open(caminho, encoding="utf-8") as f:
        for n, linha in enumerate(f, 1):
            linha = linha.rstrip("\r\n")
            if not linha:
                continue
            partes = linha.split("|")
            if len(partes) != 3 or partes[2] not in ("t", "f") or not partes[0]:
                raise ErroFormato(f"detalhe, linha {n} fora do formato nome|taxa|ativo")
            pondo(mapa, nfc(partes[0]), (taxa_de(partes[1]), partes[2] == "t"), "detalhe")
    return mapa


def ler_exportacao(caminho):
    texto = open(caminho, encoding="utf-8").read()
    m = CABECALHO.match(texto)
    if not m:
        raise ErroFormato("exportação sem o cabeçalho INSERT INTO public.bairros (id, posicao, cidade, nome, taxa, ativo, loja_id)")
    resto = texto[m.end():]
    mapa, pos = {}, 0
    while True:
        t = TUPLA.match(resto, pos)
        if not t:
            raise ErroFormato(f"exportação fora do formato perto do caractere {m.end() + pos}")
        nome = nfc(t.group(4).replace("''", "'"))
        taxa = t.group(5) if t.group(5) is not None else (t.group(6) if t.group(6) is not None else None)
        pondo(mapa, nome, (taxa_de(taxa), t.group(8).lower() == "true"), "exportação")
        pos = t.end()
        sep = re.compile(r"\s*,\s*").match(resto, pos)
        if sep:
            pos = sep.end()
            continue
        fim = re.compile(r"\s*;\s*$").match(resto, pos)
        if not fim:
            raise ErroFormato("exportação: esperava ',' ou ';' no fim")
        return mapa


def fmt(valor):
    taxa, ativo = valor
    return f"taxa {'-' if taxa is None else str(taxa).replace('.', ',')} · {'ativo' if ativo else 'inativo'}"


def comparar(detalhe, exportacao):
    diferencas = []
    for nome in sorted(set(detalhe) | set(exportacao)):
        d, e = detalhe.get(nome), exportacao.get(nome)
        if d is None:
            diferencas.append(f"{nome}: só na exportação ({fmt(e)})")
        elif e is None:
            diferencas.append(f"{nome}: só no catalogo ({fmt(d)})")
        elif d != e:
            partes = []
            if d[0] != e[0]:
                partes.append("TAXA")
            if d[1] != e[1]:
                partes.append("ATIVO")
            diferencas.append(f"{nome}: {'+'.join(partes)} catalogo {fmt(d)} × exportação {fmt(e)}")
    return diferencas


def main(argv):
    sys.stdout.reconfigure(encoding="utf-8")   # no Windows o padrão é cp1252 (acentos quebrariam a saída)
    sys.stderr.reconfigure(encoding="utf-8")
    if len(argv) != 3:
        print("uso: comparar-bairros.py <detalhe.txt> <bairros_rows.sql>", file=sys.stderr)
        return 2
    try:
        detalhe, exportacao = ler_detalhe(argv[1]), ler_exportacao(argv[2])
    except (OSError, UnicodeDecodeError, ErroFormato) as e:
        print(f"erro: {e}; nada foi declarado", file=sys.stderr)
        return 2
    difs = comparar(detalhe, exportacao)
    print(f"bairros: catalogo {len(detalhe)} · exportação {len(exportacao)}")
    print(f"diferenças: {len(difs)}")
    for d in difs:
        print(f"  {d}")
    return 1 if difs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
