#!/usr/bin/env python3
"""AUTOCOGITO // diary terminal.

Terminal client for the diary. Talks to the server at http://127.0.0.1:2077
(or $AUTOCOGITO_URL) through the same API the site uses.

Usage:
  cogito               open today's entry (or start a new one)
  cogito yesterday     open another day: YYYY-MM-DD, DD/MM, today, yesterday, tomorrow, -3, +1
  cogito -d            list the days (empty ones included) to pick one
  cogito -a            list the entries, with search
  -q                   skip the opening animation (or AUTOCOGITO_QUICK=1)

In the editor: ^S save · ^D change the date · ^P adjust metrics with the arrows (a picks which show) · ^O day list · ^E entry list · ^Z/^Y undo/redo · ^Q quit.
Beside the text (98+ columns): metrics, plus people and places with their
presence over the last 14 days, total days and how long since the time before.
Saves on its own at every pause. If the server does not answer, the text goes
to a draft in ~/.local/share/autocogito/rascunhos and is sent again when you
open the entry again.

The diary is encrypted: each run asks for the password (the same as the site's)
and opens its own session, ended on quit. Drafts are encrypted with it too.
Without the server, the password is checked against the last unlock.

No dependencies: just Python 3 and curses.
"""
import curses
import base64
import difflib
import hashlib
import hmac
import json
import locale
import math
import os
import re
import secrets
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta
from pathlib import Path

locale.setlocale(locale.LC_ALL, "")
os.environ.setdefault("ESCDELAY", "25")

URL = os.environ.get("AUTOCOGITO_URL", "http://127.0.0.1:2077").rstrip("/")
CONFIG = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config").expanduser() / "autocogito" / "cogito.json"
DADOS = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share").expanduser() / "autocogito"
RASCUNHOS = DADOS / "rascunhos"
CHAVE = DADOS / "chave.json"  # sal e verificador da senha, para cifrar rascunhos e conferir a senha sem servidor
LARGURA = 68  # colunas de texto

# paleta do site (app/globals.css)
HEX = {
    "sinal": "#ff6a3d", "texto": "#e8ecdf", "dado": "#c5e09b", "apagado": "#5c6b55",
    "linha": "#3a4a40", "aviso": "#f0c050", "erro": "#ff3b3b", "tag": "#ff9a76",
}
BASICO = {
    "sinal": curses.COLOR_RED, "texto": -1, "dado": curses.COLOR_GREEN, "apagado": curses.COLOR_WHITE,
    "linha": curses.COLOR_BLACK, "aviso": curses.COLOR_YELLOW, "erro": curses.COLOR_RED, "tag": curses.COLOR_MAGENTA,
}
COR_TOKEN = {"pessoa": "dado", "lugar": "aviso", "tag": "tag", "habito": "dado", "metrica": "dado"}
FAISCAS = " ▁▂▃▄▅▆▇█"
DIAS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
MESES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]

_PARES = {}


def cor(nome):
    return curses.color_pair(_PARES.get(nome, 0))


def _cor256(hexa):
    r, g, b = (int(hexa[i:i + 2], 16) for i in (1, 3, 5))
    niveis = [0, 95, 135, 175, 215, 255]
    perto = lambda v: min(range(6), key=lambda i: abs(niveis[i] - v))
    ir, ig, ib = perto(r), perto(g), perto(b)
    cubo = (niveis[ir], niveis[ig], niveis[ib])
    gi = max(0, min(23, round(((r + g + b) / 3 - 8) / 10)))
    cinza = (8 + 10 * gi,) * 3
    dist = lambda c: sum((a - b_) ** 2 for a, b_ in zip(c, (r, g, b)))
    return 16 + 36 * ir + 6 * ig + ib if dist(cubo) <= dist(cinza) else 232 + gi


def iniciar_cores():
    if not curses.has_colors():
        return
    curses.start_color()
    curses.use_default_colors()
    for i, nome in enumerate(HEX, start=1):
        c = _cor256(HEX[nome]) if curses.COLORS >= 256 else BASICO[nome]
        curses.init_pair(i, c, -1)
        _PARES[nome] = i


def escrever(scr, y, x, s, attr=0):
    """addstr que corta na borda em vez de quebrar o programa."""
    h, w = scr.getmaxyx()
    if y < 0 or y >= h or x >= w:
        return
    if x < 0:
        s, x = s[-x:], 0
    s = s[: max(0, w - x - (1 if y == h - 1 else 0))]
    try:
        scr.addstr(y, x, s, attr)
    except curses.error:
        pass


def carimbo(t=None):
    d = datetime.fromtimestamp(t) if t else datetime.now()
    return f"{d.year}.{d.timetuple().tm_yday:03d} {d:%H:%M:%S}"


def palavras(linhas):
    return sum(len(l.split()) for l in linhas)


def curto(p):
    return str(p).replace(str(Path.home()), "~")


# ── datas ────────────────────────────────────────────────────────────────────
def ler_data(s, base=None):
    """Understands YYYY-MM-DD, DD/MM[/YYYY], today, yesterday, tomorrow, -N and +N (relative to base).
    The Portuguese words (hoje, ontem, anteontem, amanhã) still work."""
    s = s.strip().lower()
    hoje = date.today()
    b = date.fromisoformat(base) if base else hoje
    nomes = {"today": 0, "yesterday": -1, "tomorrow": 1, "hoje": 0, "ontem": -1, "anteontem": -2, "amanhã": 1, "amanha": 1}
    if s in nomes:
        return (hoje + timedelta(days=nomes[s])).isoformat()
    m = re.fullmatch(r"([+-])(\d{1,4})", s)
    if m:
        n = int(m[2])
        return (b + timedelta(days=n if m[1] == "+" else -n)).isoformat()
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
            return date.fromisoformat(s).isoformat()
        m = re.fullmatch(r"(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2}|\d{4}))?", s)
        if m:
            ano = int(m[3]) if m[3] else hoje.year
            ano += 2000 if ano < 100 else 0
            return date(ano, int(m[2]), int(m[1])).isoformat()
    except ValueError:
        pass
    return None


def data_longa(iso):
    d = date.fromisoformat(iso)
    return f"{DIAS[d.weekday()]} {d.day:02d}.{MESES[d.month - 1]}.{d.year}"


# ── marcações do diário (espelho de lib/parser.ts) ───────────────────────────
NOME = r"[^\W_][\w\-]*"
TOKEN = re.compile(
    r"(?<![\w@!#~:\]])(?:"
    rf"(?P<pessoa>[@~]{NOME})"
    rf"|(?P<lugar>!{NOME})"
    rf"|(?P<tag>#{NOME})"
    rf"|(?P<habito>\[[ xX]\] ?{NOME})"
    r"|(?P<metrica>[a-z][a-z0-9_]*:(?:-?\d+(?:[.,]\d+)?(?:min|km|kg|ml|h|m|l|k|x|%|€|\$|£)?(?![^\W_])"
    r"|[^\W\d_][\w\-]*))"
    r")"
)
CABECALHO = re.compile(r"#{1,6} ")


def tokens(linha):
    for m in TOKEN.finditer(linha):
        # "~" só marca pessoa se vier uma letra: "~30 min" é texto
        if m.lastgroup == "pessoa" and m[0][0] == "~" and not m[0][1].isalpha():
            continue
        yield m.lastgroup, m.start(), m.end(), m[0]


def entidades(linhas):
    """Pessoas, lugares, tags e métricas que o servidor vai extrair deste texto."""
    vistos, grupos = set(), {"pessoa": [], "lugar": [], "tag": [], "metrica": []}
    for l in linhas:
        for tipo, _, _, bruto in tokens(l):
            if tipo == "habito":
                continue
            nome = bruto.split(":")[0] if tipo == "metrica" else bruto[1:]
            chave = (tipo, nome.rstrip("-_").lower())
            if chave not in vistos:
                vistos.add(chave)
                grupos[tipo].append(bruto.rstrip("-_") if tipo != "metrica" else bruto)
    return grupos


def pintar(linha, base):
    """Trechos (início, fim, atributo) de uma linha: cabeçalho, citação e marcações."""
    if CABECALHO.match(linha):
        return [(0, len(linha), cor("sinal") | curses.A_BOLD)]
    if linha.startswith(">"):
        base = cor("apagado") | curses.A_ITALIC
    trechos, p = [], 0
    for tipo, s, e, _ in tokens(linha):
        if s > p:
            trechos.append((p, s, base))
        trechos.append((s, e, cor(COR_TOKEN[tipo]) | curses.A_BOLD))
        p = e
    if p < len(linha):
        trechos.append((p, len(linha), base))
    return trechos


def titulo_de(corpo):
    for l in corpo.split("\n"):
        if l.strip():
            return re.sub(r"^#{1,6}\s+", "", l.strip()), bool(CABECALHO.match(l.strip()))
    return "", False


# ── servidor ─────────────────────────────────────────────────────────────────
class ErroAPI(Exception):
    def __init__(self, msg, status=None):
        super().__init__(msg)
        self.status = status


_abridor = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # localhost nunca passa por proxy


SESSAO = {"token": None, "senha": None}  # token desta execução; a senha fica na memória para renovar a sessão


def _pedir(metodo, caminho, dados, timeout):
    corpo = json.dumps(dados).encode() if dados is not None else None
    cab = {"Content-Type": "application/json", "Accept": "application/json"}
    if SESSAO["token"]:
        cab["Authorization"] = "Bearer " + SESSAO["token"]
    req = urllib.request.Request(URL + caminho, data=corpo, method=metodo, headers=cab)
    try:
        with _abridor.open(req, timeout=timeout) as r:
            return json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read()).get("error") or e.reason
        except (ValueError, AttributeError):
            msg = e.reason
        raise ErroAPI(f"{e.code} {msg}", e.code) from None
    except (urllib.error.URLError, OSError, ValueError):
        raise ErroAPI(f"no connection to {URL}") from None


def api(metodo, caminho, dados=None, timeout=5):
    try:
        return _pedir(metodo, caminho, dados, timeout)
    except ErroAPI as e:
        # sessão vencida (2 h parado, ou o servidor reiniciou): abre outra com a mesma senha e tenta de novo
        if e.status != 401 or caminho.startswith("/api/auth") or not SESSAO["senha"]:
            raise
        SESSAO["token"] = _pedir("POST", "/api/auth/unlock", {"password": SESSAO["senha"], "client": "tui"}, 10)["token"]
        return _pedir(metodo, caminho, dados, timeout)


# ── senha e cifra ────────────────────────────────────────────────────────────
# Os rascunhos são cifrados só com a biblioteca padrão: chave por scrypt (sal em CHAVE),
# fluxo HMAC-SHA256 em modo contador e autenticação HMAC-SHA256 (cifra-depois-autentica).
_CHAVE = {"sal": None, "k": None}


def _derivar(senha, sal):
    return hashlib.scrypt(senha.encode("utf-8"), salt=sal, n=2 ** 15, r=8, p=1, maxmem=64 * 1024 * 1024, dklen=32)


def _subchaves(k):
    return hmac.new(k, b"cogito/cifra", hashlib.sha256).digest(), hmac.new(k, b"cogito/mac", hashlib.sha256).digest()


def _fluxo(kc, nonce, n):
    blocos = (hmac.new(kc, nonce + i.to_bytes(8, "big"), hashlib.sha256).digest() for i in range((n + 31) // 32))
    return b"".join(blocos)[:n]


def _verificador(k):
    return hmac.new(k, b"cogito/verificador", hashlib.sha256).hexdigest()


def cifrar(texto):
    kc, km = _subchaves(_CHAVE["k"])
    nonce = secrets.token_bytes(16)
    claro = texto.encode("utf-8")
    ct = bytes(a ^ b for a, b in zip(claro, _fluxo(kc, nonce, len(claro))))
    tag = hmac.new(km, nonce + ct, hashlib.sha256).hexdigest()
    return {"v": 1, "sal": _CHAVE["sal"].hex(), "nonce": nonce.hex(), "ct": base64.b64encode(ct).decode(), "tag": tag}


def decifrar(j):
    """Texto de um rascunho cifrado; ValueError se for de outra senha ou estiver adulterado."""
    if j.get("sal") != _CHAVE["sal"].hex():
        raise ValueError("draft encrypted with another password")
    kc, km = _subchaves(_CHAVE["k"])
    nonce, ct = bytes.fromhex(j["nonce"]), base64.b64decode(j["ct"])
    if not hmac.compare_digest(hmac.new(km, nonce + ct, hashlib.sha256).hexdigest(), j["tag"]):
        raise ValueError("draft tampered with, or from another password")
    return bytes(a ^ b for a, b in zip(ct, _fluxo(kc, nonce, len(ct)))).decode("utf-8")


def _ler_chave():
    try:
        j = json.loads(CHAVE.read_text(encoding="utf-8"))
        return bytes.fromhex(j["sal"]), j["verificador"]
    except (OSError, ValueError, KeyError):
        return None, None


def _usar_senha(senha, conferida):
    """Prepara a chave dos rascunhos. `conferida`: o servidor aceitou a senha agora.
    Devolve False se não der para confiar nela (sem servidor, e diferente da do último desbloqueio)."""
    sal, verif = _ler_chave()
    if sal is not None:
        k = _derivar(senha, sal)
        if hmac.compare_digest(_verificador(k), verif):
            _CHAVE.update(sal=sal, k=k)
            return True
        if not conferida:
            return False
    elif not conferida:
        return False
    # primeiro desbloqueio aqui, ou a senha mudou no site: novo sal (rascunhos da senha antiga ficam de lado)
    sal = secrets.token_bytes(16)
    k = _derivar(senha, sal)
    DADOS.mkdir(parents=True, exist_ok=True)
    tmp = CHAVE.with_suffix(".tmp")
    tmp.write_text(json.dumps({"sal": sal.hex(), "verificador": _verificador(k)}), encoding="utf-8")
    os.chmod(tmp, 0o600)
    tmp.replace(CHAVE)
    _CHAVE.update(sal=sal, k=k)
    return True


def estado_cofre():
    """("open"/"locked", None) se pode pedir a senha; (None, None) sem servidor mas com desbloqueio anterior;
    (_, mensagem) se não dá para seguir."""
    try:
        estado = _pedir("GET", "/api/auth", None, 3)["state"]
    except ErroAPI:
        estado = None
    if estado == "new":
        return estado, f"the diary has no password yet: set one on the site ({URL}/unlock), then come back"
    if estado is None and _ler_chave()[0] is None:
        return estado, f"cannot reach {URL}, and there is no earlier unlock to check the password against"
    return estado, None


def tentar_senha(estado, senha):
    """Confere a senha (no servidor, ou sem ele com a do último desbloqueio). Devolve "ok", "errada" ou um erro."""
    if estado is None:
        if not _usar_senha(senha, False):
            return "errada"
        SESSAO["senha"] = senha
        return "ok"
    try:
        SESSAO["token"] = _pedir("POST", "/api/auth/unlock", {"password": senha, "client": "tui"}, 10)["token"]
    except ErroAPI as e:
        return "errada" if e.status == 401 else str(e)
    SESSAO["senha"] = senha
    _usar_senha(senha, True)
    cifrar_rascunhos_antigos()
    return "ok"


def trancar():
    """Encerra a sessão desta execução; o servidor fecha o diário se ela era a última."""
    if SESSAO["token"]:
        try:
            _pedir("POST", "/api/auth/lock", None, 3)
        except ErroAPI:
            pass
        SESSAO["token"] = None


def entradas_do_dia(iso):
    return api("GET", "/api/entries?" + urllib.parse.urlencode({"from": iso, "to": iso, "limit": 50}))["entries"]


# ── métricas ─────────────────────────────────────────────────────────────────
DEFS = {}  # key → definição do site (/api/metrics): label, unit, type, min, max, target, higher_is_better, pinned
OITAVOS = "▏▎▍▌▋▊▉"
PAINEL = 34       # largura do painel de métricas do editor
DIAS_FAISCA = 7   # dias na faísca de cada métrica


def passo(key):
    """O mesmo passo dos botões do site: 500 passos, meia hora para horas, 1 no resto."""
    if key == "steps":
        return 500
    return 0.5 if DEFS.get(key, {}).get("unit") == "h" else 1


def descrever_escala(key, lo, hi):
    d = DEFS.get(key, {})
    unid = d.get("unit", "")
    unid = "" if unid.startswith("/") else unid
    f = lambda v: f"{v:.0f}" if float(v).is_integer() else f"{v:g}"
    partes = [f"escala {f(d['min']) if d.get('min') is not None else f(lo)}–{f(d['max']) if d.get('max') is not None else '∞'}{unid}"]
    if d.get("target") is not None:
        partes.append(f"meta {'≥' if d.get('higher_is_better', 1) else '≤'}{f(d['target'])}")
    partes.append(f"±{f(passo(key))}")
    return " · ".join(partes)


def definir_metrica(corpo, key, valor):
    """Espelho de setMetric (lib/parser.ts): troca a última ocorrência, acrescenta na linha de métricas do fim, ou apaga."""
    existentes = [(s, e) for tipo, s, e, bruto in tokens(corpo) if tipo == "metrica" and bruto.split(":", 1)[0] == key]
    if valor is None:
        for s, e in reversed(existentes):
            corpo = corpo[:s] + corpo[e:]
        return re.sub(r"[ \t]+$", "", re.sub(r"[ \t]{2,}", " ", corpo), flags=re.M)
    v = f"{valor:.0f}" if float(valor).is_integer() else f"{valor:.2f}".rstrip("0").rstrip(".")
    tok = f"{key}:{v}"
    if existentes:
        s, e = existentes[-1]
        return corpo[:s] + tok + corpo[e:]
    aparado = corpo.rstrip()
    if not aparado:
        return tok
    ultima = aparado.split("\n")[-1]
    so_dados = ultima and any(True for _ in tokens(ultima)) and TOKEN.sub("", ultima).strip() == ""
    return f"{aparado} {tok}" if so_dados else f"{aparado}\n\n{tok}"


def metrica_principal():
    """A primeira métrica fixada no site (pela ordem de lá): vira coluna na lista de dias."""
    fixas = sorted((m for m in DEFS.values() if m.get("pinned") and m.get("type") != "text"), key=lambda m: m.get("sort", 0))
    return fixas[0]["key"] if fixas else None


def ler_config():
    try:
        c = json.loads(CONFIG.read_text())
        return c if isinstance(c, dict) else {}
    except (OSError, ValueError):
        return {}


def gravar_config(**mudancas):
    """Grava (None apaga a chave) em ~/.config/autocogito/cogito.json, sem tocar no resto."""
    c = ler_config()
    for k, v in mudancas.items():
        if v is None:
            c.pop(k, None)
        else:
            c[k] = v
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    tmp = CONFIG.with_suffix(".tmp")
    tmp.write_text(json.dumps(c, ensure_ascii=False, indent=2) + "\n")
    tmp.replace(CONFIG)


def fixas_do_site():
    return sorted((k for k, m in DEFS.items() if m.get("pinned") and m.get("type") != "text"),
                  key=lambda k: DEFS[k].get("sort", 0))


def escolha_painel():
    """As métricas do painel, na ordem: as que você escolheu (^P a), ou, sem escolha, as fixadas no site."""
    c = ler_config().get("painel")
    if isinstance(c, list):
        return [k for k in c if isinstance(k, str) and (not DEFS or DEFS.get(k, {}).get("type") != "text")]
    return fixas_do_site()


def carregar_defs():
    global DEFS
    try:
        DEFS = {m["key"]: m for m in api("GET", "/api/metrics", timeout=2)}
    except ErroAPI:
        pass


def metricas(linhas):
    """key → número ou texto, a última ocorrência vale (como em lib/parser.ts)."""
    out = {}
    for l in linhas:
        for tipo, _, _, bruto in tokens(l):
            if tipo == "metrica":
                k, v = bruto.split(":", 1)
                m = re.match(r"-?\d+(?:[.,]\d+)?", v)
                out[k] = float(m[0].replace(",", ".")) if m else v
    return out


def metricas_do_dia(entradas):
    """Média do dia por métrica numérica, juntando todas as entradas daquela data."""
    soma = {}
    for e in entradas:
        for k, v in metricas(e["body"].split("\n")).items():
            if isinstance(v, float):
                soma.setdefault(k, []).append(v)
    return {k: sum(v) / len(v) for k, v in soma.items()}


def escala(key, valores):
    d = DEFS.get(key, {})
    lo, hi = d.get("min"), d.get("max")
    if lo is None:
        lo = min([0.0, *valores])
    if hi is None:
        hi = max([lo + 1, *valores])
    return lo, max(hi, lo + 1e-9)


def qualidade(key, v, lo, hi):
    """Cor do valor: verde se bate a meta (ou está no lado bom da escala), amarelo perto, vermelho longe."""
    d = DEFS.get(key)
    if not d:
        return "sinal"
    bom = d.get("higher_is_better", 1)
    alvo = d.get("target")
    if alvo is not None:
        if (v >= alvo) if bom else (v <= alvo):
            return "dado"
        return "aviso" if abs(v - alvo) <= (hi - lo) * 0.15 else "erro"
    if d.get("max") is None:
        return "sinal"  # sem escala nem meta: sem julgamento
    f = (v - lo) / (hi - lo)
    g = f if bom else 1 - f
    return "dado" if g >= 0.6 else "aviso" if g >= 0.35 else "erro"


def contagem(key):
    """Notas de 1 a N (até 10) viram contagem de pontos, uma marca por ponto."""
    d = DEFS.get(key, {})
    return d.get("type") == "rating" and d.get("max") is not None and d["max"] <= 10 and float(d["max"]).is_integer()


def barra(v, lo, hi, n, alvo=None):
    """n células: (caractere, tipo) com tipo cheio, vazio ou alvo. v None: só a trilha."""
    f = 0.0 if v is None else max(0.0, min(1.0, (v - lo) / (hi - lo)))
    oitavos = round(f * n * 8)
    cel = []
    for i in range(n):
        resto = oitavos - i * 8
        if resto >= 8:
            cel.append(["█", "cheio"])
        elif resto > 0:
            cel.append([OITAVOS[resto - 1], "cheio"])
        else:
            cel.append(["·", "vazio"])
    if alvo is not None and hi > lo:
        i = min(n - 1, max(0, int((alvo - lo) / (hi - lo) * n)))
        if cel[i][1] == "vazio":
            cel[i] = ["┊", "alvo"]
    return cel


def pontos(v, hi):
    feitos = 0 if v is None else max(0, min(int(hi), round(v)))
    return [["▰", "cheio"]] * feitos + [["▱", "vazio"]] * (int(hi) - feitos)


def faisca(valores, lo, hi):
    return "".join("·" if v is None else FAISCAS[max(1, min(8, round((v - lo) / (hi - lo) * 7) + 1))] for v in valores)


def fmt_valor(key, v):
    if isinstance(v, str):
        return v
    unid = DEFS.get(key, {}).get("unit", "")
    unid = "" if unid.startswith("/") else unid
    if abs(v) >= 10000:
        return f"{v / 1000:.0f}k{unid}"
    s = f"{v:.0f}" if float(v).is_integer() else f"{v:.1f}"
    return s + unid


def desenhar_barra(scr, y, x, key, v, lo, hi, n):
    d = DEFS.get(key, {})
    c = qualidade(key, v, lo, hi) if v is not None else "linha"
    cel = pontos(v, d["max"]) if contagem(key) else barra(v, lo, hi, n, d.get("target"))
    for i, (ch, tipo) in enumerate(cel[:n]):
        attr = cor(c) | curses.A_BOLD if tipo == "cheio" else cor("aviso") if tipo == "alvo" else cor("linha") | curses.A_BOLD
        escrever(scr, y, x + i, ch, attr)
    return c


# ── pessoas e lugares ────────────────────────────────────────────────────────
DIAS_PRESENCA = 14  # dias na faixa de presença de cada pessoa/lugar


def presencas(linhas):
    """Pessoas e lugares do texto, na ordem em que aparecem: (tipo, chave, nome, visto).
    visto: algum @Nome (você esteve com a pessoa); só ~Nome é mencionada. Lugares contam como vistos."""
    out = {}
    for l in linhas:
        for tipo, _, _, bruto in tokens(l):
            if tipo not in ("pessoa", "lugar"):
                continue
            nome = bruto[1:].rstrip("-_")
            chave = (tipo, nome.lower())
            visto = bruto[0] != "~"
            if chave in out:
                out[chave][3] = out[chave][3] or visto
            else:
                out[chave] = [tipo, chave[1], re.sub(r"[-_]+", " ", nome), visto]
    return [tuple(v) for v in out.values()]


def carregar_entidades():
    """{"pessoa": {chave: {name, days: [[id, data, visto], …]}}, "lugar": {…}} ou None sem servidor."""
    try:
        r = api("GET", "/api/entities", timeout=2)
    except ErroAPI:
        return None
    return {"pessoa": r.get("people", {}), "lugar": r.get("places", {})}


# ── documento ────────────────────────────────────────────────────────────────
class Doc:
    """Uma entrada do diário. `gravado`/`data_gravada` são o que o servidor tem (None: nada ainda)."""

    def __init__(self, data, id=None, corpo="", gravado=None, data_gravada=None, rascunho=None, incerto=False):
        self.id, self.data = id, data
        self.linhas = corpo.rstrip("\n").split("\n") if corpo.strip() else [""]
        self.gravado, self.data_gravada = gravado, data_gravada
        self.rascunho = rascunho  # Path do rascunho local, se houver
        self.incerto = incerto    # aberto sem servidor: pode já existir entrada nesse dia

    @classmethod
    def de_entrada(cls, e):
        b = e["body"].rstrip()
        return cls(e["date"], e["id"], b, b, e["date"])

    @classmethod
    def de_rascunho(cls, p):
        j = json.loads(p.read_text(encoding="utf-8"))
        if "ct" in j:
            j = json.loads(decifrar(j))
        return cls(j["date"], j.get("id"), j["body"], j.get("gravado"), j.get("data_gravada"), p, j.get("incerto", False))

    corpo = property(lambda s: "\n".join(s.linhas).rstrip())
    titulo = property(lambda s: titulo_de(s.corpo)[0])

    def pendente(self):
        if self.id is None:
            return bool(self.corpo.strip())
        return self.corpo != self.gravado or self.data != self.data_gravada

    def guardar_rascunho(self):
        RASCUNHOS.mkdir(parents=True, exist_ok=True)
        if not self.rascunho:
            nome = f"{self.data}-{self.id}" if self.id else f"{self.data}-nova-{int(time.time())}"
            self.rascunho = RASCUNHOS / f"{nome}.json"
        j = {"id": self.id, "date": self.data, "body": self.corpo, "gravado": self.gravado,
             "data_gravada": self.data_gravada, "incerto": self.incerto, "salvo": datetime.now().isoformat(timespec="seconds")}
        tmp = self.rascunho.with_suffix(".tmp")
        tmp.write_text(json.dumps(cifrar(json.dumps(j, ensure_ascii=False))), encoding="utf-8")
        os.chmod(tmp, 0o600)
        tmp.replace(self.rascunho)

    def descartar_rascunho(self):
        if self.rascunho:
            self.rascunho.unlink(missing_ok=True)
            self.rascunho = None

    def enviar(self, forcar=False):
        """Manda para o servidor. Devolve ok, vazio, conflito, apagada ou ja-existe; ErroAPI se não houver conexão."""
        corpo = self.corpo
        if not corpo.strip():
            return "vazio"
        if self.id is not None:
            try:
                atual = api("GET", f"/api/entries/{self.id}")
            except ErroAPI as e:
                if e.status != 404:
                    raise
                if not forcar:
                    return "apagada"
                self.id = None  # sumiu do site: com ^S de novo vira uma entrada nova
            else:
                if not forcar and atual["body"].rstrip() != self.gravado:
                    return "conflito"
        if self.id is None:
            if self.incerto and not forcar and entradas_do_dia(self.data):
                return "ja-existe"
            e = api("POST", "/api/entries", {"date": self.data, "body": corpo})
        else:
            e = api("PUT", f"/api/entries/{self.id}", {"date": self.data, "body": corpo})
        self.id, self.incerto = e["id"], False
        self.gravado, self.data_gravada = e["body"].rstrip(), e["date"]
        self.descartar_rascunho()
        return "ok"


def cifrar_rascunhos_antigos():
    """Rascunhos de antes da cifra, em texto claro: cifra no lugar."""
    for p in RASCUNHOS.glob("*.json"):
        try:
            j = json.loads(p.read_text(encoding="utf-8"))
            if "ct" in j:
                continue
            Doc.de_rascunho(p).guardar_rascunho()
        except (OSError, ValueError, KeyError):
            continue


def rascunhos_ilegiveis():
    """Rascunhos que esta senha não abre (cifrados com uma senha anterior)."""
    n = 0
    for p in RASCUNHOS.glob("*.json"):
        try:
            Doc.de_rascunho(p)
        except (OSError, KeyError):
            continue
        except ValueError:
            n += 1
    return n


def listar_rascunhos():
    itens = []
    for p in RASCUNHOS.glob("*.json"):
        try:
            itens.append((p.stat().st_mtime, Doc.de_rascunho(p)))
        except (OSError, ValueError, KeyError):
            continue
    return [d for _, d in sorted(itens, key=lambda t: t[0], reverse=True)]


def rascunho_de(id=None, data=None):
    for d in listar_rascunhos():
        if (id is not None and d.id == id) or (id is None and d.id is None and d.data == data):
            return d
    return None


def doc_do_dia(iso):
    """A entrada mais recente do dia (ou seu rascunho pendente); se não houver, uma nova."""
    try:
        doc = entradas_do_dia(iso)
    except ErroAPI:
        r = rascunho_de(data=iso)
        if r:
            return r, "pending draft opened"
        return Doc(iso, incerto=True), "server down: the text stays in a draft until it is back"
    # rascunho pendente primeiro: de uma entrada do dia, ou começado offline neste dia
    for e in sorted(doc, key=lambda e: -e["id"]):
        r = rascunho_de(id=e["id"])
        if r:
            return r, "pending draft opened"
    r = rascunho_de(data=iso)
    if r:
        return r, "pending draft opened"
    return (Doc.de_entrada(max(doc, key=lambda e: e["id"])) if doc else Doc(iso)), ""


def quebrar(l, w):
    """Quebra suave de um parágrafo em segmentos (início, fim) de até w colunas."""
    segs, s = [], 0
    while len(l) - s > w:
        q = l.rfind(" ", s, s + w)
        e = s + w if q <= s else q + 1
        segs.append((s, e))
        s = e
    segs.append((s, len(l)))
    return segs


# ── componentes de HUD ───────────────────────────────────────────────────────
def barra_topo(scr, x0, larg, direita=""):
    escrever(scr, 1, x0, "▛▀ ", cor("sinal"))
    escrever(scr, 1, x0 + 3, "AUTOCOGITO", cor("sinal") | curses.A_BOLD)
    escrever(scr, 1, x0 + 14, "// diary terminal", cor("apagado"))
    r = f"T+ {carimbo()}  {direita}".rstrip()
    escrever(scr, 1, x0 + larg - len(r), r, cor("apagado"))


def regua(scr, y, x0, larg, marca=""):
    linha = "".join("┼" if i % 8 == 0 else "─" for i in range(larg))
    escrever(scr, y, x0, linha, cor("linha"))
    if marca:
        escrever(scr, y, x0 + 2, f" {marca} ", cor("apagado"))


def teclas(scr, y, x, pares):
    for tec, acao in pares:
        escrever(scr, y, x, tec, cor("sinal") | curses.A_BOLD)
        escrever(scr, y, x + len(tec) + 1, acao, cor("apagado"))
        x += len(tec) + len(acao) + 4


def perguntar(scr, rotulo, inicial=""):
    texto = list(inicial)
    curses.curs_set(1)
    scr.timeout(-1)
    while True:
        h, w = scr.getmaxyx()
        y = h - 2
        scr.move(y, 0)
        scr.clrtoeol()
        escrever(scr, y, 2, f"▶ {rotulo.upper()} ", cor("sinal") | curses.A_BOLD)
        x = 5 + len(rotulo)
        vis = "".join(texto)[-(w - x - 3):]
        escrever(scr, y, x, vis, cor("texto") | curses.A_BOLD)
        scr.move(y, min(w - 2, x + len(vis)))
        scr.refresh()
        try:
            k = scr.get_wch()
        except curses.error:
            continue
        if k in ("\n", "\r", curses.KEY_ENTER):
            return "".join(texto).strip()
        if k in ("\x1b", "\x11", "\x03"):
            return None
        if k in ("\x7f", "\b", curses.KEY_BACKSPACE):
            if texto:
                texto.pop()
        elif k == "\x15":  # ^U limpa
            texto.clear()
        elif isinstance(k, str) and k.isprintable():
            texto.append(k)


# ── editor ───────────────────────────────────────────────────────────────────
ESTADOS = {  # estado → (rótulo, cor)
    "ok": (" ● SAVED ", "dado"),
    "sujo": (" ◌ SYNCING ", "aviso"),
    "nova": (" ○ NEW ENTRY ", "apagado"),
    "vazio": (" ◌ EMPTY: NOT SENT ", "aviso"),
    "offline": (" ✕ OFFLINE · DRAFT ", "erro"),
    "conflito": (" ! CONFLICT ", "erro"),
    "apagada": (" ! DELETED ON THE SITE ", "erro"),
    "ja-existe": (" ! DAY ALREADY HAS AN ENTRY ", "erro"),
}
TRAVADOS = ("conflito", "apagada", "ja-existe")  # só ^S resolve


class Editor:
    def __init__(self, scr, doc, aviso=""):
        self.scr, self.doc = scr, doc
        self.cy = len(doc.linhas) - 1
        self.cx = len(doc.linhas[-1])
        self.topo = 0
        self.meta_x = None
        self.larg = LARGURA
        self.altura = 1
        self.desfazer, self.refazer = [], []
        self.ult_tipo, self.ult_t = None, 0.0
        self.sujo = doc.pendente()
        self.estado = None
        self.t_edit = 0.0
        self.aviso, self.t_aviso, self.c_aviso = "", 0.0, "dado"
        self.batidas = []  # instantes em que uma palavra foi concluída
        self.hist_data, self.hist = None, {}
        self.foco_painel, self.sel_met, self.lista_painel = False, None, []
        self.escolhendo, self.sel_esc, self.lista_esc = False, 0, []  # ^P a: quais métricas o painel mostra
        self.com_painel = False
        self.ents = None  # pessoas e lugares do servidor (carregado na primeira vez que o painel aparece)
        if aviso:
            self.avisar(aviso, "aviso")

    L = property(lambda s: s.doc.linhas)

    # geometria
    def visuais(self):
        vis, ini = [], {}
        for li, l in enumerate(self.L):
            ini[li] = len(vis)
            vis.extend((li, s, e) for s, e in quebrar(l, self.larg))
        return vis, ini

    def linha_vis(self, vis, ini):
        r = ini[self.cy]
        while r + 1 < len(vis) and vis[r + 1][0] == self.cy and vis[r + 1][1] <= self.cx:
            r += 1
        return r

    # desfazer
    def marcar(self, tipo, forcar=False):
        agora = time.monotonic()
        if forcar or tipo != self.ult_tipo or agora - self.ult_t > 1.0:
            self.desfazer.append(([*self.L], self.cy, self.cx))
            del self.desfazer[:-300]
            self.refazer.clear()
        self.ult_tipo, self.ult_t = tipo, agora
        self.tocar(agora)
        self.meta_x = None

    def tocar(self, agora=None):
        self.sujo, self.t_edit = True, agora or time.monotonic()
        if self.estado not in TRAVADOS:
            self.estado = None

    def voltar(self, de, para):
        if not de:
            return
        para.append(([*self.L], self.cy, self.cx))
        linhas, self.cy, self.cx = de.pop()
        self.doc.linhas[:] = linhas
        self.tocar()
        self.ult_tipo = None

    def avisar(self, msg, c="dado"):
        self.aviso, self.t_aviso, self.c_aviso = msg, time.monotonic(), c

    def salvar(self, manual=False):
        d = self.doc
        if not d.pendente():
            if d.id is not None and not d.corpo.strip():
                self.estado = "vazio"
            else:
                self.sujo, self.estado = False, None
                d.descartar_rascunho()
            self.t_edit = float("inf")
            return
        try:
            r = d.enviar(forcar=manual and self.estado in TRAVADOS)
        except ErroAPI as e:
            d.guardar_rascunho()
            self.estado, self.t_edit = "offline", time.monotonic() + 10  # tenta de novo em ~12 s
            self.avisar(f"{e} · draft in {curto(d.rascunho)}", "erro")
            return
        self.estado = r
        if r == "ok":
            self.sujo = False
            if manual:
                self.avisar(f"SAVED → entry #{d.id:04d}")
        elif r == "vazio":
            self.t_edit = float("inf")
            self.avisar("empty text is not sent to the site: the previous version stays there", "aviso")
        else:
            d.guardar_rascunho()
            self.avisar({
                "conflito": "the entry changed on the site since you opened it. ^S again overwrites it",
                "apagada": "the entry was deleted on the site. ^S again saves it as a new entry",
                "ja-existe": "this day already has an entry on the site. ^S again creates another (or ^O and open that one)",
            }[r] + f" · draft in {curto(d.rascunho)}", "erro")

    def mudar_data(self):
        s = perguntar(self.scr, "date", self.doc.data)
        if not s:
            return
        nova = ler_data(s, self.doc.data)
        if not nova:
            self.avisar(f"date not understood: {s}  (YYYY-MM-DD, DD/MM, yesterday, -1, +1)", "erro")
        elif nova != self.doc.data:
            self.doc.data = nova
            self.tocar(1.0)  # grava na próxima volta
            self.avisar(f"date → {data_longa(nova)}")

    # teclas: devolve None para continuar, ou "sair" / "dias" / "entradas"
    def tecla(self, k):
        L = self.L
        vis, ini = self.visuais()
        if k == "\x10":                            # ^P
            if not self.com_painel:
                self.avisar("the metrics panel needs a window 98 columns wide or more", "aviso")
            else:
                self.foco_painel = not self.foco_painel
                self.escolhendo = False
            return None
        if self.foco_painel and k not in ("\x11", "\x03", "\x0f", "\x05", "\x13", "\x04", "\x1a", "\x19"):
            return self.tecla_painel(k)
        if isinstance(k, str):
            if k in ("\x11", "\x03"):          # ^Q ^C
                return "sair"
            if k == "\x0f":                    # ^O
                return "dias"
            if k == "\x05":                    # ^E
                return "entradas"
            if k == "\x13":                    # ^S
                self.salvar(manual=True)
                if self.estado is None and not self.sujo:
                    self.avisar("nothing new: already saved")
            elif k == "\x04":                  # ^D
                self.mudar_data()
            elif k == "\x1a":                  # ^Z
                self.voltar(self.desfazer, self.refazer)
            elif k == "\x19":                  # ^Y
                self.voltar(self.refazer, self.desfazer)
            elif k in ("\n", "\r"):
                self.marcar("quebra", forcar=True)
                l = L[self.cy]
                L[self.cy], resto = l[: self.cx], l[self.cx:]
                L.insert(self.cy + 1, resto)
                self.cy, self.cx = self.cy + 1, 0
            elif k in ("\x7f", "\b"):
                self.apagar_tras()
            elif k == "\t":
                self.inserir("    ")
            elif k.isprintable():
                if k == " " and self.cx > 0 and L[self.cy][self.cx - 1] != " ":
                    self.batidas.append(time.monotonic())
                self.inserir(k, forcar=(k == " "))
            return None

        nome = curses.keyname(k) if k >= 0 else b""
        if k == curses.KEY_BACKSPACE:
            self.apagar_tras()
        elif k == curses.KEY_DC:
            self.marcar("del")
            if self.cx < len(L[self.cy]):
                L[self.cy] = L[self.cy][: self.cx] + L[self.cy][self.cx + 1:]
            elif self.cy + 1 < len(L):
                L[self.cy] += L.pop(self.cy + 1)
        elif nome in (b"kLFT5", b"kLFT3"):
            self.palavra(-1)
        elif nome in (b"kRIT5", b"kRIT3"):
            self.palavra(1)
        elif k == curses.KEY_LEFT:
            if self.cx > 0:
                self.cx -= 1
            elif self.cy > 0:
                self.cy -= 1
                self.cx = len(L[self.cy])
            self.meta_x = None
        elif k == curses.KEY_RIGHT:
            if self.cx < len(L[self.cy]):
                self.cx += 1
            elif self.cy + 1 < len(L):
                self.cy, self.cx = self.cy + 1, 0
            self.meta_x = None
        elif k == curses.KEY_UP:
            self.vertical(-1, vis, ini)
        elif k == curses.KEY_DOWN:
            self.vertical(1, vis, ini)
        elif k == curses.KEY_PPAGE:
            self.vertical(-(self.altura - 1), vis, ini)
        elif k == curses.KEY_NPAGE:
            self.vertical(self.altura - 1, vis, ini)
        elif k == curses.KEY_HOME:
            self.cx = vis[self.linha_vis(vis, ini)][1]
            self.meta_x = None
        elif k == curses.KEY_END:
            li, s, e = vis[self.linha_vis(vis, ini)]
            self.cx = e if e == len(L[li]) else max(s, e - 1)
            self.meta_x = None
        return None

    def inserir(self, s, forcar=False):
        self.marcar("letra", forcar)
        l = self.L[self.cy]
        self.L[self.cy] = l[: self.cx] + s + l[self.cx:]
        self.cx += len(s)

    def apagar_tras(self):
        L = self.L
        self.marcar("apaga")
        if self.cx > 0:
            L[self.cy] = L[self.cy][: self.cx - 1] + L[self.cy][self.cx:]
            self.cx -= 1
        elif self.cy > 0:
            self.cx = len(L[self.cy - 1])
            L[self.cy - 1] += L.pop(self.cy)
            self.cy -= 1

    def palavra(self, d):
        l = self.L[self.cy]
        if d < 0:
            if self.cx == 0 and self.cy > 0:
                self.cy -= 1
                self.cx = len(self.L[self.cy])
                return
            i = self.cx
            while i > 0 and l[i - 1] == " ":
                i -= 1
            while i > 0 and l[i - 1] != " ":
                i -= 1
        else:
            if self.cx == len(l) and self.cy + 1 < len(self.L):
                self.cy, self.cx = self.cy + 1, 0
                return
            i = self.cx
            while i < len(l) and l[i] != " ":
                i += 1
            while i < len(l) and l[i] == " ":
                i += 1
        self.cx = i
        self.meta_x = None

    def vertical(self, d, vis, ini):
        r = self.linha_vis(vis, ini)
        if self.meta_x is None:
            self.meta_x = self.cx - vis[r][1]
        nr = max(0, min(len(vis) - 1, r + d))
        if nr == r:
            self.cx = 0 if d < 0 else len(self.L[self.cy])
            return
        li, s, e = vis[nr]
        lim = e if e == len(self.L[li]) else max(s, e - 1)
        self.cy, self.cx = li, min(s + self.meta_x, lim)

    # desenho
    def velocidade(self):
        agora = time.monotonic()
        self.batidas = [t for t in self.batidas if agora - t < 120]
        ppm = sum(1 for t in self.batidas if agora - t < 60)
        baldes = [0] * 8
        for t in self.batidas:
            baldes[min(7, int((agora - t) // 15))] += 1
        baldes.reverse()
        topo = max(4, max(baldes))
        return ppm, "".join(FAISCAS[max(1, round(b / topo * 8))] for b in baldes)

    def rotulo_estado(self):
        if self.estado in ESTADOS:
            return ESTADOS[self.estado]
        if self.sujo:
            return ESTADOS["sujo"]
        return ESTADOS["ok"] if self.doc.id is not None else ESTADOS["nova"]

    def historico(self):
        """Métricas dos 6 dias antes da data da entrada, e de outras entradas do mesmo dia (um pedido por data)."""
        d = self.doc.data
        if self.hist_data == d:
            return self.hist
        self.hist_data, self.hist = d, {}
        ini = (date.fromisoformat(d) - timedelta(days=DIAS_FAISCA - 1)).isoformat()
        try:
            es = api("GET", "/api/entries?" + urllib.parse.urlencode({"from": ini, "to": d, "limit": 500}), timeout=2)["entries"]
        except ErroAPI:
            return self.hist
        por_dia = {}
        for e in es:
            if e["id"] != self.doc.id:
                por_dia.setdefault(e["date"], []).append(e)
        self.hist = {dia: metricas_do_dia(v) for dia, v in por_dia.items()}
        return self.hist

    def chaves_painel(self, atual):
        """Métricas do painel: as escolhidas (ou as fixadas no site) e as numéricas que o texto usa."""
        fixas = escolha_painel()
        usadas = [k for k, v in atual.items() if k not in fixas and not isinstance(v, str)]
        return fixas + usadas

    # escolha das métricas do painel (^P a)
    def opcoes_escolha(self):
        """Escolhidas primeiro (na ordem do painel), depois as outras numéricas do site e do texto."""
        esc = escolha_painel()
        resto = sorted((k for k, m in DEFS.items() if m.get("type") != "text" and k not in esc),
                       key=lambda k: DEFS[k].get("sort", 0))
        texto = [k for k, v in metricas(self.L).items() if not isinstance(v, str) and k not in esc and k not in resto]
        return esc, esc + resto + texto

    def desenhar_escolha(self, px, y0, altura):
        scr = self.scr
        esc, ops = self.opcoes_escolha()
        self.lista_esc = ops
        self.sel_esc = max(0, min(self.sel_esc, len(ops) - 1))
        escrever(scr, y0, px, "▌PANEL", cor("sinal") | curses.A_BOLD)
        escrever(scr, y0, px + 8, "which metrics show", cor("aviso"))
        if not ops:
            escrever(scr, y0 + 2, px, "no metrics yet", cor("linha") | curses.A_BOLD)
            return
        vagas = max(1, altura - 4)
        ini = max(0, min(self.sel_esc - vagas // 2, len(ops) - vagas))
        for i, k in enumerate(ops[ini:ini + vagas], start=ini):
            y = y0 + 2 + i - ini
            sel = i == self.sel_esc
            ligada = k in esc
            if sel:
                escrever(scr, y, px - 2, "▶", cor("sinal") | curses.A_BOLD)
            escrever(scr, y, px, "■" if ligada else "□", cor("dado") | curses.A_BOLD if ligada else cor("linha") | curses.A_BOLD)
            escrever(scr, y, px + 2, k[:12], cor("sinal") | curses.A_BOLD if sel else cor("texto") if ligada else cor("apagado"))
            d = DEFS.get(k)
            rotulo = (d.get("label") or "") if d else "text only"
            if d and d.get("pinned"):
                rotulo += " · pinned"
            escrever(scr, y, px + 15, rotulo[: PAINEL - 15], cor("apagado"))
        if ler_config().get("painel") is None:
            escrever(scr, y0 + altura - 1, px, "(default: the site's pinned ones)", cor("linha") | curses.A_BOLD)

    def tecla_escolha(self, k):
        esc, ops = self.opcoes_escolha()
        if not ops:
            self.escolhendo = False
            return
        i = self.sel_esc = max(0, min(self.sel_esc, len(ops) - 1))
        m = ops[i]
        nome = curses.keyname(k) if isinstance(k, int) and k >= 0 else b""
        if k in (curses.KEY_UP, "k"):
            self.sel_esc = max(0, i - 1)
        elif k in (curses.KEY_DOWN, "j"):
            self.sel_esc = min(len(ops) - 1, i + 1)
        elif k in (" ", "\n", "\r", curses.KEY_ENTER, "x"):
            novo = [x for x in esc if x != m] if m in esc else esc + [m]
            gravar_config(painel=novo)
            if m not in esc:  # a recém-ligada vai para o fim das escolhidas: o cursor vai junto
                self.sel_esc = len(novo) - 1
        elif k in ("K", curses.KEY_SR) or nome == b"kUP":
            if m in esc and i > 0:
                esc[i - 1], esc[i] = esc[i], esc[i - 1]
                gravar_config(painel=esc)
                self.sel_esc = i - 1
        elif k in ("J", curses.KEY_SF) or nome == b"kDN":
            if m in esc and i < len(esc) - 1:
                esc[i + 1], esc[i] = esc[i], esc[i + 1]
                gravar_config(painel=esc)
                self.sel_esc = i + 1
        elif k == "r":
            gravar_config(painel=None)
            self.avisar("panel back to the default: the site's pinned metrics")
        elif k in ("\x1b", "a", "\t"):
            self.escolhendo = False
        elif k == "\x10":
            self.escolhendo = self.foco_painel = False

    def painel(self, px, y0, altura):
        """Painel de métricas: barra ou contagem, valor e a faísca dos últimos dias (a entrada é o último ponto)."""
        scr = self.scr
        if self.foco_painel and self.escolhendo:
            return self.desenhar_escolha(px, y0, altura)
        atual = metricas(self.L)
        hist = self.historico()
        dias = [(date.fromisoformat(self.doc.data) - timedelta(days=i)).isoformat() for i in range(DIAS_FAISCA - 1, -1, -1)]
        chaves = self.chaves_painel(atual)
        self.lista_painel = chaves
        if self.foco_painel and self.sel_met not in chaves:
            self.sel_met = chaves[0] if chaves else None
        textos = [k for k, v in atual.items() if isinstance(v, str)]

        if self.foco_painel:
            escrever(scr, y0, px, "▌METRICS", cor("sinal") | curses.A_BOLD)
            escrever(scr, y0, px + 10, "adjusting", cor("aviso"))
        else:
            escrever(scr, y0, px, "METRICS", cor("texto") | curses.A_BOLD)
            escrever(scr, y0, px + 9, "^P adjust", cor("linha") | curses.A_BOLD)
        rot = f"{DIAS_FAISCA} DAYS ▸"
        escrever(scr, y0, px + PAINEL - len(rot), rot, cor("apagado"))
        y = y0 + 2
        for k in chaves:
            if y >= y0 + altura - 1:
                break
            v = atual.get(k)
            serie = [v if dia == self.doc.data and v is not None else hist.get(dia, {}).get(k) for dia in dias]
            lo, hi = escala(k, [x for x in serie if x is not None])
            sel = self.foco_painel and k == self.sel_met
            rotulo = (DEFS.get(k, {}).get("label") or k).lower()
            nome = rotulo if len(rotulo) <= 8 else k[:8]
            if sel:
                escrever(scr, y, px - 2, "▶", cor("sinal") | curses.A_BOLD)
            escrever(scr, y, px, nome, cor("sinal") | curses.A_BOLD if sel else cor("texto") if v is not None else cor("apagado"))
            c = desenhar_barra(scr, y, px + 10, k, v, lo, hi, 10)
            val = fmt_valor(k, v) if v is not None else "—"
            escrever(scr, y, px + 21, val.rjust(5)[:6], cor(c) | curses.A_BOLD if v is not None else cor("linha"))
            f = faisca(serie, lo, hi)
            escrever(scr, y, px + PAINEL - len(f), f[:-1], cor("apagado"))
            escrever(scr, y, px + PAINEL - 1, f[-1], cor(c) | curses.A_BOLD if v is not None else cor("linha"))
            y += 1
            if sel:  # a escala da métrica escolhida
                escrever(scr, y, px + 1, descrever_escala(k, lo, hi)[: PAINEL - 1], cor("aviso"))
                y += 1
        for k in textos:
            if y >= y0 + altura - 1:
                break
            escrever(scr, y, px, k[:9], cor("texto"))
            escrever(scr, y, px + 10, str(atual[k])[: PAINEL - 10], cor("dado"))
            y += 1
        if not chaves and not textos:
            escrever(scr, y0 + 2, px, "write mood:7 sleep:8h…", cor("linha") | curses.A_BOLD)
            y = y0 + 3
        self.painel_gente(px, y + 1, y0 + altura - 1)

    def painel_gente(self, px, y, fim):
        """Pessoas e lugares do texto: presença nos últimos dias, quantos dias no total e há quanto tempo
        foi a vez anterior; nome que o diário não conhece vira "nova", com o parecido mais próximo."""
        scr = self.scr
        itens = presencas(self.L)
        if not itens or y + 2 > fim:
            return
        if self.ents is None:
            self.ents = carregar_entidades() or {}
        escrever(scr, y, px, "PEOPLE · PLACES", cor("texto") | curses.A_BOLD)
        rot = f"{DIAS_PRESENCA} DAYS ▸"
        escrever(scr, y, px + PAINEL - len(rot), rot, cor("apagado"))
        y += 2
        hoje = self.doc.data
        dias = [(date.fromisoformat(hoje) - timedelta(days=i)).isoformat() for i in range(DIAS_PRESENCA - 1, -1, -1)]
        for tipo, chave, nome, visto in itens:
            if y >= fim:
                escrever(scr, y - 1, px + PAINEL - 1, "…", cor("apagado"))
                break
            base = self.ents.get(tipo)
            reg = (base or {}).get(chave)
            # outras entradas (esta fica de fora: o que está no texto agora é o que vale)
            outros = {}
            for id_, d, v in (reg or {}).get("days", []):
                if id_ != self.doc.id:
                    outros[d] = outros.get(d, 0) or v
            c = COR_TOKEN[tipo]
            sigilo = "!" if tipo == "lugar" else "@" if visto else "~"
            escrever(scr, y, px, sigilo, cor(c) | curses.A_BOLD)
            escrever(scr, y, px + 1, nome[:8], cor(c) if visto else cor("apagado"))
            for i, d in enumerate(dias):
                if d == hoje:
                    ch, attr = ("●" if visto else "○"), cor(c) | curses.A_BOLD
                elif d in outros:
                    ch, attr = ("●" if outros[d] else "○"), cor(c)
                else:
                    ch, attr = "·", cor("linha") | curses.A_BOLD
                escrever(scr, y, px + 10 + i, ch, attr)
            if base is None:  # servidor fora: só a faixa de hoje
                info, ci = "", "apagado"
            elif not outros:
                info, ci = "new", "aviso"
            else:
                n = len(outros) + (hoje not in outros)
                antes = [d for d in outros if d <= hoje]
                if not antes:
                    gap, ci = "1st", "aviso"
                else:
                    g = (date.fromisoformat(hoje) - date.fromisoformat(max(antes))).days
                    gap = "today" if g == 0 else f"{g}d"
                    ci = "aviso" if g >= 30 else "apagado"
                info = f"{n}× {gap}"
            escrever(scr, y, px + PAINEL - len(info), info, cor(ci) | (curses.A_BOLD if ci == "aviso" else 0))
            y += 1
            if info == "new" and y < fim:
                conhecidos = [k for k, r in base.items() if k != chave and any(x[0] != self.doc.id for x in r["days"])]
                parecido = difflib.get_close_matches(chave, conhecidos, n=1, cutoff=0.75)
                if parecido:
                    dica = f"  ≈ {sigilo}{base[parecido[0]]['name'].replace(' ', '-')}?"
                    escrever(scr, y, px, dica[:PAINEL], cor("apagado") | curses.A_ITALIC)
                    y += 1

    # ajuste de métricas pelo painel
    def mudar_metrica(self, k, v):
        corpo = "\n".join(self.L)
        novo = definir_metrica(corpo, k, v)
        if novo == corpo:
            return
        self.marcar(f"metrica:{k}")
        self.doc.linhas[:] = novo.split("\n")
        self.cy = min(self.cy, len(self.L) - 1)
        self.cx = min(self.cx, len(self.L[self.cy]))

    def ajustar(self, k, sentido):
        atual = metricas(self.L).get(k)
        d = DEFS.get(k, {})
        lo, hi = d.get("min"), d.get("max")
        if atual is None or isinstance(atual, str):
            # primeiro toque: parte da meta, do último valor conhecido, ou do meio da escala
            ultimos = [m[k] for _, m in sorted(self.historico().items()) if k in m]
            base = d.get("target")
            if base is None and ultimos:
                base = ultimos[-1]
            if base is None:
                base = round((lo + hi) / 2) if lo is not None and hi is not None else (lo or 0)
            v = base
        else:
            v = atual + sentido * passo(k)
        if lo is not None:
            v = max(lo, v)
        if hi is not None:
            v = min(hi, v)
        self.mudar_metrica(k, round(v, 2))

    def tecla_painel(self, k):
        if self.escolhendo:
            return self.tecla_escolha(k)
        if k == "a":
            self.escolhendo = True
            _, ops = self.opcoes_escolha()
            self.sel_esc = ops.index(self.sel_met) if self.sel_met in ops else 0
            return
        ks = self.lista_painel
        if not ks:
            self.foco_painel = False
            return
        i = ks.index(self.sel_met) if self.sel_met in ks else 0
        m = ks[i]
        d = DEFS.get(m, {})
        if k in (curses.KEY_UP, "k"):
            i = max(0, i - 1)
        elif k in (curses.KEY_DOWN, "j"):
            i = min(len(ks) - 1, i + 1)
        elif k in (curses.KEY_LEFT, "h", "-"):
            self.ajustar(m, -1)
        elif k in (curses.KEY_RIGHT, "l", "+", "="):
            self.ajustar(m, +1)
        elif k in (curses.KEY_PPAGE, curses.KEY_NPAGE):
            for _ in range(5):
                self.ajustar(m, 1 if k == curses.KEY_NPAGE else -1)
        elif k in ("\x7f", "\b", curses.KEY_BACKSPACE, curses.KEY_DC):
            self.mudar_metrica(m, None)
        elif k == "x":  # tira do painel (o que está escrito no texto continua aparecendo)
            esc = escolha_painel()
            if m in esc:
                gravar_config(painel=[x for x in esc if x != m])
                if m in metricas(self.L):
                    self.avisar(f"{m} left the panel, but stays here while it is in the text", "aviso")
                else:
                    self.avisar(f"{m} left the panel  (^P a to choose)")
                    i = min(i, len(ks) - 2)
                    ks = [x for x in ks if x != m] or [None]
        elif isinstance(k, str) and k.isdigit() and contagem(m):
            n = int(k) or 10
            if n <= d["max"] and (d.get("min") is None or n >= d["min"]):
                self.mudar_metrica(m, n)
        elif k in ("\n", "\r", curses.KEY_ENTER) or (isinstance(k, str) and k.isdigit()):
            s = perguntar(self.scr, f"{m} ({descrever_escala(m, *escala(m, []))})", k if isinstance(k, str) and k.isdigit() else "")
            if s:
                try:
                    v = float(s.replace(",", "."))
                except ValueError:
                    self.avisar(f"number not understood: {s}", "erro")
                else:
                    self.mudar_metrica(m, v)
        elif k in ("\x1b", "\x10", "\t"):
            self.foco_painel = False
        self.sel_met = ks[i]

    def desenhar(self):
        scr = self.scr
        h, w = scr.getmaxyx()
        com_painel = self.com_painel = w >= 7 + 50 + 3 + PAINEL + 4
        if not com_painel:
            self.foco_painel = False
        if com_painel:
            self.larg = larg = max(50, min(LARGURA, w - 7 - 3 - PAINEL - 6))
            hl = 7 + larg + 3 + PAINEL
            hx = (w - hl) // 2
            x0 = hx + 7
        else:
            self.larg = larg = max(20, min(LARGURA, w - 16))
            x0 = (w - larg) // 2 + 3
            hx = x0 - 7  # coluna do HUD (inclui a margem de endereços)
            hl = larg + 7
        y0 = 5
        self.altura = altura = max(1, h - y0 - 4)

        vis, ini = self.visuais()
        r = self.linha_vis(vis, ini)
        if r < self.topo:
            self.topo = r
        if r >= self.topo + altura:
            self.topo = r - altura + 1

        scr.erase()
        d = self.doc
        barra_topo(scr, hx, hl)
        # linha 2: data e número da entrada
        escrever(scr, 2, hx, "▌", cor("sinal"))
        dl = data_longa(d.data)
        escrever(scr, 2, hx + 2, dl, cor("texto") | curses.A_BOLD)
        num = f"/ ENTRY #{d.id:04d}" if d.id is not None else "/ NEW ENTRY"
        escrever(scr, 2, hx + 3 + len(dl), num, cor("apagado"))
        hoje = date.today().isoformat()
        if d.data != hoje:
            marca = "◂ BACKDATED" if d.data < hoje else "▸ FUTURE"
            escrever(scr, 2, hx + hl - len(marca), marca, cor("aviso") | curses.A_BOLD)
        # linha 3: o que o servidor vai extrair
        x, lim = hx + 2, hx + hl
        g = entidades(self.L)
        if not any(g.values()):
            escrever(scr, 3, x, "@person  ~mentioned  !place  #tag  metric:5  [x] habit", cor("linha"))
        for tipo in ("pessoa", "lugar", "tag") + (() if com_painel else ("metrica",)):
            for item in g[tipo]:
                if x + len(item) > lim - 4:
                    escrever(scr, 3, x, "…", cor("apagado"))
                    break
                escrever(scr, 3, x, item, cor(COR_TOKEN[tipo]))
                x += len(item) + 2
        regua(scr, 4, hx, hl)

        for i in range(altura):
            j = self.topo + i
            if j >= len(vis):
                break
            li, s, e = vis[j]
            linha = self.L[li]
            if s == 0:
                escrever(scr, y0 + i, hx, f"{li:04X}", cor("linha") | curses.A_BOLD)
            escrever(scr, y0 + i, x0 - 2, "│", cor("linha") | curses.A_BOLD)
            for a, b, attr in pintar(linha, cor("texto")):
                a, b = max(a, s), min(b, e)
                if a < b:
                    escrever(scr, y0 + i, x0 + a - s, linha[a:b], attr)
        if com_painel:
            for i in range(altura):
                escrever(scr, y0 + i, x0 + larg + 1, "┊", cor("linha"))
            self.painel(x0 + larg + 3, y0, altura)

        # telemetria
        regua(scr, h - 3, hx, hl)
        n = palavras(self.L)
        chars = sum(len(l) for l in self.L)
        ppm, faisca = self.velocidade()
        rot, c = self.rotulo_estado()
        campos = [("WORDS", f"{n:05d}"), ("CHARS", f"{chars:06d}"), ("SPEED", f"{faisca} {ppm:03d}WPM")]
        x = hx
        for nome, val in campos:
            escrever(scr, h - 2, x, nome, cor("apagado"))
            escrever(scr, h - 2, x + len(nome) + 1, val, cor("sinal") | curses.A_BOLD)
            x += len(nome) + len(val) + 4
        escrever(scr, h - 3, hx + hl - len(rot) - 2, rot, cor(c) | curses.A_BOLD)

        if self.aviso and time.monotonic() - self.t_aviso < 5:
            escrever(scr, h - 1, hx, self.aviso, cor(self.c_aviso))
        elif self.foco_painel and self.escolhendo:
            teclas(scr, h - 1, hx, (("↑↓", "metric"), ("space", "show/hide"), ("J K", "move"),
                                    ("r", "site default"), ("ESC", "back")))
        elif self.foco_painel:
            teclas(scr, h - 1, hx, (("↑↓", "metric"), ("←→", "adjust"), ("0-9", "rating"), ("⏎", "type"),
                                    ("⌫", "delete"), ("a", "choose"), ("x", "hide"), ("ESC", "text")))
        else:
            teclas(scr, h - 1, hx, (("^S", "save"), ("^D", "date"), ("^O", "days"), ("^E", "entries"),
                                    ("^Z ^Y", "undo/redo"), ("^Q", "quit")) + ((("^P", "metrics"),) if com_painel else ()))

        li, s, e = vis[r]
        if self.foco_painel:
            curses.curs_set(0)
            scr.refresh()
            return
        try:
            curses.curs_set(1)
            scr.move(y0 + r - self.topo, x0 + self.cx - s)
        except curses.error:
            pass
        scr.refresh()

    def rodar(self):
        scr = self.scr
        while True:
            self.desenhar()
            scr.timeout(1000)
            try:
                k = scr.get_wch()
            except curses.error:
                k = None
            if k == curses.KEY_RESIZE:
                continue
            if k is not None:
                # drena o que já está na fila (colar texto não redesenha a cada letra)
                fila = [k]
                scr.timeout(0)
                while True:
                    try:
                        fila.append(scr.get_wch())
                    except curses.error:
                        break
                for kk in fila:
                    acao = self.tecla(kk)
                    if acao:
                        return self.fechar(acao)
            if self.sujo and time.monotonic() - self.t_edit > 2:
                if self.estado in TRAVADOS:
                    self.doc.guardar_rascunho()  # mantém o rascunho em dia até você decidir
                    self.t_edit = float("inf")
                else:
                    self.salvar()

    def fechar(self, acao):
        if self.estado not in TRAVADOS:
            self.salvar()
        elif self.sujo:
            self.doc.guardar_rascunho()
        return acao


# ── abertura ─────────────────────────────────────────────────────────────────
# A marca do site (components/hud/Sidebar.tsx, app/icon.svg): três traços que quase fecham um
# triângulo em volta de um ponto. Desenhada em braille: 2×4 pontos por célula, um ponto por unidade do svg.
TRACOS = (((17.1, 10.4), (8.4, 26.6)), ((11.3, 32.0), (28.7, 32.0)), ((31.6, 26.6), (22.9, 10.4)))
PONTOS = ((0, 0, 0x01), (0, 1, 0x02), (0, 2, 0x04), (1, 0, 0x08), (1, 1, 0x10), (1, 2, 0x20), (0, 3, 0x40), (1, 3, 0x80))
LOGO_L, LOGO_A = 20, 10  # células


def marca(progresso, losango):
    """Duas camadas de LOGO_A linhas em braille: os traços (cada um desenhado até progresso[i], 0..1) e o losango."""
    tracos, centro = [], []
    for r in range(LOGO_A):
        lt, lc = [], []
        for c in range(LOGO_L):
            bt = bc = 0
            for dx, dy, bit in PONTOS:
                x, y = c * 2 + dx + 0.5, r * 4 + dy + 0.5
                for (a, b), p in zip(TRACOS, progresso):
                    if p <= 0:
                        continue
                    vx, vy = b[0] - a[0], b[1] - a[1]
                    t = max(0.0, min(1.0, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy)))
                    if t <= p and math.hypot(x - a[0] - t * vx, y - a[1] - t * vy) <= 1.45:
                        bt |= bit
                        break
                if losango and abs(x - 20) + abs(y - 23) <= 3.5:
                    bc |= bit
            lt.append(chr(0x2800 + bt) if bt else " ")
            lc.append(chr(0x2800 + bc) if bc else " ")
        tracos.append("".join(lt))
        centro.append("".join(lc))
    return tracos, centro


# O nome em blocos de quartos (2×2 pixels por célula): cada letra é geometria (contorno de retângulo
# arredondado, barras), rasterizada com supersampling, para curvas lisas em vez de pixels grossos.
QUARTOS = " ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█"
NOME_A = 5                       # linhas de texto
_H, _E, _W, _R = NOME_A * 2.0, 1.5, 6.0, 2.8  # altura, traço, largura, raio (1 unidade = 1 coluna = ½ linha)


def _caixa(x, y, x0, y0, x1, y1, r):
    """Distância com sinal até um retângulo arredondado."""
    qx = abs(x - (x0 + x1) / 2) - ((x1 - x0) / 2 - r)
    qy = abs(y - (y0 + y1) / 2) - ((y1 - y0) / 2 - r)
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r


def _anel(x, y):
    h = _E / 2
    return abs(_caixa(x, y, h, h, _W - h, _H - h, _R)) <= h


def _ret(x, y, x0, y0, x1, y1):
    return x0 <= x <= x1 and y0 <= y <= y1


LETRAS = {  # letra: (largura, teste do ponto)
    "C": (_W, lambda x, y: _anel(x, y) and not (x > _W * .55 and _H * .3 < y < _H * .7)),
    "O": (_W, _anel),
    "G": (_W, lambda x, y: (_anel(x, y) and not (x > _W * .55 and _H * .28 < y < _H * .5))
          or _ret(x, y, _W * .5, _H * .5 - _E / 2, _W, _H * .5 + _E / 2)
          or _ret(x, y, _W - _E, _H * .5, _W, _H - _R)),
    "I": (2 + _E, lambda x, y: _ret(x, y, 1, 0, 1 + _E, _H)),
    "T": (_W - .5, lambda x, y: _ret(x, y, 0, 0, _W - .5, _E) or _ret(x, y, (_W - .5 - _E) / 2, 0, (_W - .5 + _E) / 2, _H)),
}


def letreiro(texto, ss=4):
    pos, x = [], 0
    for ch in texto:  # cada letra começa numa coluna inteira, para todas saírem iguais
        pos.append((x, *LETRAS[ch]))
        x = math.ceil(x + LETRAS[ch][0] + 1)
    larg = x - 1
    linhas = []
    for r in range(NOME_A):
        linha = ""
        for c in range(larg):
            v = 0
            for k, (dx, dy) in enumerate(((0, 0), (1, 0), (0, 1), (1, 1))):
                n = 0
                for sx in range(ss):
                    for sy in range(ss):
                        px, py = c + (dx + (sx + .5) / ss) / 2, r * 2 + dy + (sy + .5) / ss
                        n += any(x0 <= px <= x0 + lw and f(px - x0, py) for x0, lw, f in pos)
                if 2 * n >= ss * ss:
                    v |= 1 << k
            linha += QUARTOS[v]
        linhas.append(linha)
    return linhas


def abertura(scr):
    """Abertura de ~3 s: a marca se desenha, o nome decodifica, o log mostra o servidor. Qualquer tecla pula."""
    import random
    curses.curs_set(0)
    scr.timeout(0)
    try:
        n = api("GET", "/api/entries?limit=1", timeout=2)["total"]
        servidor, c_serv = f"{URL.split('//')[-1]} · {n} entries", "dado"
    except ErroAPI:
        servidor, c_serv = f"{URL.split('//')[-1]} · OFFLINE", "erro"
    nr = len(listar_rascunhos())
    log = [
        ("three cores", "▲ in sync", "sinal"),
        ("server", servidor, c_serv),
        ("markup", None, None),
        ("drafts", f"{nr} pending" if nr else "none", "aviso" if nr else "apagado"),
        ("cogito ∴", "sum", "dado"),
    ]
    nome = letreiro("COGITO")
    ln = len(nome[0])
    quadros = 80  # × 0,04 s
    t0 = time.monotonic()
    B = curses.A_BOLD

    def tecla():
        try:
            return scr.get_wch() not in (None, curses.KEY_RESIZE)
        except curses.error:
            return False

    for q in range(quadros + 1):
        h, w = scr.getmaxyx()
        com_logo = h >= 24 and w >= LOGO_L + 4 + ln + 2
        lb = LOGO_L + 4 if com_logo else 0
        bx = max(0, (w - max(lb + max(31, ln), 52)) // 2)
        y = max(0, h // 2 - (11 if com_logo else 10))
        tx, ty = bx + lb, y + (1 if com_logo else 0)
        scr.erase()

        # 1) a marca: um traço de cada vez, depois o ponto acende
        if com_logo:
            prog = [max(0.0, min(1.0, (q - d) / 12)) for d in (2, 9, 16)]
            tr, ce = marca(prog, q >= 28)
            for i, l in enumerate(tr):
                for j, ch in enumerate(l):
                    if ch != " ":
                        escrever(scr, y + i, bx + j, ch, cor("sinal") | B)
            quente = q < 42 and (q // 2) % 2 == 0
            for i, l in enumerate(ce):
                for j, ch in enumerate(l):
                    if ch != " ":
                        escrever(scr, y + i, bx + j, ch, cor("texto" if quente else "sinal") | B)

        # 2) o nome, como na barra lateral: AUTO espaçado, COGITO grande, 私的記録 / PRIVATE LOG
        auto = "A   U   T   O"
        escrever(scr, ty, tx, auto[: max(0, q - 18)], cor("texto"))
        if q >= 22:
            for i, linha in enumerate(nome):
                for j, ch in enumerate(linha):
                    if ch == " ":
                        continue
                    fixa = q >= 26 + j * 0.4
                    escrever(scr, ty + 2 + i, tx + j, ch if fixa else random.choice("░▒▓"),
                             cor("sinal") | (B if fixa else curses.A_DIM))
        if q >= 42:
            escrever(scr, ty + 8, tx, "私的記録", cor("apagado"))
            escrever(scr, ty + 8, tx + 9, "/ PRIVATE LOG", cor("apagado"))
            escrever(scr, ty + 9, tx, "━" * int(min(1.0, (q - 42) / 8) * ln), cor("sinal"))
        if q >= 50:
            escrever(scr, ty + 10, tx, "personal instrumentality system", cor("linha") | B)

        # 3) barra e log de boot
        py = y + (LOGO_A + 3 if com_logo else 12)
        p = max(0.0, min(1.0, (q - 10) / 52))
        cheio = int(p * 30)
        escrever(scr, py, bx, "INITIALIZING", cor("apagado"))
        escrever(scr, py, bx + 14, "▮" * cheio + "▯" * (30 - cheio), cor("sinal"))
        escrever(scr, py, bx + 46, f"{int(p * 100):3d}%", cor("sinal") | B)
        for k, (rot, val, c) in enumerate(log):
            if q < 30 + k * 6:
                break
            yy = py + 2 + k
            escrever(scr, yy, bx, f"› {rot} ".ljust(24, "."), cor("apagado"))
            if val is None:
                for n_, (g, cs) in enumerate((("@", "dado"), ("!", "aviso"), ("#", "tag"), (":", "dado"))):
                    escrever(scr, yy, bx + 25 + n_ * 2, g, cor(cs) | B)
            else:
                escrever(scr, yy, bx + 25, val, cor(c))
        if q >= 66:
            escrever(scr, py + 8, bx, f"T+ {carimbo()}", cor("apagado"))
            if (q // 3) % 2 == 0:
                escrever(scr, py + 8, bx + 42, "READY ▶", cor("dado") | B)
        scr.refresh()
        espera = t0 + (q + 1) * 0.04 - time.monotonic()
        if espera > 0:
            time.sleep(espera)
        if tecla():
            break


def tela_senha(scr, estado):
    """Tela de desbloqueio, no estilo da abertura. Tentativas sem limite: errar só custa ~1 s no servidor,
    nada é apagado. Devolve None se desbloqueou, ou o motivo de sair."""
    B = curses.A_BOLD
    nome = letreiro("COGITO")
    ln = len(nome[0])
    tr, ce = marca([1, 1, 1], True)
    texto, erro, erradas, ocupado = [], None, 0, False
    host = URL.split("//")[-1]
    scr.timeout(-1)

    def desenhar():
        h, w = scr.getmaxyx()
        scr.erase()
        com_logo = h >= 24 and w >= LOGO_L + 4 + ln + 2
        lb = LOGO_L + 4 if com_logo else 0
        bx = max(0, (w - max(lb + max(31, ln), 52)) // 2)
        y = max(0, h // 2 - (11 if com_logo else 9))
        tx, ty = bx + lb, y + (1 if com_logo else 0)
        if com_logo:
            for i, l in enumerate(tr):
                for j, ch in enumerate(l):
                    if ch != " ":
                        escrever(scr, y + i, bx + j, ch, cor("sinal") | B)
            for i, l in enumerate(ce):
                for j, ch in enumerate(l):
                    if ch != " ":
                        escrever(scr, y + i, bx + j, ch, cor("erro" if erro else "sinal") | B)
        escrever(scr, ty, tx, "A   U   T   O", cor("texto"))
        for i, linha in enumerate(nome):
            escrever(scr, ty + 2 + i, tx, linha, cor("sinal") | B)
        escrever(scr, ty + 8, tx, "施錠中", cor("apagado"))
        escrever(scr, ty + 8, tx + 7, "/ ARCHIVE LOCKED", cor("apagado"))
        escrever(scr, ty + 9, tx, "━" * ln, cor("sinal"))

        py = y + (LOGO_A + 3 if com_logo else 12)
        escrever(scr, py, bx, "› server ".ljust(24, "."), cor("apagado"))
        escrever(scr, py, bx + 25, f"{host} · {'LOCKED' if estado else 'OFFLINE'}", cor("aviso" if estado else "erro"))
        escrever(scr, py + 1, bx, "› cipher ".ljust(24, "."), cor("apagado"))
        escrever(scr, py + 1, bx + 25, "SQLCipher 4 · AES-256" if estado else "checked against your last unlock", cor("dado"))

        larg = 44
        escrever(scr, py + 3, bx, "▶ PASSWORD", cor("sinal") | B)
        escrever(scr, py + 4, bx, "┌" + "─" * larg + "┐", cor("sinal"))
        escrever(scr, py + 5, bx, "│" + " " * larg + "│", cor("sinal"))
        escrever(scr, py + 6, bx, "└" + "─" * larg + "┘", cor("sinal"))
        pontos_ = ("●" * len(texto))[-(larg - 2):]
        escrever(scr, py + 5, bx + 2, pontos_, cor("texto") | B)
        if ocupado:
            escrever(scr, py + 8, bx, "◌ CHECKING…", cor("aviso") | B)
        elif erro:
            escrever(scr, py + 8, bx, f"✕ {erro}", cor("erro") | B)
        teclas(scr, py + 10, bx, [("enter", "unlock"), ("^U", "clear"), ("esc", "quit")])
        if ocupado:
            curses.curs_set(0)
        else:
            curses.curs_set(1)
            scr.move(min(h - 1, py + 5), min(w - 1, bx + 2 + len(pontos_)))
        scr.refresh()

    while True:
        desenhar()
        try:
            k = scr.get_wch()
        except curses.error:
            continue
        if k in ("\x1b", "\x11", "\x03"):
            return "cancelled"
        if k in ("\n", "\r", curses.KEY_ENTER):
            if not texto:
                continue
            ocupado = True
            desenhar()
            r = tentar_senha(estado, "".join(texto))
            ocupado = False
            texto.clear()
            if r == "ok":
                curses.curs_set(0)
                return None
            if r != "errada":
                return r
            erradas += 1
            erro = "WRONG PASSWORD" + (f" · {erradas} tries" if erradas > 1 else "")
        elif k in ("\x7f", "\b", curses.KEY_BACKSPACE):
            if texto:
                texto.pop()
        elif k == "\x15":
            texto.clear()
        elif isinstance(k, str) and k.isprintable():
            texto.append(k)


# ── arquivo: entradas e dias ─────────────────────────────────────────────────
MESES_LONGOS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
                "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"]


class Arquivo:
    """Duas abas: DIAS (calendário corrido, dias vazios inclusos) e ENTRADAS (todas, com busca). ←/→ alternam."""
    LOTE = 100

    def __init__(self, scr, modo="dias"):
        self.scr, self.modo = scr, modo
        self.q = ""
        self.itens, self.total, self.erro = [], 0, None
        self.dias = None  # data → [entradas], carregado na aba DIAS
        self.met, self.chave, self.escala = {}, None, (0, 1)  # métricas por dia e a métrica da coluna
        self.rascunhos = []
        self.sel = 0
        self.carregar()

    def carregar(self, mais=False):
        self.rascunhos = listar_rascunhos()
        try:
            if self.modo == "dias":
                r = api("GET", "/api/entries?limit=100000")
                self.dias = {}
                for e in r["entries"]:
                    self.dias.setdefault(e["date"], []).append(e)
                self.chave = metrica_principal()
                self.met = {dia: metricas_do_dia(es) for dia, es in self.dias.items()}
                vals = [m[self.chave] for m in self.met.values() if self.chave in m]
                self.escala = escala(self.chave, vals) if self.chave else (0, 1)
                self.total = r["total"]
            else:
                params = {"limit": self.LOTE, "offset": len(self.itens) if mais else 0}
                if self.q:
                    params["q"] = self.q
                r = api("GET", "/api/entries?" + urllib.parse.urlencode(params))
                self.itens = (self.itens if mais else []) + r["entries"]
                self.total = r["total"]
            self.erro = None
        except ErroAPI as e:
            self.erro = str(e)
            if self.modo == "entradas" and not mais:
                self.itens, self.total = [], 0

    def trocar(self, modo):
        self.modo, self.sel = modo, 0
        self.carregar()

    # linhas
    def linhas(self):
        if self.modo == "entradas":
            return [("nova", None)] + [("rascunho", d) for d in self.rascunhos] + [("entrada", e) for e in self.itens]
        if self.dias is None:
            return []
        hoje = date.today()
        rasc = {d.data for d in self.rascunhos}
        datas = [date.fromisoformat(x) for x in [*self.dias, *rasc]]
        d, ini = max([hoje, *datas]), min([hoje - timedelta(days=30), *datas])
        linhas, mes = [], None
        while d >= ini:
            if mes is None or (d.year, d.month) != (mes[0], mes[1]):
                mes = [d.year, d.month, 0, 0, []]  # ano, mês, dias escritos, dias listados, valores da métrica
                linhas.append(("mes", mes))
            iso = d.isoformat()
            es = self.dias.get(iso, [])
            mes[2] += bool(es)
            mes[3] += 1
            v = self.met.get(iso, {}).get(self.chave) if self.chave else None
            if v is not None:
                mes[4].append(v)
            linhas.append(("dia", (iso, es, iso in rasc)))
            d -= timedelta(days=1)
        return linhas

    def sequencia(self):
        """Dias seguidos com entrada, contando de hoje (ou de ontem, se hoje ainda está vazio)."""
        d, n = date.today(), 0
        if self.dias is None:
            return 0
        if d.isoformat() not in self.dias:
            d -= timedelta(days=1)
        while d.isoformat() in self.dias:
            n, d = n + 1, d - timedelta(days=1)
        return n

    def mover(self, delta, linhas):
        """Anda delta linhas, pulando os cabeçalhos de mês."""
        n = len(linhas)
        if not n:
            self.sel = 0
            return
        s = max(0, min(n - 1, self.sel + delta))
        passo = 1 if delta >= 0 else -1
        for _ in range(n):
            if linhas[s][0] != "mes":
                break
            if not 0 <= s + passo < n:
                passo = -passo
            s += passo
        self.sel = s

    def abrir(self, tipo, x):
        if tipo == "dia":
            return doc_do_dia(x[0])
        if tipo == "rascunho":
            return x, "pending draft: ^S sends it, ^Z does not undo what was already in it"
        r = rascunho_de(id=x["id"])
        if r:
            return r, "this entry had a pending draft: opened instead of it"
        try:
            return Doc.de_entrada(api("GET", f"/api/entries/{x['id']}")), ""
        except ErroAPI as e:
            self.erro = str(e)
            return None

    # desenho
    def desenhar(self, linhas):
        scr = self.scr
        h, w = scr.getmaxyx()
        larg = max(40, min(LARGURA + 18, w - 6))
        x0 = (w - larg) // 2
        tl = larg - 44
        scr.erase()
        curses.curs_set(0)
        dias = self.modo == "dias"
        if dias and self.dias is not None:
            barra_topo(scr, x0, larg, f"{len(self.dias):03d} DAYS WRITTEN")
        else:
            barra_topo(scr, x0, larg, f"{self.total:03d} ENTRIES")
        # abas
        x = x0
        for m, rot in (("dias", "DAYS"), ("entradas", "ENTRIES")):
            ativo = m == self.modo
            escrever(scr, 2, x, "▌" if ativo else " ", cor("sinal"))
            escrever(scr, 2, x + 2, rot, cor("texto") | curses.A_BOLD if ativo else cor("linha") | curses.A_BOLD)
            x += len(rot) + 4
        if dias:
            seq = self.sequencia()
            escrever(scr, 2, x + 1, "● written  ◌ draft  · empty", cor("apagado"))
            if seq:
                s = f"STREAK {seq} DAY{'S' if seq != 1 else ''}"
                escrever(scr, 2, x0 + larg - len(s), s, cor("dado") | curses.A_BOLD)
        else:
            sub = f"// search: {self.q}" if self.q else f"// {URL.split('//')[-1]}"
            escrever(scr, 2, x + 1, sub, cor("aviso") if self.q else cor("apagado"))
        regua(scr, 3, x0, larg)
        if dias:
            met = (DEFS.get(self.chave, {}).get("label") or self.chave or "").upper()[:9]
            cab = f"     {'DATE':<12}{'DAY':<5}{'TITLE':<{larg - 50}}{met:<10}{'WORDS':>9}{'PEOPLE':>9}"
        else:
            cab = f"  {'ID':<6}{'DATE':<12}{'DAY':<5}{'TITLE':<{tl}}{'WORDS':>9}{'PEOPLE':>9}"
        escrever(scr, 4, x0, cab, cor("apagado"))

        vis_h = max(1, h - 9)
        ini = max(0, self.sel - vis_h + 1)
        if dias and self.sel <= vis_h - 1:
            ini = 0  # mantém o cabeçalho do mês de cima à vista
        for i, (tipo, x) in enumerate(linhas[ini: ini + vis_h]):
            j, y = ini + i, 5 + i
            foco = j == self.sel
            if tipo == "mes":
                ano, m, esc, tot, vals = x
                rot = f"━━ {MESES_LONGOS[m - 1]} {ano} "
                fim = f" {esc:02d}/{tot:02d} DAYS"
                if vals:
                    media = sum(vals) / len(vals)
                    txt = f" {self.chave} ø{media:.1f} "
                    c = qualidade(self.chave, media, *self.escala)
                escrever(scr, y, x0 + 2, rot + "━" * max(0, larg - 2 - len(rot) - len(fim)), cor("linha") | curses.A_BOLD)
                escrever(scr, y, x0 + 2, rot.rstrip(), cor("sinal") | curses.A_BOLD)
                if vals:
                    escrever(scr, y, x0 + larg - len(fim) - len(txt) - 1, txt, cor(c) | curses.A_BOLD)
                escrever(scr, y, x0 + larg - len(fim), fim, cor("dado") if esc else cor("apagado"))
                continue
            escrever(scr, y, x0, "▶ " if foco else "  ", cor("sinal") | curses.A_BOLD)
            if tipo == "nova":
                escrever(scr, y, x0 + 2, f"+ NEW ENTRY · {data_longa(date.today().isoformat())}", cor("sinal") | curses.A_BOLD)
            elif tipo == "dia":
                self.linha_dia(y, x0, larg, tl, x, foco)
            else:
                self.linha_entrada(y, x0, larg, tl, tipo, x, foco)

        if not linhas[1:] and not self.erro:
            escrever(scr, 7, x0 + 2, "nothing found" if self.q else "no entries yet", cor("apagado"))
        regua(scr, h - 3, x0, larg)
        if self.erro:
            escrever(scr, h - 2, x0, f"✕ {self.erro}  ·  R retries", cor("erro") | curses.A_BOLD)
        else:
            pares = [("↑↓", "move"), ("⏎", "open"), ("←→", "days/entries"),
                     ("N", "new"), ("D", "other date"), ("/", "search")]
            if self.q and not dias:
                pares.append(("ESC", "clear search"))
            if any(t == "rascunho" for t, _ in linhas):
                pares.append(("X", "discard"))
            pares += [("R", "reload"), ("Q", "quit")]
            teclas(scr, h - 2, x0, pares)
        scr.refresh()

    def linha_dia(self, y, x0, larg, tl, dia, foco):
        iso, es, rasc = dia
        d = date.fromisoformat(iso)
        hoje = iso == date.today().isoformat()
        if es:
            marca, c = (f"●{len(es)}" if len(es) > 1 else "●"), cor("dado") | curses.A_BOLD
        elif rasc:
            marca, c = "◌", cor("aviso") | curses.A_BOLD
        else:
            marca, c = "·", cor("linha") | curses.A_BOLD
        escrever(scr := self.scr, y, x0 + 2, marca, c)
        escrever(scr, y, x0 + 5, f"{d:%Y.%m.%d}",
                 cor("sinal") | curses.A_BOLD if hoje else cor("texto") if es or foco else cor("apagado"))
        escrever(scr, y, x0 + 17, DIAS[d.weekday()], cor("sinal") if d.weekday() >= 5 else cor("apagado"))
        if es:
            e = max(es, key=lambda e: e["id"])
            t, cabec = titulo_de(e["body"])
            escrever(scr, y, x0 + 22, (t or "(empty)")[: larg - 51], cor("texto") | (curses.A_BOLD if cabec or foco else 0))
            v = self.met.get(iso, {}).get(self.chave) if self.chave else None
            if v is not None:
                c = desenhar_barra(scr, y, x0 + larg - 28, self.chave, v, *self.escala, 5) if not contagem(self.chave) else None
                if c is None:  # nota: 5 células proporcionais, a contagem completa fica no editor
                    cel = barra(v, *self.escala, 5)
                    c = qualidade(self.chave, v, *self.escala)
                    for i, (ch, tipo) in enumerate(cel):
                        escrever(scr, y, x0 + larg - 28 + i, ch, cor(c) | curses.A_BOLD if tipo == "cheio" else cor("linha") | curses.A_BOLD)
                escrever(scr, y, x0 + larg - 22, fmt_valor(self.chave, v)[:4], cor(c) | curses.A_BOLD)
            pessoas = len({p["key"] for e_ in es for p in e_.get("people", [])})
            fim = f"{sum(len(e_['body'].split()) for e_ in es):>9}{('@' + str(pessoas)) if pessoas else '·':>9}"
            escrever(scr, y, x0 + larg - len(fim), fim, cor("sinal") if foco else cor("apagado"))
        else:
            vazio = "pending draft" if rasc else ("today · still blank" if hoje else "—")
            escrever(scr, y, x0 + 22, vazio, cor("aviso") if rasc else cor("apagado") if foco or hoje else cor("linha"))

    def linha_entrada(self, y, x0, larg, tl, tipo, x, foco):
        scr = self.scr
        if tipo == "rascunho":
            data, corpo, c = x.data, x.corpo, cor("aviso")
            escrever(scr, y, x0 + 2, "◌ DRFT", c | curses.A_BOLD)
            pessoas = len(entidades(x.linhas)["pessoa"])
        else:
            data, corpo, c = x["date"], x["body"], cor("apagado")
            escrever(scr, y, x0 + 2, f"{x['id']:04d}", cor("linha") | curses.A_BOLD)
            pessoas = len(x.get("people", []))
        d = date.fromisoformat(data)
        escrever(scr, y, x0 + 8, f"{d:%Y.%m.%d}", cor("texto") if foco else c)
        escrever(scr, y, x0 + 20, DIAS[d.weekday()], cor("sinal") if d.weekday() >= 5 else cor("apagado"))
        t, cabec = titulo_de(corpo)
        t = (t or "(empty)")[: tl - 2]
        escrever(scr, y, x0 + 25, t, cor("texto") | curses.A_BOLD if cabec or foco else cor("apagado"))
        fim = f"{len(corpo.split()):>9}{('@' + str(pessoas)) if pessoas else '·':>9}"
        escrever(scr, y, x0 + larg - len(fim), fim, cor("sinal") if foco else cor("apagado"))

    def rodar(self):
        """Devolve (Doc, aviso) para abrir, ou None para sair."""
        scr = self.scr
        while True:
            linhas = self.linhas()
            self.mover(0, linhas)
            if (self.modo == "entradas" and self.sel >= len(linhas) - 10
                    and len(self.itens) < self.total and not self.erro):
                self.carregar(mais=True)
                linhas = self.linhas()
            self.desenhar(linhas)
            scr.timeout(1000)
            try:
                k = scr.get_wch()
            except curses.error:
                continue
            tipo, x = linhas[self.sel] if linhas else (None, None)
            pag = max(1, scr.getmaxyx()[0] - 10)
            if k in ("q", "Q", "\x11", "\x03"):
                return None
            elif k == "\x1b":
                if not self.q or self.modo == "dias":
                    return None
                self.q, self.sel = "", 0
                self.carregar()
            elif k in (curses.KEY_LEFT, curses.KEY_RIGHT, "h", "l", "1", "2", "\t", curses.KEY_BTAB):
                alvo = {curses.KEY_LEFT: "dias", "h": "dias", "1": "dias",
                        curses.KEY_RIGHT: "entradas", "l": "entradas", "2": "entradas"}.get(
                    k, "entradas" if self.modo == "dias" else "dias")
                if alvo != self.modo:
                    self.trocar(alvo)
            elif k in (curses.KEY_UP, "k"):
                self.mover(-1, linhas)
            elif k in (curses.KEY_DOWN, "j"):
                self.mover(1, linhas)
            elif k == curses.KEY_PPAGE:
                self.mover(-pag, linhas)
            elif k == curses.KEY_NPAGE:
                self.mover(pag, linhas)
            elif k == curses.KEY_HOME:
                self.sel = 0
            elif k == curses.KEY_END:
                self.sel = len(linhas) - 1
            elif k in ("r", "R"):
                self.carregar()
            elif k == "/":
                q = perguntar(scr, "search", self.q)
                if q is not None:
                    self.q = q
                    self.trocar("entradas")
            elif k in ("n", "N") or (k in ("\n", "\r", curses.KEY_ENTER) and tipo == "nova"):
                hoje = date.today().isoformat()
                return rascunho_de(data=hoje) or Doc(hoje), ""
            elif k in ("d", "D"):
                s = perguntar(scr, "date", "yesterday")
                iso = ler_data(s) if s else None
                if iso:
                    return Doc(iso), ""
                if s:
                    self.erro = f"date not understood: {s}"
            elif k in ("x", "X") and tipo == "rascunho":
                if (perguntar(scr, "discard this draft? y/n") or "").lower().startswith("y"):
                    x.descartar_rascunho()
                    self.carregar()
            elif k in ("\n", "\r", curses.KEY_ENTER) and tipo in ("dia", "rascunho", "entrada"):
                r = self.abrir(tipo, x)
                if r:
                    return r


def principal(scr, alvo, modo, rapido, estado):
    curses.raw()  # ^S ^Q ^Z ^O chegam ao editor
    scr.keypad(True)
    iniciar_cores()
    erro = tela_senha(scr, estado)
    if erro:
        return erro
    carregar_defs()
    if not rapido:
        abertura(scr)
    arq = None
    acao = modo or Editor(scr, *doc_do_dia(alvo)).rodar()
    while acao in ("dias", "entradas"):
        if arq is None:
            arq = Arquivo(scr, acao)
        elif arq.modo != acao:
            arq.trocar(acao)
        else:
            arq.carregar()
        r = arq.rodar()
        if r is None:
            break
        acao = Editor(scr, *r).rodar()


if __name__ == "__main__":
    args = sys.argv[1:]
    if any(a in ("-h", "--help") for a in args):
        print(__doc__)
        sys.exit()
    rapido = bool(os.environ.get("AUTOCOGITO_QUICK") or os.environ.get("AUTOCOGITO_RAPIDO"))
    for f in ("-q", "--quick", "--rapido"):
        while f in args:
            args.remove(f)
            rapido = True
    alvo, modo = None, None
    if args and args[0] in ("-a", "--archive", "archive", "-e", "entries", "--arquivo", "arquivo", "entradas"):
        modo = "entradas"
    elif args and args[0] in ("-d", "--days", "days", "--dias", "dias"):
        modo = "dias"
    else:
        alvo = ler_data(" ".join(args)) if args else date.today().isoformat()
        if not alvo:
            sys.exit(f"cogito: date not understood: {' '.join(args)}  (YYYY-MM-DD, DD/MM, yesterday, -3)")
    estado, erro = estado_cofre()
    if erro:
        sys.exit(f"cogito: {erro}")
    try:
        erro = curses.wrapper(principal, alvo, modo, rapido, estado)
    except KeyboardInterrupt:
        pass
    finally:
        trancar()
    if erro:
        sys.exit(f"cogito: {erro}")
    if n := rascunhos_ilegiveis():
        print(f"cogito: {n} draft{'s' if n != 1 else ''} encrypted with an earlier password left aside in {curto(RASCUNHOS)}",
              file=sys.stderr)
    for d in listar_rascunhos():
        print(f"cogito: {data_longa(d.data).lower()} has not reached the site yet · draft in {curto(d.rascunho)}",
              file=sys.stderr)
