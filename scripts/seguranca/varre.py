# Varredura mascarada das linhas adicionadas por uma branch em relação à origin/main (antes de cada push).
# Uso: python -I scripts/seguranca/varre.py <raiz-do-repositório> <branch> [<branch> ...]
# Sai 0 se varreu tudo e não achou; 1 com achado; 2 se NÃO conseguiu varrer (branch inexistente, erro do git, nenhuma branch):
# o 2 vale mais que o 1 e nunca é "0 achados". Nada é impresso por inteiro: só os 3 primeiros caracteres e o tamanho.
#
# LIMITE: vê o diff final da branch, não os commits intermediários (um valor posto num commit e tirado no seguinte não aparece).
# Quem cobre os commits é o gitleaks. Um não substitui o outro: rodar os dois. Teste: tests/varre.test.ts (no npm test).
#
# EXCEÇÕES (registradas, não silenciadas): um trecho que casa um padrão E uma exceção abaixo não conta como achado,
# mas sai numa linha "EXCEÇÃO" com o motivo, e a contagem de exceções aparece no total de cada branch.
#   - IPv4 na faixa 203.0.113.0/24 (TEST-NET-3, RFC 5737): reservada para documentação, nunca roteada.
#     Pedido do Alfredo em 21/12/2026 (PR A do checkout: IPs fictícios nos testes do limitador).
#   - A tag da imagem do Postgres do Supabase usada nos testes locais (só ela, exata): tem a forma de um IPv4, mas não é
#     um endereço. Pedido do Alfredo em 30/12/2026 (3 falsos positivos nos testes da ONDA-ACL-01 e do PR B).
import re, subprocess, sys

sys.stdout.reconfigure(encoding="utf8")


def git(*args):
    """Saída do git, ou None se ele falhou (o chamador decide; nunca vira texto vazio)."""
    r = subprocess.run(["git", "-C", R, *args], capture_output=True)
    if r.returncode != 0:
        return None
    return r.stdout.decode("utf8", errors="replace")


def nao_varreu(motivo):
    print(f"NÃO VARREU: {motivo}")
    sys.exit(2)


if len(sys.argv) < 3:
    nao_varreu("informe a raiz do repositório e ao menos uma branch")
R = sys.argv[1]
alvo = git("show", "origin/main:scripts/banco/supabase-alvo.sh")
if alvo is None:
    nao_varreu("não li scripts/banco/supabase-alvo.sh na origin/main (pasta errada ou origin/main ausente)")
refs = re.findall(r"^REF_\w+=([a-z]{20})", alvo, re.M)
if len(refs) < 2:
    nao_varreu("refs conhecidas não encontradas no supabase-alvo.sh da origin/main")

P = {
    "chave supabase": r"sb_(?:secret|publishable)_\w+",
    "jwt": r"eyJ[\w-]{15,}\.",
    "URL com credencial": r"\w+://[^\s/:@]+:[^\s/@]+@",
    "host supabase": r"[a-z0-9.-]+\.supabase\.(?:co|com)",
    "token git/cloud": r"(?:ghp_|github_pat_|gho_|AKIA|AIza|sk-|xox[bp]-|APP_USR-)[\w-]{10,}",
    "chave privada": r"-{5}BEGIN",
    "e-mail": r"[\w.+-]+@[\w-]+\.[a-z]{2,}",
    "IPv4": r"\b(?:\d{1,3}\.){3}\d{1,3}\b",
    "CPF": r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b",
    "telefone": r"\(?\b\d{2}\)?\s?9\d{4}-?\d{4}\b",
    "senha atribuída": r"(?i)(?:password|senha|secret|token)\s*[=:]\s*['\"][^'\"]{6,}",
    "20 minúsculas (forma de ref)": r"(?<![a-z0-9_])[a-z]{20}(?![a-z0-9_])",
}
EXCECOES = {
    "IPv4": [(r"^203\.0\.113\.\d{1,3}$", "RFC 5737 (TEST-NET-3, documentação)"),
             (r"^17\.11\.0\.002$", "tag da imagem do Postgres do Supabase, não é endereço")],
}

falhou = incompleta = False
for b in sys.argv[2:]:
    # --no-color e --no-ext-diff: a configuração do git de cada máquina não pode mudar o formato lido abaixo.
    d = git("diff", "-U0", "--no-color", "--no-ext-diff", "origin/main..." + b, "--")
    if d is None:
        incompleta = True
        print(f"{b}: NÃO VARRIDA (a branch não existe, ou o git falhou no diff com a origin/main)")
        continue
    arq = ""; n = 0; tot = 0; exc = 0
    for l in d.splitlines():
        if l.startswith("+++ "): arq = l[6:]; continue
        if not l.startswith("+"): continue
        n += 1
        if any(r in l for r in refs): tot += 1; print(f"  {b} {arq}: REF CONHECIDA")
        for k, p in P.items():
            for m in re.findall(p, l):
                motivo = next((mot for rx, mot in EXCECOES.get(k, []) if re.match(rx, m)), None)
                if motivo:
                    exc += 1; print(f"  {b} {arq}: EXCEÇÃO {k} ({m[:3]}…, {len(m)} car.): {motivo}")
                else:
                    tot += 1; print(f"  {b} {arq}: {k} ({m[:3]}…, {len(m)} car.)")
    print(f"{b}: {n} linhas adicionadas, {tot} achado(s), {exc} exceção(ões) registrada(s)")
    falhou = falhou or tot > 0
sys.exit(2 if incompleta else 1 if falhou else 0)
