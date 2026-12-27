#!/usr/bin/env python3
"""AUTOCOGITO // terminal do diário.

Cliente de terminal do diário. Fala com o servidor em http://127.0.0.1:2077
(ou $AUTOCOGITO_URL) pela mesma API que o site usa.

Uso:
  cogito               abre a entrada de hoje (ou começa uma nova)
  cogito ontem         abre outro dia: AAAA-MM-DD, DD/MM, hoje, ontem, anteontem, -3, +1
  cogito -a            abre o arquivo de entradas

No editor: ^S grava · ^D muda a data · ^O arquivo · ^Z/^Y desfaz/refaz · ^Q sai.
Grava sozinho a cada pausa. Se o servidor não responder, o texto fica num
rascunho em ~/.local/share/autocogito/rascunhos e é reenviado quando você
abrir a entrada de novo.

Sem dependências: só Python 3 e curses.
"""
import curses
import json
import locale
import os
import re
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
RASCUNHOS = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share").expanduser() / "autocogito" / "rascunhos"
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
DIAS = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"]
MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"]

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
    """Entende AAAA-MM-DD, DD/MM[/AAAA], hoje, ontem, anteontem, amanhã, -N e +N (relativo a base)."""
    s = s.strip().lower()
    hoje = date.today()
    b = date.fromisoformat(base) if base else hoje
    nomes = {"hoje": 0, "ontem": -1, "anteontem": -2, "amanhã": 1, "amanha": 1}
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


def api(metodo, caminho, dados=None, timeout=5):
    corpo = json.dumps(dados).encode() if dados is not None else None
    req = urllib.request.Request(URL + caminho, data=corpo, method=metodo,
                                 headers={"Content-Type": "application/json", "Accept": "application/json"})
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
        raise ErroAPI(f"sem conexão com {URL}") from None


def entradas_do_dia(iso):
    return api("GET", "/api/entries?" + urllib.parse.urlencode({"from": iso, "to": iso, "limit": 50}))["entries"]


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
        tmp.write_text(json.dumps(j, ensure_ascii=False, indent=1), encoding="utf-8")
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
            return r, "rascunho pendente aberto"
        return Doc(iso, incerto=True), "servidor fora do ar: o texto fica em rascunho até ele voltar"
    # rascunho pendente primeiro: de uma entrada do dia, ou começado offline neste dia
    for e in sorted(doc, key=lambda e: -e["id"]):
        r = rascunho_de(id=e["id"])
        if r:
            return r, "rascunho pendente aberto"
    r = rascunho_de(data=iso)
    if r:
        return r, "rascunho pendente aberto"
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
    escrever(scr, 1, x0 + 14, "// terminal do diário", cor("apagado"))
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
    "ok": (" ● GRAVADO ", "dado"),
    "sujo": (" ◌ SINCRONIZANDO ", "aviso"),
    "nova": (" ○ NOVA ENTRADA ", "apagado"),
    "vazio": (" ◌ VAZIO: NÃO ENVIADO ", "aviso"),
    "offline": (" ✕ OFFLINE · RASCUNHO ", "erro"),
    "conflito": (" ! CONFLITO ", "erro"),
    "apagada": (" ! APAGADA NO SITE ", "erro"),
    "ja-existe": (" ! JÁ HÁ ENTRADA NO DIA ", "erro"),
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
            self.avisar(f"{e} · rascunho em {curto(d.rascunho)}", "erro")
            return
        self.estado = r
        if r == "ok":
            self.sujo = False
            if manual:
                self.avisar(f"GRAVADO → entrada #{d.id:04d}")
        elif r == "vazio":
            self.t_edit = float("inf")
            self.avisar("texto vazio não vai pro site: a versão anterior continua lá", "aviso")
        else:
            d.guardar_rascunho()
            self.avisar({
                "conflito": "a entrada mudou no site desde que você abriu. ^S de novo sobrescreve",
                "apagada": "a entrada foi apagada no site. ^S de novo grava como entrada nova",
                "ja-existe": "este dia já tem entrada no site. ^S de novo cria outra (ou ^O e abra a de lá)",
            }[r] + f" · rascunho em {curto(d.rascunho)}", "erro")

    def mudar_data(self):
        s = perguntar(self.scr, "data", self.doc.data)
        if not s:
            return
        nova = ler_data(s, self.doc.data)
        if not nova:
            self.avisar(f"data não entendida: {s}  (AAAA-MM-DD, DD/MM, ontem, -1, +1)", "erro")
        elif nova != self.doc.data:
            self.doc.data = nova
            self.tocar(1.0)  # grava na próxima volta
            self.avisar(f"data → {data_longa(nova)}")

    # teclas: devolve None para continuar, ou "sair" / "arquivo"
    def tecla(self, k):
        L = self.L
        vis, ini = self.visuais()
        if isinstance(k, str):
            if k in ("\x11", "\x03"):          # ^Q ^C
                return "sair"
            if k == "\x0f":                    # ^O
                return "arquivo"
            if k == "\x13":                    # ^S
                self.salvar(manual=True)
                if self.estado is None and not self.sujo:
                    self.avisar("nada novo: já está gravado")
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

    def desenhar(self):
        scr = self.scr
        h, w = scr.getmaxyx()
        self.larg = max(20, min(LARGURA, w - 16))
        larg = self.larg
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
        num = f"/ ENTRADA #{d.id:04d}" if d.id is not None else "/ NOVA ENTRADA"
        escrever(scr, 2, hx + 3 + len(dl), num, cor("apagado"))
        hoje = date.today().isoformat()
        if d.data != hoje:
            marca = "◂ RETROATIVA" if d.data < hoje else "▸ FUTURA"
            escrever(scr, 2, hx + hl - len(marca), marca, cor("aviso") | curses.A_BOLD)
        # linha 3: o que o servidor vai extrair
        x, lim = hx + 2, hx + hl
        g = entidades(self.L)
        if not any(g.values()):
            escrever(scr, 3, x, "@pessoa  ~mencionada  !lugar  #tag  métrica:5  [x] hábito", cor("linha"))
        for tipo in ("pessoa", "lugar", "tag", "metrica"):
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

        # telemetria
        regua(scr, h - 3, hx, hl)
        n = palavras(self.L)
        chars = sum(len(l) for l in self.L)
        ppm, faisca = self.velocidade()
        rot, c = self.rotulo_estado()
        campos = [("PALAVRAS", f"{n:05d}"), ("CHARS", f"{chars:06d}"), ("VEL", f"{faisca} {ppm:03d}PPM")]
        x = hx
        for nome, val in campos:
            escrever(scr, h - 2, x, nome, cor("apagado"))
            escrever(scr, h - 2, x + len(nome) + 1, val, cor("sinal") | curses.A_BOLD)
            x += len(nome) + len(val) + 4
        escrever(scr, h - 3, hx + hl - len(rot) - 2, rot, cor(c) | curses.A_BOLD)

        if self.aviso and time.monotonic() - self.t_aviso < 5:
            escrever(scr, h - 1, hx, self.aviso, cor(self.c_aviso))
        else:
            teclas(scr, h - 1, hx, (("^S", "gravar"), ("^D", "data"), ("^O", "arquivo"),
                                    ("^Z", "desfazer"), ("^Y", "refazer"), ("^Q", "sair")))

        li, s, e = vis[r]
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
ASCII = ["AUTO", "    COGI", "        TO"]


def abertura(scr):
    """Abertura de ~2,5 s: decodifica a marca e mostra o estado do servidor. Qualquer tecla pula."""
    import random
    curses.curs_set(0)
    scr.timeout(0)
    ruido = "01░▒▓█/\\<>@!#~"
    try:
        n = api("GET", "/api/entries?limit=1", timeout=2)["total"]
        servidor, c_serv = f"{URL.split('//')[-1]} · {n} entradas", "dado"
    except ErroAPI:
        servidor, c_serv = f"{URL.split('//')[-1]} · OFFLINE", "erro"
    nr = len(listar_rascunhos())
    log = [
        ("carregando paleta", "#ff6a3d", "sinal"),
        ("servidor", servidor, c_serv),
        ("marcações", None, None),
        ("rascunhos", f"{nr} pendente{'s' if nr != 1 else ''}" if nr else "nenhum", "aviso" if nr else "apagado"),
        ("cogito ∴", "sum", "dado"),
    ]
    quadros = 60  # × 0,04 s
    t0 = time.monotonic()

    def tecla():
        try:
            return scr.get_wch() not in (None, curses.KEY_RESIZE)
        except curses.error:
            return False

    for q in range(quadros + 1):
        h, w = scr.getmaxyx()
        bx = max(0, w // 2 - 25)
        y = h // 2 - 6
        scr.erase()
        for i, l in enumerate(ASCII):
            for j, ch in enumerate(l):
                if ch == " ":
                    continue
                fixa = q >= 4 + (i * 3 + j) * 1.6
                c = ch if fixa else random.choice(ruido)
                escrever(scr, y + i, bx + j, c, cor("sinal") | (curses.A_BOLD if fixa else curses.A_DIM))
        p = max(0.0, min(1.0, (q - 12) / 36))
        cheio = int(p * 30)
        escrever(scr, y + 4, bx, "INICIALIZANDO", cor("apagado"))
        escrever(scr, y + 4, bx + 14, "▮" * cheio + "▯" * (30 - cheio), cor("sinal"))
        escrever(scr, y + 4, bx + 46, f"{int(p * 100):3d}%", cor("sinal") | curses.A_BOLD)
        for k, (rot, val, c) in enumerate(log):
            if q < 16 + k * 7:
                break
            yy = y + 6 + k
            escrever(scr, yy, bx, f"› {rot} ".ljust(24, "."), cor("apagado"))
            if val is None:
                for n_, (g, cs) in enumerate((("@", "dado"), ("!", "aviso"), ("#", "tag"), (":", "dado"))):
                    escrever(scr, yy, bx + 25 + n_ * 2, g, cor(cs) | curses.A_BOLD)
            else:
                escrever(scr, yy, bx + 25, val, cor(c))
        if q >= 50:
            escrever(scr, y + 12, bx, f"T+ {carimbo()}", cor("apagado"))
            if (q // 3) % 2 == 0:
                escrever(scr, y + 12, bx + 40, "PRONTO ▶", cor("dado") | curses.A_BOLD)
        scr.refresh()
        espera = t0 + (q + 1) * 0.04 - time.monotonic()
        if espera > 0:
            time.sleep(espera)
        if tecla():
            break


# ── arquivo de entradas ──────────────────────────────────────────────────────
class Arquivo:
    LOTE = 100

    def __init__(self, scr):
        self.scr = scr
        self.q = ""
        self.itens, self.total, self.erro = [], 0, None
        self.rascunhos = []
        self.sel = 0
        self.carregar()

    def carregar(self, mais=False):
        self.rascunhos = listar_rascunhos()
        params = {"limit": self.LOTE, "offset": len(self.itens) if mais else 0}
        if self.q:
            params["q"] = self.q
        try:
            r = api("GET", "/api/entries?" + urllib.parse.urlencode(params))
        except ErroAPI as e:
            self.erro = str(e)
            if not mais:
                self.itens, self.total = [], 0
            return
        self.erro = None
        self.itens = (self.itens if mais else []) + r["entries"]
        self.total = r["total"]

    def linhas(self):
        return [("nova", None)] + [("rascunho", d) for d in self.rascunhos] + [("entrada", e) for e in self.itens]

    def abrir(self, tipo, x):
        if tipo == "rascunho":
            return x, "rascunho pendente: ^S envia, ^Z não desfaz o que já estava nele"
        r = rascunho_de(id=x["id"])
        if r:
            return r, "esta entrada tinha um rascunho pendente: aberto no lugar dela"
        try:
            return Doc.de_entrada(api("GET", f"/api/entries/{x['id']}")), ""
        except ErroAPI as e:
            self.erro = str(e)
            return None

    def desenhar(self, linhas):
        scr = self.scr
        h, w = scr.getmaxyx()
        larg = max(40, min(LARGURA + 18, w - 6))
        x0 = (w - larg) // 2
        scr.erase()
        curses.curs_set(0)
        barra_topo(scr, x0, larg, f"{self.total:03d} ENTRADAS")
        escrever(scr, 2, x0, "▌", cor("sinal"))
        escrever(scr, 2, x0 + 2, "ARQUIVO", cor("texto") | curses.A_BOLD)
        sub = f"// busca: {self.q}" if self.q else f"// {URL.split('//')[-1]}"
        escrever(scr, 2, x0 + 10, sub, cor("aviso") if self.q else cor("apagado"))
        regua(scr, 3, x0, larg)
        tl = larg - 44
        cab = f"  {'ID':<6}{'DATA':<12}{'DIA':<5}{'TÍTULO':<{tl}}{'PALAVRAS':>9}{'PESSOAS':>9}"
        escrever(scr, 4, x0, cab, cor("apagado"))

        vis_h = max(1, h - 9)
        ini = max(0, self.sel - vis_h + 1)
        for i, (tipo, x) in enumerate(linhas[ini: ini + vis_h]):
            j, y = ini + i, 5 + i
            foco = j == self.sel
            escrever(scr, y, x0, "▶ " if foco else "  ", cor("sinal") | curses.A_BOLD)
            if tipo == "nova":
                escrever(scr, y, x0 + 2, f"+ NOVA ENTRADA · {data_longa(date.today().isoformat())}", cor("sinal") | curses.A_BOLD)
                continue
            if tipo == "rascunho":
                id_, data, corpo, c = x.id, x.data, x.corpo, cor("aviso")
                escrever(scr, y, x0 + 2, "◌ RASC", c | curses.A_BOLD)
                pessoas = len(entidades(x.linhas)["pessoa"])
            else:
                id_, data, corpo, c = x["id"], x["date"], x["body"], cor("apagado")
                escrever(scr, y, x0 + 2, f"{id_:04d}", cor("linha") | curses.A_BOLD)
                pessoas = len(x.get("people", []))
            d = date.fromisoformat(data)
            escrever(scr, y, x0 + 8, f"{d:%Y.%m.%d}", cor("texto") if foco else c)
            escrever(scr, y, x0 + 20, DIAS[d.weekday()], cor("sinal") if d.weekday() >= 5 else cor("apagado"))
            t, cabec = titulo_de(corpo)
            t = (t or "(vazia)")[: tl - 2]
            attr = cor("texto") | (curses.A_BOLD if cabec or foco else 0)
            escrever(scr, y, x0 + 25, t, attr if cabec or foco else cor("apagado"))
            fim = f"{len(corpo.split()):>9}{('@' + str(pessoas)) if pessoas else '·':>9}"
            escrever(scr, y, x0 + larg - len(fim), fim, cor("sinal") if foco else cor("apagado"))

        if not self.itens and not self.erro:
            escrever(scr, 7 + len(self.rascunhos), x0 + 2, "nada encontrado" if self.q else "nenhuma entrada ainda", cor("apagado"))
        regua(scr, h - 3, x0, larg)
        if self.erro:
            escrever(scr, h - 2, x0, f"✕ {self.erro}  ·  R tenta de novo", cor("erro") | curses.A_BOLD)
        else:
            pares = [("↑↓", "navegar"), ("⏎", "abrir"), ("N", "nova"), ("D", "nova em outra data"), ("/", "buscar")]
            if self.q:
                pares.append(("ESC", "limpar busca"))
            if any(t == "rascunho" for t, _ in linhas):
                pares.append(("X", "descartar rascunho"))
            pares += [("R", "recarregar"), ("Q", "sair")]
            teclas(scr, h - 2, x0, pares)
        scr.refresh()

    def rodar(self):
        """Devolve (Doc, aviso) para abrir, ou None para sair."""
        scr = self.scr
        while True:
            linhas = self.linhas()
            self.sel = max(0, min(self.sel, len(linhas) - 1))
            if self.sel >= len(linhas) - 10 and len(self.itens) < self.total and not self.erro:
                self.carregar(mais=True)
                linhas = self.linhas()
            self.desenhar(linhas)
            scr.timeout(1000)
            try:
                k = scr.get_wch()
            except curses.error:
                continue
            tipo, x = linhas[self.sel]
            pag = max(1, scr.getmaxyx()[0] - 10)
            if k in ("q", "Q", "\x11", "\x03"):
                return None
            elif k == "\x1b":
                if not self.q:
                    return None
                self.q, self.sel = "", 0
                self.carregar()
            elif k in (curses.KEY_UP, "k"):
                self.sel -= 1
            elif k in (curses.KEY_DOWN, "j"):
                self.sel += 1
            elif k == curses.KEY_PPAGE:
                self.sel -= pag
            elif k == curses.KEY_NPAGE:
                self.sel += pag
            elif k == curses.KEY_HOME:
                self.sel = 0
            elif k in ("r", "R"):
                self.carregar()
            elif k == "/":
                q = perguntar(scr, "buscar", self.q)
                if q is not None:
                    self.q, self.sel = q, 0
                    self.carregar()
            elif k in ("n", "N") or (k in ("\n", "\r", curses.KEY_ENTER) and tipo == "nova"):
                hoje = date.today().isoformat()
                return rascunho_de(data=hoje) or Doc(hoje), ""
            elif k in ("d", "D"):
                s = perguntar(scr, "data", "ontem")
                iso = ler_data(s) if s else None
                if iso:
                    return Doc(iso), ""
                if s:
                    self.erro = f"data não entendida: {s}"
            elif k in ("x", "X") and tipo == "rascunho":
                if (perguntar(scr, "descartar este rascunho? s/n") or "").lower().startswith("s"):
                    x.descartar_rascunho()
                    self.carregar()
            elif k in ("\n", "\r", curses.KEY_ENTER):
                r = self.abrir(tipo, x)
                if r:
                    return r


def principal(scr, alvo):
    curses.raw()  # ^S ^Q ^Z ^O chegam ao editor
    scr.keypad(True)
    iniciar_cores()
    arq = None
    if alvo == "arquivo":
        abertura(scr)
        acao = "arquivo"
    else:
        acao = Editor(scr, *doc_do_dia(alvo)).rodar()
    while acao == "arquivo":
        if arq is None:
            arq = Arquivo(scr)
        else:
            arq.carregar()
        r = arq.rodar()
        if r is None:
            break
        acao = Editor(scr, *r).rodar()


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] in ("-h", "--help"):
        print(__doc__)
        sys.exit()
    if args and args[0] in ("-a", "--arquivo", "arquivo"):
        alvo = "arquivo"
    else:
        alvo = ler_data(" ".join(args)) if args else date.today().isoformat()
        if not alvo:
            sys.exit(f"cogito: data não entendida: {' '.join(args)}  (AAAA-MM-DD, DD/MM, ontem, -3)")
    try:
        curses.wrapper(principal, alvo)
    except KeyboardInterrupt:
        pass
    for d in listar_rascunhos():
        print(f"cogito: {data_longa(d.data).lower()} ainda não foi para o site · rascunho em {curto(d.rascunho)}",
              file=sys.stderr)
