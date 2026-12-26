"""Bindeglied zwischen homr und Tagwerk: Bild hinein, Notenzeilen und fertige Stimmen als JSON heraus.

Uses homr (https://github.com/liebharc/homr), licensed under AGPL-3.0. Diese Datei steht unter derselben Lizenz.
"""

import json
import re
import sys
import types
from collections import Counter
from fractions import Fraction

import cv2
import numpy as np
import zeichen

rechner = None  # JavaScript: lauf(name, eingaben), lesen(bild)
sag = None  # JavaScript: Fortschritt


# ---------- Ersatz für Pakete, die es im Browser nicht gibt oder nicht braucht ----------
class _Sitzung:
    """Rechnet ein kleines Modell in onnxruntime-web, mit derselben Schnittstelle wie onnxruntime"""

    def __init__(self, pfad, *_, **__):
        p = str(pfad)
        self.name = "zahlen" if "numbers" in p else "stuecke" if "pieces" in p else "relationen"

    def run(self, _, eingaben):
        return _lauf(self.name, eingaben)


def _lauf(name, eingaben):
    from pyodide.ffi import to_js

    e = [[k, list(v.shape), np.ascontiguousarray(v, dtype=np.float32).ravel()] for k, v in eingaben.items()]
    aus = rechner.lauf(name, to_js([[k, f, d] for k, f, d in e]))
    return [np.frombuffer(a.daten.to_bytes(), dtype=np.float32).reshape(a.form.to_py()) for a in aus]


for n in ("requests", "rapidocr", "rapidocr.utils", "rapidocr.utils.output", "pypdfium2"):
    m = types.ModuleType(n)
    m.RapidOCR = m.RapidOCROutput = m.PdfDocument = object
    sys.modules.setdefault(n, m)
try:
    import typing_extensions  # noqa: F401
except ImportError:
    import typing

    sys.modules["typing_extensions"] = typing
if "onnxruntime" not in sys.modules:
    try:
        import onnxruntime  # noqa: F401  (nur beim Testen außerhalb des Browsers)
    except ImportError:
        o = types.ModuleType("onnxruntime")
        o.InferenceSession = _Sitzung
        o.OrtValue = object
        o.get_available_providers = lambda: []
        sys.modules["onnxruntime"] = o

from homr import main as hm  # noqa: E402
from homr import number_recognition, simple_logging, staff_parsing, staff_parsing_tromr  # noqa: E402
from homr.music_xml import model as m  # noqa: E402
from homr.music_xml import tokens  # noqa: E402
from homr.music_xml.builder import PartBuilder  # noqa: E402
from homr.music_xml.passes import PASSES, shorten_measure_rests_in_pickup  # noqa: E402
from homr.segmentation import inference_segnet  # noqa: E402
from homr.staff_regions import StaffRegions  # noqa: E402
from homr.system_repair import repair_systems  # noqa: E402
from homr.transformer import vocabulary  # noqa: E402
from homr.transformer.configs import Config  # noqa: E402
from homr.transformer.staff2score import _transform  # noqa: E402
from homr.transformer.vocabulary import EncodedSymbol, Vocabulary, is_lower_position  # noqa: E402

for mod in list(sys.modules.values()):
    if getattr(mod, "__name__", "").startswith("homr") and hasattr(mod, "eprint"):
        mod.eprint = lambda *a, **k: None


class _Segnet:
    n = 0

    def run(self, stapel):
        aus = []
        for bild in stapel:
            aus.append(_lauf("segnet", {"input": bild[None]})[0][0])
            self.n += 1
            sag("bild", self.n)
        return np.stack(aus)


def _bild_teilen(bild, use_gpu_inference, batch_size, step_size, win_size):
    """Wie homr.segmentation.inference_segnet.inference, aber Stück für Stück. Das spart auf dem iPad rund 100 MB"""
    h, w = bild.shape[:2]
    summe, zahl = np.zeros((h, w), np.float32), np.zeros((h, w), np.uint8)
    for iy in range(0, max(h, win_size), step_size):
        y = min(iy, h - win_size)
        for ix in range(0, max(w, win_size), step_size):
            x = min(ix, w - win_size)
            y0, x0, y1, x1 = max(y, 0), max(x, 0), min(y + win_size, h), min(x + win_size, w)
            stueck = np.full((win_size, win_size), 255, np.float32)
            stueck[: y1 - y0, : x1 - x0] = bild[y0:y1, x0:x1]
            if stueck.min() > stueck.max() - 45:  # leeres Papier
                zahl[y0:y1, x0:x1] += 1
                continue
            k = inference_segnet._segnet_inference.run(np.broadcast_to(stueck, (1, 3, win_size, win_size)))[0].argmax(0)
            summe[y0:y1, x0:x1] += k[: y1 - y0, : x1 - x0]
            zahl[y0:y1, x0:x1] += 1
    art = (summe / np.maximum(zahl, 1)).astype(np.uint8)
    return tuple((art == i).astype(np.uint8) for i in (4, 5, 1, 2, 3))


class _Leser:
    """Eine entzerrte Notenzeile → Zeichen. Die Schleife läuft in JavaScript, das spart Kopien"""

    def __init__(self):
        v = Vocabulary()
        self.v = [{i: t for t, i in d.items()} for d in (v.rhythm, v.pitch, v.lift, v.articulation, v.slur, v.position)]

    def predict(self, bild):
        c = Config()
        r = rechner.zeile(np.ascontiguousarray(_transform(image=bild), dtype=np.float32).ravel(), c.max_seq_len, c.eos_token)
        t = np.frombuffer(r.zeichen.to_bytes(), dtype=np.int32).reshape(-1, 6)
        o = np.frombuffer(r.orte.to_bytes(), dtype=np.float32).reshape(-1, 2)
        return [EncodedSymbol(*(self.v[k][int(z[k])] for k in range(6)), coordinates=o[i]) for i, z in enumerate(t)]


def _zu_viele_triolen(chords):
    """homr löscht Triolen in kurzen Takten. Hier nur, wenn der Takt dadurch genau aufgeht"""
    takte = vocabulary._group_into_measures(chords)
    normal = vocabulary._get_typical_duration_of_measures(takte)
    aus = []
    for t in takte:
        if vocabulary._get_duration_of_measure(t) < normal:
            ohne = vocabulary._remove_tuplets(t)
            t = ohne if vocabulary._get_duration_of_measure(ohne) == normal else t
        aus.append(t)
    return vocabulary._flatten_measures(aus)


vocabulary._fix_over_eager_tuplets = _zu_viele_triolen


def _zeiten(gruppen, streng):
    """Einsatzzeiten eines Takts wie in homr.music_xml.tokens._set_start_times. Nicht streng: Eine Stimme darf einsetzen,
    obwohl laut Zeichen noch ein Ton derselben Stimme klingt. Der Leser verwechselt bei Klavier oft erste und zweite Stimme"""
    zeit, klingt, belegt, aus = Fraction(0), [], {}, []
    for g in gruppen:
        t = g.timed() if g.is_notes() else []
        if streng:
            zeit = max(zeit, max((belegt.get(s.position, Fraction(0)) for s in t), default=Fraction(0)))
        klingt = [e for e in klingt if e > zeit]
        aus.append(zeit)
        if not t:
            continue
        for s in sorted(t, key=tokens.length, reverse=True):
            belegt[s.position] = zeit + tokens.length(s)
        klingt.extend(zeit + tokens.length(s) for s in t)
        zeit = min(klingt)
        klingt = [e for e in klingt if e > zeit]
    ende = max((a + tokens.length(s) for a, g in zip(aus, gruppen, strict=True) if g.is_notes() for s in g.timed()), default=Fraction(0))
    return aus, ende


def _loesen(gruppen, soll):
    """Geht der Takt der Reihe nach nicht auf, hat eine Stimme meist eine Lücke ohne gedruckte Pause. Hier gilt: Jede Stimme spielt
    ihre Töne nacheinander, die Reihenfolge im Bild bleibt, und alles passt in den Takt. Was dann noch offen ist, sagt die Lage im Bild"""
    G = [(i, g.timed()) for i, g in enumerate(gruppen) if g.is_notes() and g.timed()]
    if not G or soll <= 0:
        return None
    eps, n = Fraction(1, 64), len(G)
    lang = [{s.position: max(tokens.length(q) for q in t if q.position == s.position) for s in t} for _, t in G]
    frueh, ende = [Fraction(0)] * n, {}
    for k in range(n):
        frueh[k] = max([frueh[k - 1] + eps if k else Fraction(0), *(ende.get(v, Fraction(0)) for v in lang[k])])
        for v, d in lang[k].items():
            ende[v] = frueh[k] + d
    spaet, dann = [soll] * n, {}
    for k in range(n - 1, -1, -1):
        spaet[k] = min([spaet[k + 1] - eps if k + 1 < n else soll, *(dann.get(v, soll) - d for v, d in lang[k].items())])
        for v in lang[k]:
            dann[v] = spaet[k]
    if any(a > b for a, b in zip(frueh, spaet, strict=True)):
        return None
    X = []
    for _, t in G:
        x = [s.image_coordinates[0] for s in t if s.image_coordinates]
        X.append(float(np.median(x)) if x else None)
    zeit, ende = [None] * n, {}
    for k in range(n):
        lo = max([zeit[k - 1] + eps if k else Fraction(0), *(ende.get(v, Fraction(0)) for v in lang[k])])
        hi = spaet[k]
        if lo >= hi or k == 0:
            zeit[k] = lo
        else:
            r = next((j for j in range(k + 1, n) if frueh[j] == spaet[j] and X[j] is not None), None)
            links = next((j for j in range(k - 1, -1, -1) if X[j] is not None), None)
            wunsch = None
            if X[k] is not None and links is not None and r is not None and X[r] > X[links]:
                wunsch = zeit[links] + (frueh[r] - zeit[links]) * Fraction((X[k] - X[links]) / (X[r] - X[links])).limit_denominator(96)
            kand = {lo, hi}
            for teiler in (4, 8, 16, 12, 24):
                a = -(-lo * teiler // 1)
                while Fraction(a, teiler) <= hi:
                    kand.add(Fraction(a, teiler))
                    a += 1
            fein = lambda z: 0 if (z * 4).denominator == 1 else 1 if (z * 8).denominator == 1 else 2  # noqa: E731
            zeit[k] = min(kand, key=lambda z: (abs(z - wunsch) if wunsch is not None else Fraction(0)) * 16 + Fraction(fein(z), 3) + (hi - z if wunsch is None else 0))
        for v, d in lang[k].items():
            ende[v] = zeit[k] + d
    je = dict(zip([i for i, _ in G], zeit, strict=True))
    aus, z = [], Fraction(0)
    for i in range(len(gruppen)):
        z = je.get(i, z)
        aus.append(z)
    # Was keine Töne trägt (Schlüssel, Dynamik), gehört zum nächsten Einsatz
    for i in range(len(gruppen) - 1, -1, -1):
        if i not in je:
            aus[i] = next((je[j] for j in range(i + 1, len(gruppen)) if j in je), max(ende.values()))
    return aus, soll


def _einsaetze(gruppen):
    takte, takt = [], []
    for g in gruppen:
        takt.append(g)
        if g.is_barline():
            takte.append(takt)
            takt = []
    takte.append(takt)
    fest = [_zeiten([g for g in t if not g.is_barline()], True) for t in takte]
    haeufig = Counter(e for _, e in fest if e > 0).most_common(1)
    soll = haeufig[0][0] if haeufig else Fraction(1)
    for t, (zeiten, ende) in zip(takte, fest, strict=True):
        for g in t:
            m_ = re.match(r"timeSignature(\d+)/(\d+)$", g.rhythm)
            if m_:
                soll = Fraction(int(m_[1]), int(m_[2]))
        ohne = [g for g in t if not g.is_barline()]
        if ende != soll:
            lose = _zeiten(ohne, False)
            if lose[1] == soll:
                zeiten, ende = lose
            elif ende > soll:
                neu = _loesen(ohne, soll)
                if neu:
                    zeiten, ende = neu
        for g, a in zip(ohne, zeiten, strict=True):
            g.start = a
        for g in t[len(ohne) :]:
            g.start = ende


tokens._set_start_times = _einsaetze


def _aufbereiten(bild):
    """Vor dem Lesen: Papier gleichmäßig weiß, Tinte schwarz, Körnung glatt. Dünne Notenlinien müssen dabei stehen bleiben,
    deshalb wird nur gestreckt und nie hart in Schwarz und Weiß getrennt. Gemessen an künstlich verschlechterten Blättern"""
    g = cv2.cvtColor(bild, cv2.COLOR_BGR2GRAY)
    h, w = g.shape
    klahe = cv2.createCLAHE(clipLimit=1.0, tileGridSize=(8, 8))
    if min(h, w) < 200:
        return klahe.apply(g)
    # So hell wäre die Seite ohne Noten, mit allen Schatten
    k = cv2.resize(g, (w // 4, h // 4), interpolation=cv2.INTER_AREA)
    papier = cv2.medianBlur(cv2.dilate(k, np.ones((9, 9), np.uint8)), 31)
    papier = np.maximum(papier, 0.35 * float(np.median(papier))).astype(np.float32)  # der dunkle Tisch neben dem Blatt soll dunkel bleiben
    p = cv2.resize(cv2.GaussianBlur(papier, (0, 0), 8), (w, h), interpolation=cv2.INTER_LINEAR)
    q = np.clip(g.astype(np.float32) / np.maximum(p, 8), 0, 1.1)
    tinte = float(np.percentile(q, 1.0))
    r = q - cv2.GaussianBlur(q, (0, 0), 1.5)
    koernung = 1.48 * float(np.median(np.abs(r - np.median(r)))) / max(0.05, 1 - tinte)
    if koernung > 0.02:
        q = cv2.GaussianBlur(q, (0, 0), min(0.9, 0.45 + 5 * koernung))
        tinte = float(np.percentile(q, 1.0))
    mitte = float(np.median(q))
    weiss = mitte - 1.48 * float(np.median(np.abs(q - mitte))) - 0.02 * (mitte - tinte)
    if weiss - tinte < 0.04:  # fast leere Seite
        return klahe.apply(g)
    return klahe.apply((np.clip((q - tinte) / (weiss - tinte), 0, 1) ** 1.4 * 255).astype(np.uint8))


def einrichten(r, s):
    global rechner, sag
    rechner, sag = r, s
    hm.color_adjust.apply_clahe = _aufbereiten
    inference_segnet._segnet_inference = _Segnet()
    inference_segnet.inference = _bild_teilen
    staff_parsing_tromr.inference = _Leser()
    number_recognition.model_path = __file__  # gibt es immer, gerechnet wird in JavaScript


# ---------- Eine Seite lesen ----------
# In drei Schritten, damit JavaScript dazwischen die großen Modelle tauschen und den Stand melden kann
_B = types.SimpleNamespace()


def finden(rgb, w, h):
    """Notenzeilen, Systeme, Gabeln und Pedal einer Seite suchen. Gibt die Zahl der Zeilen zurück"""
    bild = cv2.cvtColor(np.frombuffer(rgb.to_bytes() if hasattr(rgb, "to_bytes") else rgb, dtype=np.uint8).reshape(h, w, 4), cv2.COLOR_RGBA2BGR)
    if np.mean(cv2.cvtColor(bild, cv2.COLOR_BGR2GRAY)) < 100:  # dunkler Modus
        bild = 255 - bild
    if isinstance(inference_segnet._segnet_inference, _Segnet):
        inference_segnet._segnet_inference.n = 0
    _B.__dict__.clear()
    _B.w, _B.h, _B.gelesen = w, h, {}
    lesen = cv2.imread
    cv2.imread = lambda *_: bild
    try:
        e = hm.detect_single_staffs("seite.png", hm.ProcessingConfig(False, False, False, False, -1, False, False, False, False))
    except hm.NoStaffDetectedError:
        _B.systeme = []
        return 0
    finally:
        cv2.imread = lesen
    _B.zurueck, _B.debug, _B.blatt = e.to_input_image, e.debug, e.predictions.preprocessed
    _B.systeme = hm.group_staffs(e.predictions, e.staffs)
    _B.systeme = _sonst(lambda: repair_systems(e.debug, _B.systeme), _B.systeme)
    _B.systeme = _sonst(lambda: _klavier(_B.systeme), _B.systeme)
    p = e.predictions
    _B.aufrecht = _aufrecht(_B.systeme, p.clefs_keys)
    _B.extra = _sonst(lambda: zeichen.suche(_B.blatt, _B.systeme, {"kopf": p.notehead, "hals": p.stems_rest, "schl": p.clefs_keys}, _wort), None) or [[] for _ in _B.systeme]
    _B.maske = (p.notehead > 0).astype(np.uint8)
    _B.kopf = zeichen.ueberschriften(_B.blatt, _B.systeme)
    _B.regionen = StaffRegions(_B.systeme)
    _B.zeilen = [z for s in _B.systeme for z in s.staffs]
    return len(_B.zeilen)


def _sonst(f, ersatz):
    """Ein Fehler bei einem Zeichen oder einer Zeile soll nie das ganze Stück kosten"""
    try:
        return f()
    except Exception as e:  # noqa: BLE001
        _B.fehler = [*getattr(_B, "fehler", []), f"{type(e).__name__}: {e}"[:160]]
        return ersatz


def _klavier(systeme):
    """Zwei Zeilen je System sind ein Klaviersystem, auch wenn die geschweifte Klammer abgeschnitten oder nicht erkannt ist"""
    if not systeme or any(len(s.staffs) > 2 or (len(s.staffs) == 1 and not s.staffs[0].is_grandstaff) for s in systeme):
        return systeme
    return [type(s)([s.staffs[0].merge(s.staffs[1])], s.connections, s.certain) if len(s.staffs) == 2 and not any(z.is_grandstaff for z in s.staffs) else s for s in systeme]


def _aufrecht(systeme, schl):
    """Wie viel Schlüssel am linken Rand steht, je System. Richtig herum sind es über 3, auf dem Kopf fast nichts"""
    s = 0.0
    for z in (z for y in systeme for z in y.staffs):
        u, a = zeichen.einheit(z), int(z.min_x)
        s += float((schl[int(max(0, min(p.y[0] for p in z.grid))) : int(max(p.y[-1] for p in z.grid)), int(max(0, a - 2 * u)) : int(a + 5 * u)] > 0).sum()) / u / u
    return s / max(1, len(systeme))


def aufrecht():
    return getattr(_B, "aufrecht", 0.0)


def zeile(k):
    """Eine Notenzeile lesen"""
    _B.gelesen[k] = _sonst(lambda: _zeile_lesen(k), [])


def _zeile_lesen(k):
    c, z = Config(), _B.zeilen[k]
    c.use_gpu_inference = c.use_coreml_encoder = False
    t = staff_parsing.parse_staff_image(_B.debug, k, z, _B.blatt, _B.regionen, c)
    _sonst(lambda: zeichen.einrasten(_B.maske, z, t), 0)
    _sonst(lambda: zeichen.doppelkreuze(_B.blatt, z, t), 0)
    return t


def fertig():
    """Alle Systeme mit Lage und gelesenen Zeichen als JSON. Lagen als Anteil der Seite"""
    w, h, aus, k = _B.w, _B.h, [], 0
    for i, s in enumerate(_B.systeme):
        zeilen = []
        for z in s.staffs:
            zeilen.append({"doppel": bool(z.is_grandstaff), "z": [[e.rhythm, e.pitch, e.lift, e.articulation, e.slur, e.position, *_ort(e, _B.zurueck, w, h)] for e in _B.gelesen.get(k, [])]})
            k += 1
        rh = [e[0] for z in zeilen for e in z["z"]]
        extra = _extra_json(_B.extra[i], _B.zurueck, w, h)
        aus.append({**_lage(s.staffs, _B.zurueck, w, h), **_B.kopf[i], "n": sum(2 if z["doppel"] else 1 for z in zeilen), "zeilen": zeilen, "extra": extra, "ts": any(x.startswith("timeSignature") for x in rh[:12]), "fin": bool(rh) and next((x for x in reversed(rh) if "barline" in x or "repeat" in x), "") in ("bolddoublebarline", "repeatEnd")})
    if aus and getattr(_B, "fehler", None):
        aus[0]["fehler"] = _B.fehler
    _B.__dict__.clear()
    return json.dumps(aus)


def _extra_json(E, zurueck, w, h):
    """(art, x0, x1, y, Zeile, 0/1, …) in Anteilen der Seite: [art, x0, x1, Zeile, 0/1, …]"""
    aus = []
    for a, x0, x1, y, zi, k, *mehr in E:
        if a == "bogen":
            mehr = [round(zurueck((x0, mehr[0]))[1] / h, 4), round(zurueck((x1, mehr[1]))[1] / h, 4), mehr[2]]
        aus.append([a, round(zurueck((x0, y))[0] / w, 4), round(zurueck((x1, y))[0] / w, 4), zi, k, *mehr])
    return aus


_ZEICHEN = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~°£€¥¢฿àâéèêëîïôùûüçÀÂÉÈÊËÎÏÔÙÛÜÇ"


def _wort(bild):
    """Ein Wort lesen (docTR crnn_mobilenet_v3_small). Zurück: Text und Sicherheit"""
    f = min(32 / bild.shape[0], 128 / bild.shape[1])
    b = cv2.resize(bild, (max(1, int(bild.shape[1] * f)), max(1, int(bild.shape[0] * f))), interpolation=cv2.INTER_AREA if f < 1 else cv2.INTER_CUBIC)
    x = np.zeros((32, 128), np.float32)
    x[: b.shape[0], : b.shape[1]] = b / 255
    p = _lauf("woerter", {"input": np.stack([(x - m_) / s for m_, s in ((0.694, 0.299), (0.695, 0.296), (0.693, 0.301))])[None]})[0][0]
    p = np.exp(p - p.max(-1, keepdims=True))
    p /= p.sum(-1, keepdims=True)
    k, n = p.argmax(-1), len(_ZEICHEN)
    da = [i for i, z in enumerate(k) if z != n and (i == 0 or z != k[i - 1])]
    return "".join(_ZEICHEN[k[i]] for i in da), float(np.mean([p[i, k[i]] for i in da])) if da else 0.0


def _ort(e, zurueck, w, h):
    p = zurueck(e.image_coordinates) if e.image_coordinates else None
    return [round(p[0] / w, 4), round(p[1] / h, 4)] if p else [None, None]


def _lage(staffs, zurueck, w, h):
    P = [zurueck((x, y)) for s in staffs for p in (s.grid[0], s.grid[len(s.grid) // 2], s.grid[-1]) for x, y in ((p.x, p.y[0]), (p.x, p.y[-1]))]
    X, Y = [p[0] for p in P], [p[1] for p in P]
    a, b = zurueck((0, 0)), zurueck((0, float(np.median([zeichen.einheit(s) for s in staffs]))))
    return {"x0": round(min(X) / w, 4), "x1": round(max(X) / w, 4), "y0": round(min(Y) / h, 4), "y1": round(max(Y) / h, 4), "sp": round(abs(b[1] - a[1]) / h, 5), "sx": round(abs(b[1] - a[1]) / w, 5)}


# ---------- Aus den Systemen ein Stück zusammensetzen ----------
DUR = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"]
MOLL = ["Abm", "Ebm", "Bbm", "Fm", "Cm", "Gm", "Dm", "Am", "Em", "Bm", "F#m", "C#m", "G#m", "D#m", "A#m"]
LANG = {"breve": 32, "whole": 16, "half": 8, "quarter": 4, "eighth": 2, "16th": 1, "32nd": 0.5, "64th": 0.25, "128th": 0.125}
STUFE = {"C": 0, "D": 1, "E": 2, "F": 3, "G": 4, "A": 5, "B": 6}
HALB = [0, 2, 4, 5, 7, 9, 11]
ART = {"staccato": "stac", "staccatissimo": "stcm", "accent": "akz", "strong-accent": "marc", "tenuto": "ten", "breath-mark": "atem", "fermata": "ferm", "arpeggiate": "arp", "trill-mark": "tr", "mordent": "mord", "inverted-mordent": "prall", "turn": "dopp"}


def _zahl(x):
    x = round(float(x), 4)
    return int(x) if x == int(x) else x


def _tonhoehe(p):
    return 12 * (int(p.octave) + 1) + HALB[STUFE[p.step]] + int(p.alter or 0)


def _stimmen(systeme):
    """Je Notenzeile die Zeichen über alle Systeme, wie in homr.staff_parsing.parse_staffs"""
    sp, N = staff_parsing, types.SimpleNamespace
    reihen = [N(staffs=[N(is_grandstaff=z["doppel"], z=z) for z in s["zeilen"]]) for s in systeme]
    teile = [tuple(range(len(r.staffs))) for r in reihen]
    if len({len(r.staffs) for r in reihen}) > 1:
        zu = sp._assign_parts(reihen)
        if zu is None:
            reihen = [N(staffs=[x]) for r in reihen for x in r.staffs]
            teile = [(0,)] * len(reihen)
        else:
            teile = zu
    n = max(len(r.staffs) for r in reihen)
    form = next(sp._layout(r) for r in reihen if len(r.staffs) == n)
    erg = {}
    for i, r in enumerate(reihen):
        for k, x in zip(teile[i], r.staffs, strict=True):
            t = []
            for e in x.z["z"]:
                s = EncodedSymbol(*e[:6])
                if e[6] is not None:
                    s.image_coordinates = (e[6] * 1e4, e[7] * 1e4)
                t.append(s)
            if t:
                erg[(i, k)] = t
    aus = []
    for k in range(n):
        v = []
        for i, slots in enumerate(teile):
            t = erg.get((i, k))
            da = [erg[(i, q)] for q in slots if (i, q) in erg]
            if k not in slots and da:
                schl = next((sp._leading_signs(erg[q], ("clef",)) for q in sorted(erg) if q[1] == k), None)
                t = sp._measure_rests_like(da[0], form[k], schl)
            v.extend(t or [])
            v.append(EncodedSymbol("newline"))
        aus.append(sp._clean_up_voice(v))
    return aus, teile if len(teile) == len(systeme) else None


def stueck(text):
    """Systeme → Stück. Bringt ein System alles zu Fall, bleiben zuerst nur seine Bildzeichen weg, dann nur dieses eine System.
    ohneSysteme nennt alle, die ganz oder zum Teil fehlen, bau.sys zählt so, als wären sie da"""
    alle = json.loads(text)
    for i, s in enumerate(alle):
        s["nr"] = i
    systeme = [s for s in alle if any(z["z"] for z in s["zeilen"])]
    luecken = {i for i, s in enumerate(alle) if not all(z["z"] for z in s["zeilen"])}

    def geht(L):
        try:
            return _stueck(json.loads(json.dumps(L)))
        except Exception:  # noqa: BLE001
            return None

    l = geht(systeme) if systeme else None
    if systeme and not l:
        gut = []
        for s in systeme:
            if not geht([s]) or (gut and not geht([gut[-1], s])):
                s["extra"] = []
            if geht([s]) and (not gut or geht([gut[-1], s])):
                gut.append(s)
            else:
                luecken.add(s["nr"])
        l = geht(gut) if gut else None
        if gut and not l:
            l = geht([{**s, "extra": []} for s in gut])
    if l and luecken:
        l["ohneSysteme"] = sorted(luecken)
    return json.dumps(l)


def _stueck(systeme):
    P = []
    zeilen, teile = _stimmen(systeme)
    for i, z in enumerate(zeilen):
        p = m.Part(f"P{i + 1}", any(is_lower_position(s.position) for s in z))
        PartBuilder(z, p, None, None).build()
        for f in PASSES:
            f(p)
        P.append(p)
    shorten_measure_rests_in_pickup(P)
    n = max(len(p.measures) for p in P)
    bau, ton, takt, soll, sys_, pruef, vz_ = [], None, None, 16.0, 0, [], 0
    for i in range(n):
        M = [p.measures[i] for p in P if i < len(p.measures)]
        b = {}
        for q in M:
            for x in q.items:
                if isinstance(x, m.Time) and "ta" not in b:
                    t = f"{x.beats}/{x.beat_type}"
                    if t != takt:
                        b["ta"] = takt = t
                    soll = 16 * int(x.beats) / int(x.beat_type)
                elif isinstance(x, m.Key) and "vz" not in b and (ton is None or x.fifths != vz_):
                    b["vz"] = vz_ = ton = x.fifths
                elif isinstance(x, m.Barline):
                    for c in x.children:
                        if isinstance(c, m.Repeat):
                            b["li" if c.direction == "forward" else "re"] = "|:" if c.direction == "forward" else ":|"
                        elif isinstance(c, m.BarStyle) and "re" not in b:
                            b["re"] = "|]" if c.style == "heavy-heavy" else "||"
                        elif isinstance(c, m.Ending):
                            if c.type == "start":
                                b["v"] = c.number
                            else:
                                b["ve"] = 1
        if i and any(isinstance(x, m.NewSystem) for x in M[0].items):
            sys_ += 1
        b["sys"] = sys_
        enden = []
        for p in P:
            if i < len(p.measures):
                for zl in (1, 2) if p.has_two_staves else (1,):
                    N = [x for x in p.measures[i].notes() if not (x.is_measure_rest or x.is_grace)]
                    e = max((x.end for x in N if x.staff == zl), default=0)
                    if e and any(x.staff != zl and x.start == e and x.is_second_voice for x in N):
                        e = max(x.end for x in N)  # Die Stimme geht in der anderen Zeile weiter
                    if e:
                        enden.append(e * 4 / p.divisions)
        ende = max(enden, default=0)
        b["l"], b["soll"], b["enden"] = ende, soll, enden
        bau.append(b)
    for i, b in enumerate(bau):
        ende, soll, enden = b.pop("l"), b.pop("soll"), b.pop("enden")
        rand = i == 0 or i == n - 1 or "re" in b or "li" in b or "re" in bau[i - 1] or (i + 1 < n and "li" in bau[i + 1])
        passt = all(abs(e - (ende if rand and ende <= soll else soll)) < 0.01 for e in enden)
        b["l"] = _zahl(ende if ende > soll + 0.01 or (rand and ende) else soll)
        if not passt:
            pruef.append(i)
    aus, boegen = [], []
    for pi, p in enumerate(P):
        for zl in (1, 2) if p.has_two_staves else (1,):
            aus.extend(_zeile(p, pi, zl, bau, boegen))
    if teile:
        _extras(aus, bau, systeme, teile)
    _verbinde(aus, _boegen_bild(aus, bau, systeme, teile) if teile else [], boegen)
    tempo = _texte(aus, bau, systeme, teile, bau[0].get("ta", "4/4")) if teile else None
    # Zwei einzelne Zeilen mit Violin- und Bassschlüssel sind fast immer Klavier, auch wenn die Klammer fehlt
    if len(P) == 2 and {s["zeile"] for s in aus} == {0, 2} and aus[0]["schl"] == "treble" and next(s for s in aus if s["zeile"] == 2)["schl"] == "bass":
        for s in aus:
            s["name"] = s["name"].replace("Zeile 1", "Rechte Hand").replace("Zeile 2", "Linke Hand")
            s["zeile"] //= 2
    for s in aus:
        for e in s["noten"]:
            for k in ("_x", "_y", "_p", "_t"):
                e.pop(k, None)
    for i, b in enumerate(bau):  # Eine Klammer ohne erkanntes Ende gilt nur für ihren ersten Takt
        if "v" in b and not any("ve" in c for c in bau[i : i + 6]):
            b["ve"] = 1
    # Kreuze oder Be der ersten Zeile, dazu Dur oder Moll nach dem tiefsten Schlusston
    k = bau[0].pop("vz", 0)
    letzte = [_tonhoehe(x.pitch) for p in P for x in (p.measures[-1].notes() if len(p.measures) == n else []) if x.pitch]
    moll = bool(letzte) and vz_ == k and min(letzte) % 12 == (k * 7 + 9) % 12
    namen = MOLL if moll else DUR
    for b in bau:
        if "vz" in b:
            b["ton"] = DUR[b.pop("vz") + 7]
    for b in bau:
        b["sys"] = systeme[min(b["sys"], len(systeme) - 1)].get("nr", b["sys"])
    takt0 = bau[0].pop("ta", "4/4")
    noten = sum(len(e.get("n", [])) for s in aus for e in s["noten"])
    return {"ton": namen[k + 7], "takt": takt0, "tempo": tempo or 90, **({} if tempo else {"ohneTempo": 1}), "akk": {}, "stimmen": aus, "bau": bau, "pruef": pruef, "mess": {"noten": noten, "takte": 1 - len(pruef) / max(1, n), "n": n}}


def _zeile(p, pi, zl, bau, boegen):
    """Eine Notenzeile als eine oder mehrere Stimmen im Modell von Tagwerk"""
    f = 4 / p.divisions
    V, schl0, offen = {}, None, []
    stimmen = sorted({x.voice for q in p.measures for x in q.notes() if x.staff == zl and not x.is_grace and not (x.is_rest and x.is_measure_rest)}) or [(zl - 1) * 4 + 1]
    if (zl - 1) * 4 + 1 not in stimmen:
        stimmen.insert(0, (zl - 1) * 4 + 1)
    stimmen = stimmen[:4]
    for v in stimmen:
        V[v] = []
    schl_vor = None
    for i, b in enumerate(bau):
        q = p.measures[i] if i < len(p.measures) else m.Measure(i + 1)
        L = b["l"]
        noten = [x for x in q.notes() if x.staff == zl]
        zier = [x for x in noten if x.is_grace and x.pitch]
        takt = {}
        for v in stimmen:
            G = {}
            for x in noten:
                if x.voice == v and not x.is_grace and not (x.is_rest and x.is_measure_rest):
                    G.setdefault(x.start, []).append(x)
            ev, pos = [], 0.0
            for st in sorted(G):
                X, a = G[st], st * f
                if a < pos - 0.01:  # Der Ton davor klingt laut Zeichen noch, hier endet er mit dem neuen Einsatz
                    v_ = next((q for q in reversed(ev) if not q.get("x")), None)
                    kurz = a - v_["_p"] if v_ else 0
                    if kurz < 0.24:
                        if v_ and v_.get("n") and kurz > -0.01:
                            v_["n"] = sorted([*v_["n"], *(_ton(x.pitch) for x in X if x.pitch and _ton(x.pitch) not in v_["n"])], key=lambda t: t["o"] * 7 + t["s"])
                        continue
                    del ev[ev.index(v_) + 1 :]
                    v_.pop("tup", None)
                    v_["d"], pos = _zahl(round(kurz * 4) / 4), a
                if a > pos + 0.01:
                    ev += _luecke(a - pos, pos)
                h = [x for x in X if x.pitch] or X[:1]
                e = _ereignis(h, f)
                e["_p"], pos = a, a + (h[0].duration or 0) * f
                ev.append(e)
            if pos < L - 0.01:
                if not ev and v == stimmen[0]:
                    ev.append({"d": _zahl(L), "_p": 0.0, "g": 1})
                else:
                    ev += _luecke(L - pos, pos)
            takt[v] = _triolen(ev)
        if any(e.get("n") for v in stimmen[1:] for e in takt[v]) and takt[stimmen[0]][0].pop("g", 0):
            takt[stimmen[0]][0]["x"] = 1
        alle = takt[stimmen[0]]
        for x in zier:
            ziel = next((e for v in stimmen for e in takt[v] if e.get("n") and e["_p"] >= x.start * f - 0.01), None)
            if ziel is not None:
                ziel.setdefault("vor", [])
                t, d = _ton(x.pitch), LANG.get(x.type or "eighth", 2)
                if x.is_chord and ziel["vor"]:
                    ziel["vor"][-1]["n"].append(t)
                else:
                    ziel["vor"].append({"n": [t], "d": _zahl(d)})
        for x in q.items:
            if isinstance(x, m.Clef) and x.staff == zl:
                s = {"G": "treble", "F": "bass", "C": "tenor" if x.line == "4" else "alto"}.get(x.sign, "treble")
                s += "-8" if x.octave_change < 0 else "+8" if x.octave_change > 0 else ""
                if schl0 is None:
                    schl0 = schl_vor = s
                elif s != schl_vor:
                    schl_vor = s
                    ziel = _bei(alle, x.time * f)
                    if ziel is not None:
                        ziel["schl"] = s
            elif isinstance(x, m.Dynamics) and x.staff == zl:
                ziel = _bei(alle, x.time * f)
                if ziel is not None:
                    for tag, txt in x.marks:
                        if tag == "other-dynamics":
                            ziel["txt"] = txt
                        else:
                            ziel["dyn"] = tag
        for v in stimmen:
            for e in takt[v]:
                e["_t"] = i
            V[v].extend(takt[v])
    _boegen([V[v] for v in stimmen], pi * 2 + zl - 1, boegen)
    name = ["Rechte Hand", "Linke Hand"][zl - 1] if p.has_two_staves else f"Zeile {pi + 1}"
    aus = []
    for k, v in enumerate(stimmen):
        aus.append({"name": name if not k else f"{name}, {k + 1}. Stimme", "instr": 0, "schl": schl0 or "treble", "zeile": pi * 2 + zl - 1, "noten": V[v]})
    return aus


def _triolen(ev):
    """Räumt auf, was als Triole nicht aufgeht: Eine einzelne Triolennote mit Lücke dahinter ist eine gewöhnliche Note"""
    aus = []
    for e in ev:
        v = aus[-1] if aus else None
        if v is not None and e.get("x") and v.get("tup") and not v.get("x") and (len(aus) < 2 or not aus[-2].get("tup")) and abs(_dauer(v) + _dauer(e) - v["d"]) < 0.02:
            v.pop("tup")
            continue
        if v is not None and e.get("x") and v.get("x") and e.get("tup") and v.get("tup"):
            s = _dauer(v) + _dauer(e)
            if abs(s * 4 - round(s * 4)) < 0.01:
                v["d"] = _zahl(round(s * 4) / 4)
                v.pop("tup")
                continue
        aus.append(e)
    return aus


def _dauer(e):
    return e["d"] * e["tup"][1] / e["tup"][0] if e.get("tup") else e["d"]


def _extras(stimmen, bau, systeme, teile):
    """Gabeln und Pedal, die über ihre Lage im Bild zu den Tönen gefunden werden"""
    an = {}
    for i, s in enumerate(systeme):
        u = s.get("sx", 0.008) * 1e4
        L = sorted((q[:5] for q in s.get("extra", []) if q[0] in ("<", ">", "ped", "stern", "wechsel")), key=lambda q: q[1])
        for j, (art, x0, x1, zi, k) in enumerate(L):
            if zi >= len(teile[i]):
                continue
            z = teile[i][zi] * 2 + k
            S = [[e for e in q["noten"] if "_x" in e and bau[e["_t"]]["sys"] == i] for q in stimmen if q["zeile"] == z]
            S = [q for q in S if q]
            if not S:
                continue
            x0, x1 = x0 * 1e4, x1 * 1e4
            if art in "<>":
                q = max(S, key=lambda q: sum(x0 - 2 * u < e["_x"] < x1 + 2 * u for e in q))
                a = min(q, key=lambda e: abs(e["_x"] - x0))
                n = q.index(a)
                b = max([e for e in q[n + 1 :] if e["_x"] <= x1 + 1.5 * u] or q[n + 1 : n + 2] or [a], key=lambda e: e["_x"])
                if a is not b:
                    a.setdefault("gab", []).append(art + "(")
                    b.setdefault("gab", []).insert(0, art + ")")
                continue
            alle = sorted((e for q in S for e in q), key=lambda e: e["_x"])
            if art == "stern":
                if not an.get(z):
                    continue
                an[z] = False
                m_ = (x0 + x1) / 2
                n = next((q for q in L[j + 1 :] if q[0] == "ped" and q[3:] == [zi, k]), None)
                if n and n[1] * 1e4 - x1 < 1.5 * u:  # direkt vor dem nächsten Ped.: dort wird gewechselt
                    m_ = n[1] * 1e4 + 0.9 * u
                ziel = min(alle, key=lambda e: abs(e["_x"] - m_) * (1.5 if e["_x"] < m_ else 1))
                ziel.setdefault("ped", []).append("aus")
            else:
                ziel = min(alle, key=lambda e: abs(e["_x"] - (x0 + (0.9 * u if art == "ped" else 0))))
                ziel.setdefault("ped", []).extend(["an"] if art == "ped" else ["aus", "an"])
                an[z] = True


def _texte(stimmen, bau, systeme, teile, takt0):
    """Wörter und nachgelesene Dynamikzeichen an die Töne hängen, bei denen sie stehen"""
    tempo = None
    for i, s in enumerate(systeme):
        u = s.get("sx", 0.008) * 1e4
        for art, x0, x1, zi, k, *mehr in sorted((q for q in s.get("extra", []) if q[0] in ("text", "dyn")), key=lambda q: q[1]):
            if zi >= len(teile[i]):
                continue
            z = teile[i][zi] * 2 + k
            nah = {z, z ^ 1} if len({q["zeile"] for q in stimmen}) > 1 else {z}
            alle = sorted((e for q in stimmen if q["zeile"] == z for e in q["noten"] if "_x" in e and bau[e["_t"]]["sys"] == i), key=lambda e: e["_x"])
            beide = sorted((e for q in stimmen if q["zeile"] in nah for e in q["noten"] if "_x" in e and bau[e["_t"]]["sys"] == i), key=lambda e: e["_x"])
            if not beide:
                continue
            a = x0 * 1e4
            if art == "text" or not alle:  # Pausiert die eigene Hand, zeigt die andere, wo der Takt ist
                b = next((e for e in beide if e["_x"] >= a - 0.8 * u), beide[-1])
                erste = next(q for q in stimmen if q["zeile"] == z)["noten"]
                im = [e for e in erste if e["_t"] == b["_t"]]
                alle = [next((e for e in im if e["_p"] >= b["_p"] - 0.01), im[-1] if im else b)]
            if art == "dyn":
                m_, wert = a + 0.9 * u, mehr[0]
                da = [e for q in stimmen if q["zeile"] in nah for e in q["noten"] if e.get("dyn") and "_x" in e and bau[e["_t"]]["sys"] == i and abs(e["_x"] - m_) < 3.2 * u]
                ziel = min(da or alle, key=lambda e: abs(e.get("_x", m_) - m_))
                if da and ziel["dyn"] == wert:
                    continue
                if da and len(wert) < len(ziel["dyn"]):
                    continue
                ziel["dyn"] = wert
                continue
            satz, seite, zahl = mehr
            ziel = alle[0]
            if zahl:
                teiler = next((b["ta"] for b in reversed(bau[: ziel["_t"] + 1]) if "ta" in b), takt0)
                o, n = (int(c) for c in teiler.split("/"))
                zahl = round(zahl * (1.5 if n == 8 and o % 3 == 0 else 2 if n == 2 else 1))
                if ziel["_t"] == 0:
                    tempo = zahl
                else:
                    ziel["tp"] = zahl
            if satz:
                f = "txo" if seite > 0 else "txt"
                if satz.lower() not in (ziel.get(f) or "").lower():
                    ziel[f] = f"{ziel[f]} {satz}" if ziel.get(f) else satz
    return tempo


def _boegen_bild(stimmen, bau, systeme, teile):
    """Bögen aus dem Bild: von welchem Ton zu welchem. Bögen über den Zeilenwechsel werden zusammengesetzt"""
    fund, offen = [], []
    for i, s in enumerate(systeme):
        u, uy = s.get("sx", 0.008) * 1e4, s.get("sp", 0.006) * 1e4
        neu = []
        for art, x0, x1, zi, k, *mehr in sorted((q for q in s.get("extra", []) if q[0] == "bogen"), key=lambda q: q[1]):
            if zi >= len(teile[i]):
                continue
            z = teile[i][zi] * 2 + k
            y0, y1, oben = mehr
            S = [[e for e in q["noten"] if e.get("n") and "_x" in e and bau[e["_t"]]["sys"] == i] for q in stimmen if q["zeile"] == z]
            S = [q for q in S if q]
            if not S:
                continue
            x0, x1 = x0 * 1e4, x1 * 1e4
            alle = [e["_x"] for q in S for e in q]
            links, rechts = min(alle), max(alle)
            best = None
            for vi, q in enumerate(S):
                a = min(q, key=lambda e: abs(e["_x"] - x0))
                b = min(q, key=lambda e: abs(e["_x"] - x1))
                da, db = abs(a["_x"] - x0) / u, abs(b["_x"] - x1) / u
                p = min(da, 3) + min(db, 3) + (0.25 * vi if oben else 0.25 * (len(S) - 1 - vi))
                if best is None or p < best[0]:
                    best = (p, q, a, b, da, db)
            _, q, a, b, da, db = best
            # Reicht ein Bogen bis an den Rand, geht er in der nächsten Zeile weiter, falls dort einer von links kommt
            vorn, hinten = x0 < links - 0.9 * u, x1 > rechts + 1.6 * u
            knapp = not hinten and x1 > rechts + 0.5 * u and x1 > s.get("x1", 1) * 1e4 - 1.2 * u
            if vorn and db < 1.7:
                p = next((o for o in offen if o[0] == z and o[1] == oben), None)
                if p:
                    offen.remove(p)
                    if not (_gleich(p[2], b) and p[2].get("bogen")):
                        fund.append((z, p[2], b, (p[3], db, p[4], (x1 - links) / u, 1)))
            elif hinten and da < 1.7:
                neu.append((z, oben, a, da, (rechts - x0) / u, None))
            elif knapp and da < 1.7 and a is not b:
                neu.append((z, oben, a, da, (rechts - x0) / u, (z, a, b, (da, db, (x1 - x0) / u, 0, 0))))
            elif da < 1.7 and db < 1.7 and a is not b and _haelt(q, a, b):
                if "bogen" not in a and max(da, db) < 0.5:
                    a["bogen"] = 1
            elif da < 1.7 and db < 1.7 and a is not b:
                fund.append((z, a, b, (da, db, (x1 - x0) / u, 0, 0)))
        fund += [o[5] for o in offen if o[5] and not _haelt([e for q in stimmen for e in q["noten"] if e.get("n") and q["zeile"] == o[0]], *o[5][1:3])]
        offen = neu
    fund += [o[5] for o in offen if o[5]]
    return fund


def _gleich(a, b):
    return any(x == y for x in a.get("n", []) for y in b.get("n", []))


def _haelt(q, a, b):
    """Haltebogen: verbindet denselben Ton mit seinem Nachfolger"""
    i = next((i for i, e in enumerate(q) if e is a), len(q))
    return i + 1 < len(q) and q[i + 1] is b and _gleich(a, b)


def _bei(ev, a):
    return next((e for e in ev if e["_p"] >= a - 0.01), ev[-1] if ev else None)


def _luecke(d, pos):
    """Unsichtbare Pausen, damit die übrigen Töne an der richtigen Stelle stehen"""
    aus = []
    if abs(d * 4 - round(d * 4)) > 0.02 and abs(d * 6 - round(d * 6)) < 0.02:  # Rest einer Triole
        return [{"d": _zahl(round(d * 6) / 4), "tup": [3, 2], "x": 1, "_p": pos}]
    for x in (16, 8, 4, 2, 1, 0.5, 0.25):
        while d >= x - 0.01:
            aus.append({"d": _zahl(x), "x": 1, "_p": pos})
            d -= x
            pos += x
    return aus


def _ton(p):
    return {"s": STUFE[p.step], "o": int(p.octave), "a": int(p.alter or 0)}


def _ereignis(X, f):
    x = X[0]
    d = LANG.get(x.type or "", 0) or (x.duration or 0) * f
    d = d * (2 - 0.5**x.dots)
    e = {"d": _zahl(d)}
    if x.time_modification:
        e["tup"] = list(x.time_modification)
    if x.image_position:
        e["_x"], e["_y"] = x.image_position
    if not x.pitch:
        if "fermata" in x.direct:
            e["art"] = ["ferm"]
        return e
    e["n"] = []
    for t in sorted((_ton(y.pitch) for y in X), key=lambda t: t["o"] * 7 + t["s"]):
        if t not in e["n"]:
            e["n"].append(t)
    if any("start" in y.ties for y in X):
        e["bogen"] = True
    a = []
    for y in X:
        for t in [*y.direct, *y.articulations, *(o[0] for o in y.ornaments), *(["trem"] if y.has_tremolo else [])]:
            t = ART.get(t, t if t == "trem" else None)
            if t and t not in a:
                a.append(t)
    if a:
        e["art"] = a
    s = [z.type for y in X for z in y.slurs]
    if "stop" in s:
        e["_z"] = 1
    if "start" in s:
        e["_a"] = 1
    return e


def _verbinde(stimmen, bild, homr):
    """Zwei unabhängige Meinungen zu jedem Bogen: das Bild und das neuronale Netz"""
    aus, frei = [], list(homr)
    for z, a, b, guete in bild:
        gleich = next((h for h in frei if h[1] is a and h[2] is b), None)
        halb = gleich or next((h for h in frei if h[0] == z and ((h[1] is a) != (h[2] is b)) and _ueber(h, a, b)), None)
        if halb:
            frei.remove(halb)
        if halb and not gleich and not (max(guete[:2]) < 0.5 and (guete[4] or guete[2] > 14)):
            a, b = halb[1:]
        aus.append(("beide" if gleich else "halb" if halb else "bild", z, a, b, guete, halb))
    aus += [("homr", z, a, b, 0, None) for z, a, b in frei]
    for k, _, a, b, g, _ in aus:
        if k == "bild" and max(g[:2]) > 0.5:  # Nur im Bild gesehen: Die Enden müssen genau auf Tönen liegen
            continue
        X, Y = ([(n["s"], n["o"]) for n in e.get("n", [])] for e in (a, b))
        if (all(x in Y for x in X) or all(y in X for y in Y)) and any(_haelt([e for e in s["noten"] if e.get("n")], a, b) for s in stimmen):
            a["bogen"] = True
            continue
        a["ba"] = a.get("ba", 0) + 1
        b["bz"] = b.get("bz", 0) + 1


def _ueber(h, a, b):
    """Zwei Bögen meinen dasselbe Stück: Sie überdecken sich mindestens zur Hälfte"""
    zeit = lambda e: e["_t"] * 100 + e["_p"]  # noqa: E731
    x0, x1, y0, y1 = zeit(h[1]), zeit(h[2]), zeit(a), zeit(b)
    return min(x1, y1) - max(x0, y0) > 0


def _boegen(S, zeile, fund):
    """Bögen paaren. Endet einer in der anderen Stimme, endet er hier beim Ton zur selben Zeit"""
    L = sorted(((e["_t"], e["_p"], k, i, e) for k, s in enumerate(S) for i, e in enumerate(s)), key=lambda q: q[:4])
    offen = []
    for t, p, k, i, e in L:
        if e.pop("_z", 0) and offen:
            k0, i0, e0 = offen.pop(next((j for j in range(len(offen) - 1, -1, -1) if offen[j][0] == k), -1))
            ziel = e if k == k0 else next((x for x in reversed(S[k0][i0 + 1 :]) if (x["_t"], x["_p"]) <= (t, p + 0.01) and x.get("n")), None)
            if ziel is not None and ziel is not e0 and t - e0["_t"] <= 8:
                fund.append((zeile, e0, ziel))
        if e.pop("_a", 0):
            offen = [*offen[-2:], (k, i, e)]
