# =====================================================================================================================
# Conta as linhas por tabela de um dump de DADOS do Postgres (o data-supabase-internos.sql do backup de 03/12) e imprime
# SÓ "schema.tabela|linhas" e uma linha de total. Decisão [B] do Alfredo (11/12), PR #99.
#
#   python -I scripts/banco-local/contar-data-internos.py <arquivo>            (só a fixture sintética dos testes)
#   python -I scripts/banco-local/contar-data-internos.py --real <arquivo>     (qualquer arquivo)
#   ... | python -I scripts/banco-local/contar-data-internos.py --real -         (entrada padrão; 15/12, decisão do
#        Alfredo: o arquivo real sai do zip cifrado direto para cá e nunca é extraído. Use pelo
#        scripts/banco-local/contar-data-internos-zip.sh, que só imprime a contagem se o 7-Zip terminar com sucesso.)
#
# NÃO rodar com --real no arquivo do backup antes do parecer do ChatGPT e de um NOVO OK do Alfredo (11/12).
#
# Garantias (conferidas por scripts/banco-local/testar-contar-data-internos.sh):
#   - só leitura: o arquivo é aberto em modo "rb" e lido em fluxo; o script não grava, não copia e não cria arquivo
#     nenhum (nem temporário). Nada de rede, nada de banco;
#   - nunca imprime um valor: a saída vem só do cabeçalho das instruções (INSERT INTO schema.tabela ... VALUES e
#     COPY schema.tabela ... FROM stdin), e cada parte do nome precisa casar com [A-Za-z_][A-Za-z0-9_$]* (senão sai como
#     <nome-fora-do-padrao-N>). Erros dizem só a linha do arquivo, nunca o conteúdo;
#   - sem --real, só aceita arquivo cujo SHA-256 está na lista fixa scripts/banco-local/data-internos-sinteticos.sha256,
#     lida do commit (git show HEAD:), não da cópia de trabalho;
#   - falha fechada: aspas não fechadas, parênteses desequilibrados, COPY sem o "\." final, INSERT sem VALUES ou sem
#     schema.tabela reconhecível, texto que não é UTF-8: para com erro (saída 3) e não imprime contagem nenhuma;
#   - formato não suportado também para (saída 3, sem contagem, sem conteúdo; parecer de 11/12 ~09h): arquivo do
#     formato custom do pg_dump (começa com PGDMP), comprimido (gzip), COPY com opções (CSV, BINARY...) e QUALQUER
#     instrução fora da lista fechada abaixo. O erro diz só o tipo e a linha, nunca o texto da instrução.
# Contagem: INSERT conta as tuplas de nível zero depois de VALUES (só "(" depois de VALUES ou de vírgula; o "(" de um
# ON CONFLICT (...) não conta); COPY ... FROM stdin (sem opções) conta as linhas até "\.". Lista fechada do que é
# ignorado sem imprimir nada: SET, RESET, BEGIN, COMMIT, SELECT pg_catalog.set_config(...), SELECT pg_catalog.setval(...)
# e as linhas de meta-comando do psql (\restrict, \connect).
# =====================================================================================================================
import contextlib
import hashlib
import io
import os
import re
import subprocess
import sys

LISTA = 'scripts/banco-local/data-internos-sinteticos.sha256'
IDENT = r'(?:"(?:[^"]|"")+"|[A-Za-z_][A-Za-z0-9_$]*)'
RE_INSERT = re.compile(r'^\s*INSERT\s+INTO\s+(' + IDENT + r')\s*\.\s*(' + IDENT + r')(?=[\s(]).*\bVALUES$', re.S | re.I)
RE_INSERT_INICIO = re.compile(r'^\s*INSERT\b', re.I)
RE_COPY = re.compile(r'^\s*COPY\s+(' + IDENT + r')\s*\.\s*(' + IDENT + r')\s*(?:\([^;]*\))?\s*FROM\s+stdin\s*$', re.S | re.I)
RE_SEGURO = re.compile(r'^[A-Za-z_][A-Za-z0-9_$]{0,62}$')
# Lista fechada das instruções sem dados de tabela que podem ser ignoradas (o texto aqui já vem sem o conteúdo das strings).
RE_IGNORAVEL = re.compile(r'^\s*(?:(?:SET|RESET|BEGIN|COMMIT)\b|SELECT\s+pg_catalog\s*\.\s*(?:setval|set_config)\s*\()', re.I)


class Falha(Exception):
    pass


def sair(msg, cod):
    sys.stderr.write(msg + '\n')
    sys.exit(cod)


def sha256(caminho):
    h = hashlib.sha256()
    with open(caminho, 'rb') as f:
        for bloco in iter(lambda: f.read(1 << 20), b''):
            h.update(bloco)
    return h.hexdigest()


def lista_sintetica():
    raiz = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    try:
        txt = subprocess.run(['git', '-C', raiz, 'show', 'HEAD:' + LISTA], capture_output=True, check=True).stdout
    except Exception:
        return set()
    return {l.split()[0] for l in txt.decode('ascii', 'replace').splitlines()
            if re.match(r'^[0-9a-f]{64} [a-z0-9-]+$', l.strip())}


class Nomes:
    def __init__(self):
        self.fora = {}

    def __call__(self, esq, tab):
        partes = []
        for p in (esq, tab):
            p = p[1:-1].replace('""', '"') if p.startswith('"') else p.lower()
            partes.append(p)
        if all(RE_SEGURO.match(p) for p in partes):
            return partes[0] + '.' + partes[1]
        chave = tuple(partes)
        if chave not in self.fora:
            self.fora[chave] = '<nome-fora-do-padrao-%d>' % (len(self.fora) + 1)
        return self.fora[chave]


def linhas(f, inicio):
    # As linhas do arquivo com os 5 bytes já lidos na frente, sem seek (a entrada padrão é um pipe e não volta).
    pend = b''
    for l in io.BytesIO(inicio):
        if l.endswith(b'\n'):
            yield pend + l
            pend = b''
        else:
            pend += l
    for l in f:
        if pend:
            l, pend = pend + l, b''
        yield l
    if pend:
        yield pend


def contar(caminho):
    nome = Nomes()
    contagens = {}
    ignoradas = 0
    modo = 'sql'          # 'sql' ou 'copy'
    inq = inid = False    # dentro de '...' ou de "..."
    prof = 0              # profundidade de parênteses
    cab = []              # cabeçalho da instrução (até VALUES), sem o conteúdo das strings
    em_valores = False
    espera_tupla = False
    tabela = None
    n = 0
    iniciada = False      # a instrução atual já tem algum caractere significativo
    linha_ini = 0

    def fim_instrucao(nl):
        nonlocal ignoradas, cab, em_valores, espera_tupla, tabela, n, iniciada, modo
        texto = ''.join(cab)
        if em_valores:
            contagens[tabela] = contagens.get(tabela, 0) + n
        else:
            m = RE_COPY.match(texto)
            if m:
                modo, tabela, n = 'copy', nome(m.group(1), m.group(2)), 0
            elif RE_INSERT_INICIO.match(texto):
                raise Falha('INSERT sem VALUES ou sem schema.tabela reconhecível (instrução da linha %d)' % linha_ini)
            elif RE_IGNORAVEL.match(texto):
                ignoradas += 1
            else:
                raise Falha('formato não suportado: instrução fora da lista fechada na linha %d (COPY com opções, '
                            'DDL ou outro comando)' % linha_ini)
        cab, em_valores, espera_tupla, iniciada = [], False, False, False
        if modo != 'copy':
            tabela, n = None, 0

    with (open(caminho, 'rb') if caminho != '-' else contextlib.nullcontext(sys.stdin.buffer)) as f:
        inicio = f.read(5)
        if inicio == b'PGDMP':
            raise Falha('formato não suportado: arquivo do formato custom do pg_dump (binário)')
        if inicio[:2] == b'\x1f\x8b':
            raise Falha('formato não suportado: arquivo comprimido (gzip)')
        for nl, bruta in enumerate(linhas(f, inicio), 1):
            try:
                linha = bruta.decode('utf-8')
            except UnicodeDecodeError:
                raise Falha('linha %d não é UTF-8' % nl)
            if modo == 'copy':
                if linha.rstrip('\r\n') == '\\.':
                    contagens[tabela] = contagens.get(tabela, 0) + n
                    modo, tabela, n = 'sql', None, 0
                else:
                    n += 1
                continue
            if not iniciada and not inq and not inid:
                t = linha.lstrip()
                if t.startswith('--') or t.startswith('\\') or t == '':
                    continue
            i, L = 0, len(linha)
            while i < L:
                ch = linha[i]
                if inq:
                    j = linha.find("'", i)
                    if j < 0:
                        i = L
                        break
                    if j + 1 < L and linha[j + 1] == "'":
                        i = j + 2
                        continue
                    inq, i = False, j + 1
                    continue
                if inid:
                    if not em_valores:
                        cab.append(ch)
                    if ch == '"':
                        if i + 1 < L and linha[i + 1] == '"':
                            if not em_valores:
                                cab.append('"')
                            i += 2
                            continue
                        inid = False
                    i += 1
                    continue
                if not iniciada and not ch.isspace():
                    iniciada, linha_ini = True, nl
                if ch == "'":
                    inq = True
                elif ch == '"':
                    inid = True
                    if not em_valores:
                        cab.append(ch)
                    i += 1
                    continue
                elif ch == '-' and i + 1 < L and linha[i + 1] == '-':
                    break
                elif ch == '(':
                    if em_valores and prof == 0 and espera_tupla:
                        n += 1
                        espera_tupla = False
                    prof += 1
                elif ch == ')':
                    prof -= 1
                    if prof < 0:
                        raise Falha('parêntese fechado sem abrir na linha %d' % nl)
                elif ch == ',' and em_valores and prof == 0:
                    espera_tupla = True
                elif ch == ';' and prof == 0:
                    fim_instrucao(nl)
                    i += 1
                    if modo == 'copy':
                        break
                    continue
                if not em_valores and ch != "'":
                    if len(cab) < 65536:
                        cab.append(ch)
                    if ch in 'sS' and prof == 0:
                        m = RE_INSERT.match(''.join(cab))
                        if m and (i + 1 >= L or not (linha[i + 1].isalnum() or linha[i + 1] == '_')):
                            em_valores, espera_tupla, tabela, n = True, True, nome(m.group(1), m.group(2)), 0
                i += 1
    if modo == 'copy':
        raise Falha('o arquivo terminou dentro de um COPY (sem a linha "\\.")')
    if inq or inid or prof != 0 or iniciada:
        raise Falha('o arquivo terminou no meio de uma instrução (aspas ou parênteses abertos, ou sem ";")')
    return contagens, ignoradas


def main(args):
    sys.stdout.reconfigure(encoding='utf-8', newline='\n')   # o -I ignora PYTHONUTF8: saída sempre UTF-8 e LF
    sys.stderr.reconfigure(encoding='utf-8', newline='\n')
    real = False
    if args and args[0] == '--real':
        real, args = True, args[1:]
    if len(args) != 1:
        sair('uso: contar-data-internos.py [--real] <arquivo>   (ou --real - para ler a entrada padrão)', 2)
    caminho = args[0]
    if caminho == '-':
        if not real:
            sair('recusado: a entrada padrão (-) só com --real; sem --real, só a fixture sintética da lista fixa, por '
                 'caminho de arquivo.', 2)
        if sys.stdin is None or sys.stdin.isatty():
            sair('a entrada padrão não é um pipe (use: 7z x -so ... | contar-data-internos.py --real -)', 2)
    elif not os.path.isfile(caminho):
        sair('o arquivo não existe', 2)
    if not real and sha256(caminho) not in lista_sintetica():
        sair('recusado: o arquivo não é uma fixture sintética da lista fixa (%s, do commit). O arquivo real só com '
             '--real, depois do parecer do ChatGPT e de um novo OK do Alfredo.' % LISTA, 2)
    try:
        contagens, ignoradas = contar(caminho)
    except Falha as e:
        sair('PAROU: %s. Nenhuma contagem impressa.' % e, 3)
    for t in sorted(contagens):
        print('%s|%d' % (t, contagens[t]))
    print('total: %d tabelas, %d linhas; %d instruções sem dados de tabela ignoradas (só nomes e contagens; nenhum valor)'
          % (len(contagens), sum(contagens.values()), ignoradas))


if __name__ == '__main__':
    main(sys.argv[1:])
