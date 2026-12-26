"""Sucht, was der Notenleser nicht kennt: Crescendo- und Decrescendo-Gabeln, Ped., Sternchen und Pedallinien.

Ausgangspunkt sind die fünf Linien: Gesucht wird nur in den Streifen zwischen und unter den Notenzeilen,
vorher an der untersten Linie geradegezogen. Eigener Code von Tagwerk, zusammen mit homr unter AGPL-3.0.
"""

import os

import cv2
import numpy as np

_S = None


def _schablonen():
    global _S
    if _S is None:
        d = np.load(os.path.join(os.path.dirname(__file__), "zeichen.npz"))
        _S = [(k.split("_")[0], d[k]) for k in d.files]
    return _S


def einheit(z):
    """Abstand zweier Notenlinien. homr mittelt bei Klaviersystemen den Raum zwischen den Zeilen mit"""
    return float(np.median([(p.y[k + 4] - p.y[k]) / 4 for p in z.grid for k in range(0, len(p.y) - 4, 5)]))


def _linie(staff, i, X):
    return np.interp(X, [p.x for p in staff.grid], [p.y[i] for p in staff.grid])


def _einheiten(systeme):
    """Alle fünf-Linien-Zeilen der Seite von oben nach unten: (System, Zeile, 0 oder 1 im Klaviersystem, letzte, Zeile, erste Linie)"""
    aus = []
    for si, s in enumerate(systeme):
        for zi, z in enumerate(s.staffs):
            n = len(z.grid[0].y) // 5
            for k in range(n):
                aus.append((si, zi, k, k == n - 1, z, k * 5))
    return sorted(aus, key=lambda e: np.median([p.y[e[5]] for p in e[4].grid]))


def _wohin(einheiten, x, y):
    """Notenzeile zu einer Stelle: (Nummer in einheiten, ob die Stelle darüber (1), darin (0) oder darunter (-1) liegt)"""
    best = None
    for i, (_, _, _, _, z, o) in enumerate(einheiten):
        a, b = float(_linie(z, o, x)), float(_linie(z, o + 4, x))
        d = a - y if y < a else y - b if y > b else 0.0
        if best is None or d < best[0]:
            best = (d, i, 1 if y < a else -1 if y > b else 0)
    return best


def suche(grau, systeme, masken=None, lies=None):
    """Je System eine Liste (art, x0, x1, y, Zeile im System, 0 oben oder 1 unten im Klaviersystem, …)"""
    einheiten = _einheiten(systeme)
    aus = [[] for _ in systeme]
    if masken is not None and systeme:
        _bogen_und_text(grau, systeme, einheiten, masken, lies, aus)
    for i, (si, zi, k, letzte, z, o) in enumerate(einheiten):
        u = einheit(z)
        X = np.arange(max(0, int(z.min_x - u)), min(grau.shape[1], int(z.max_x + 3 * u)))
        basis = _linie(z, o + 4, X) + 0.22 * u
        nach = einheiten[i + 1] if i + 1 < len(einheiten) else None
        ende = _linie(nach[4], nach[5], X) - 0.22 * u if nach else np.full(len(X), grau.shape[0] - 1.0)
        if letzte and nach and nach[0] != si:  # Die untere Hälfte des Zwischenraums gehört dem nächsten System
            ende = basis + 0.6 * (ende - basis)
        hoch = int(min(np.median(ende - basis), (9 if letzte else 14) * u))
        if hoch > 1.2 * u:
            streif = _streifen(grau, X, basis, ende, hoch)
            aus[si] += [(a, x0 + X[0], x1 + X[0], float(np.interp((x0 + x1) / 2 + X[0], X, basis)) + y, zi, k) for a, x0, x1, y in _gabeln(streif, u)]
            if letzte and k == 1:  # Pedal steht nur unter Klavierzeilen
                aus[si] += [(a, x0 + X[0], x1 + X[0], float(np.interp((x0 + x1) / 2 + X[0], X, basis)) + y, zi, k) for a, x0, x1, y in _pedal(streif, u)]
        # Über der obersten Zeile eines Systems stehen Gabeln nur bei Gesang
        vor = einheiten[i - 1] if i else None
        if k == 0 and (vor is None or vor[0] != si):
            unten = _linie(z, o, X) - 0.35 * u
            h = int(5 * u)
            oben = np.maximum(unten - h, _linie(vor[4], vor[5] + 4, X) + 2 * u if vor else 0)
            h = int(np.median(unten - oben))
            if h > 1.2 * u:
                aus[si] += [(a, x0 + X[0], x1 + X[0], float(np.median(oben)) + y, zi, k) for a, x0, x1, y in _gabeln(_streifen(grau, X, oben, unten, h), u)]
    for q in aus:  # Beide Wege finden oft dieselbe Gabel
        for a in [e for e in q if e[0] in "<>"]:
            if any(b is not a and b in q and b[0] in "<>" and min(a[2], b[2]) - max(a[1], b[1]) > 0.4 * (a[2] - a[1]) and abs(a[3] - b[3]) < 1.5 * (b[2] - b[1]) and (b[2] - b[1], id(b)) > (a[2] - a[1], id(a)) for b in q if b[4:6] == a[4:6]):
                q[:] = [e for e in q if e is not a]
    # Auch „Ped.“ und Buchstaben haben Bögen
    alle = [e for q in aus for e in q if e[0] in ("ped", "stern", "text", "dyn")]
    u = float(np.median([einheit(q[4]) for q in einheiten])) if einheiten else 1
    schrift = lambda b: any(e[1] - 1.2 * u < b[1] and b[2] < e[2] + 2.5 * u * (e[0] == "ped") + 0.8 * u and abs(e[3] - b[3]) < 1.8 * u for e in alle)  # noqa: E731
    return [[e for e in q if e[0] != "bogen" or e[2] - e[1] > 7 * u or not schrift(e)] for q in aus]


def _bogen_und_text(grau, systeme, einheiten, masken, lies, aus):
    t, u = rest(grau, systeme, masken)
    for x0, y0, x1, y1, oben in boegen(t, u):
        d, i, seite = _wohin(einheiten, (x0 + x1) / 2, (y0 + y1) / 2)
        # Zwischen zwei Zeilen: Ein Bogen über den Noten gehört zur unteren, einer darunter zur oberen
        if seite == -1 and oben and i + 1 < len(einheiten) and einheiten[i + 1][0] == einheiten[i][0]:
            i += 1
        elif seite == 1 and not oben and i and einheiten[i - 1][0] == einheiten[i][0]:
            i -= 1
        si, zi, k = einheiten[i][:3]
        if d < 14 * u:
            aus[si].append(("bogen", x0, x1, (y0 + y1) / 2, zi, k, y0, y1, int(oben)))
    for art, x0, x1, y in gabeln(t, u):
        d, i, seite = _wohin(einheiten, (x0 + x1) / 2, y)
        if seite == 1 and i and einheiten[i - 1][:2] == einheiten[i][:2]:
            i -= 1
        si, zi, k = einheiten[i][:3]
        if d < 9 * u:
            aus[si].append((art, x0, x1, y, zi, k))
    if lies is None:
        return
    for zeile in texte(grau, t, u, systeme, lies):
        roh = " ".join(q[4] for q in zeile)
        x0, y0, x1, y1 = zeile[0][0], min(q[1] for q in zeile), zeile[-1][2], max(q[3] for q in zeile)
        setze_text(einheiten, aus, u, roh, x0, x1, (y0 + y1) / 2, [q[5] for q in zeile])


def setze_text(einheiten, aus, u, roh, x0, x1, y, sicher=(1,)):
    """Ordnet eine Textzeile einer Notenzeile zu, wenn sie eine Vortragsangabe ist"""
    satz, dyn = deute(roh)
    zahl = tempozahl(roh)
    if not (satz or dyn or zahl):
        return False
    d, i, seite = _wohin(einheiten, x0 + 0.5 * u, y)
    if d > (18 if seite == 1 and satz and einheiten[i][2] == 0 else 10) * u:
        return False
    # Im Klaviersystem gehört, was dazwischen steht, zur oberen Zeile
    if seite == 1 and i and einheiten[i - 1][:2] == einheiten[i][:2]:
        i, seite = i - 1, -1
    si, zi, k, _, z, _ = einheiten[i]
    if x1 < z.min_x + u:  # Instrumentenname links vom System
        return False
    if satz or zahl:
        aus[si].append(("text", x0, x1, y, zi, k, satz, seite if seite else 1, zahl))
    if dyn and min(sicher) > 0.6:
        aus[si].append(("dyn", x0, x1, y, zi, k, dyn[0]))
    return True


def ueberschriften(grau, systeme):
    """Abstand zum System darüber und Buchstaben dazwischen. Daran erkennt die Seite, wo ein neues Stück anfängt"""
    aus, vor = [], 0.0
    for s in systeme:
        u = float(np.median([einheit(z) for z in s.staffs]))
        y0, y1 = min(float(np.median([p.y[0] for p in z.grid])) for z in s.staffs), max(float(np.median([p.y[-1] for p in z.grid])) for z in s.staffs)
        a, b, H = int(vor + 2 * u), int(y0 - 1.2 * u), []
        if b - a > 2 * u:
            n, _, st, _ = cv2.connectedComponentsWithStats(_schwarz(grau[a:b], u), connectivity=8)
            H = sorted((h / u for x, y, w, h, _ in st[1:] if 0.7 * u < h < 5 * u and 0.15 * u < w < 6 * u and y > 0 and y + h < b - a), reverse=True)
        aus.append({"luft": round((y0 - vor) / u, 1), "text": len(H), "hoch": round(H[min(3, len(H) - 1)], 2) if H else 0})
        vor = y1
    return aus


def _streifen(grau, X, basis, ende, hoch):
    mx = np.tile(X.astype(np.float32), (hoch, 1))
    my = (basis[None, :] + np.arange(hoch)[:, None]).astype(np.float32)
    s = cv2.remap(grau, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=255)
    s[my > ende[None, :]] = 255
    return s


def _schwarz(streif, u):
    """Tinte, verglichen mit der Umgebung. So stören Schatten und dünne graue Linien nicht"""
    f = int(6 * u) | 1
    papier = cv2.blur(cv2.dilate(streif, np.ones((int(0.9 * u) | 1,) * 2, np.uint8)), (f, f))
    return ((papier.astype(np.int16) - streif > 60) & (streif < 215)).astype(np.uint8)


def _gabeln(streif, u):
    b = _schwarz(streif, u)
    senkrecht = cv2.morphologyEx(b, cv2.MORPH_OPEN, np.ones((max(3, int(2.3 * u)), 1), np.uint8))
    b = b & (1 - cv2.dilate(senkrecht, np.ones((1, 3), np.uint8)))
    b = cv2.morphologyEx(b, cv2.MORPH_CLOSE, np.ones((1, max(3, int(0.6 * u))), np.uint8))
    n, m, st, _ = cv2.connectedComponentsWithStats(b, connectivity=8)
    aus, linien = [], []
    for i in range(1, n):
        x, y, w, h, fl = st[i]
        if w < 1.6 * u or h > 3.2 * u or fl > w * 0.9 * u or y == 0 or (b[-2:, x : x + w] & (m[-2:, x : x + w] == i)).any():
            continue  # angeschnitten: gehört zu Balken oder Hälsen
        c = m[y : y + h, x : x + w] == i
        oben, unten, anz = c.argmax(0), h - 1 - c[::-1].argmax(0), c.sum(0)
        da = c.any(0)
        if da.mean() < 0.85:
            continue
        xs = np.arange(w)[da]
        weite = (unten - oben)[da].astype(float)
        dick = anz[da]
        if weite.max() < 0.45 * u:  # eine einzelne, fast waagrechte Linie
            if np.median(dick) <= max(4, 0.26 * u):
                linien.append((x, w, y + oben[da], y + unten[da], xs))
            continue
        if w >= 2.2 * u and _keil(xs, weite, (oben + unten)[da] / 2, dick, u):
            aus.append(("<" if np.polyfit(xs, weite, 1)[0] > 0 else ">", x, x + w, y + h / 2))
    # Offene Spitze: zwei getrennte Linien, die aufeinander zulaufen
    for i, (x, w, o, _, xs) in enumerate(linien):
        for x2, w2, _, v, xs2 in linien[i + 1 :]:
            a, e = max(x, x2), min(x + w, x2 + w2)
            if e - a < 0.85 * max(w, w2) or w < 2.5 * u:
                continue
            X = np.arange(a, e)
            y1, y2 = np.interp(X, xs + x, o), np.interp(X, xs2 + x2, v)
            weite = np.abs(y2 - y1)
            if _keil(X, weite, (y1 + y2) / 2, np.full(len(X), 0.2 * u), u) and weite.min() < 1.1 * u:
                aus.append(("<" if np.polyfit(X, weite, 1)[0] > 0 else ">", a, e, float((y1 + y2).mean() / 2)))
    return aus


def _keil(x, weite, mitte, dick, u):
    """Zwei gerade dünne Linien, deren Abstand gleichmäßig wächst"""
    if np.percentile(dick, 80) > max(5, 0.5 * u):
        return False
    a, b = np.polyfit(x, weite, 1)
    if abs(a) < 0.02 or np.sqrt(np.mean((weite - (a * x + b)) ** 2)) > 0.13 * u:
        return False
    s, _ = np.polyfit(x, mitte, 1)
    gr = max(weite[: max(3, len(weite) // 12)].mean(), weite[-max(3, len(weite) // 12) :].mean())
    kl = min(weite[: max(3, len(weite) // 12)].mean(), weite[-max(3, len(weite) // 12) :].mean())
    return abs(s) < 0.12 and 0.5 * u < gr < 2.9 * u and kl < 0.62 * gr and gr - kl > 0.4 * u


def _pedal(streif, u):
    tinte = cv2.GaussianBlur(255 - streif, (3, 3), 0)
    n, teile, st, _ = cv2.connectedComponentsWithStats(_schwarz(streif, u), connectivity=8)

    def frei(x0, x1, y0, y1):
        """Steht das Zeichen für sich? Notenköpfe hängen an Hälsen, Balken und Hilfslinien"""
        if y0 < 0 or y1 > streif.shape[0] - 1:
            return False
        r = 0.45 * u
        feld = teile[max(0, y0) : y1, max(0, x0) : x1]
        for i in np.unique(feld):
            x, y, w, h, fl = st[i]
            if i and fl > 6 and (x < x0 - r or x + w > x1 + r or y < y0 - r or y + h > y1 + r) and (feld == i).sum() > min(0.25 * fl, 0.3 * (feld > 0).sum()):
                return False
        return True

    F = []
    for art, sch in _schablonen():
        if art == "kreuz":
            continue
        for f in (0.62, 0.7, 0.78, 0.86, 0.94, 1.02, 1.12):
            t = cv2.resize(sch, None, fx=f * u / 16, fy=f * u / 16, interpolation=cv2.INTER_AREA)
            if t.shape[0] >= tinte.shape[0] or t.shape[1] >= tinte.shape[1] or min(t.shape) < 6:
                continue
            r = cv2.matchTemplate(tinte, cv2.GaussianBlur(t, (3, 3), 0), cv2.TM_CCOEFF_NORMED)
            grenze = 0.55 if art == "ped" else 0.66
            for y, x in zip(*np.where((r >= grenze) & (r == cv2.dilate(r, np.ones((9, 15), np.uint8)))), strict=True):
                if r[y, x] > (0.75 if art == "ped" else 0.88) or frei(x, x + t.shape[1], y, y + t.shape[0]):
                    F.append((float(r[y, x]), art, int(x), int(x + t.shape[1]), float(y + t.shape[0] / 2)))
    aus = []
    for w, art, x0, x1, y in sorted(F, reverse=True):
        if all(x1 - 0.35 * (x1 - x0) < a or x0 + 0.35 * (x1 - x0) > b or abs(y - q) > 2 * u for _, a, b, q in aus):
            aus.append((art, x0, x1, y))
    return aus + _pedallinien(streif, u, aus)


def _pedallinien(streif, u, ped):
    """Waagrechte Linie mit Haken nach oben. Spitzen in der Linie heißen Pedal wechseln"""
    b = _schwarz(streif, u)
    b = cv2.morphologyEx(b, cv2.MORPH_CLOSE, np.ones((1, max(3, int(0.3 * u))), np.uint8))
    w = cv2.morphologyEx(b, cv2.MORPH_OPEN, np.ones((1, int(2.5 * u)), np.uint8))
    n, _, st, _ = cv2.connectedComponentsWithStats(w, connectivity=8)
    T = sorted([(x, y, bw, h) for x, y, bw, h, _ in st[1:] if h <= max(3, 0.35 * u)])
    aus, i = [], 0
    while i < len(T):
        x, y, bw, h = T[i]
        e, wechsel, j = x + bw, [], i + 1
        while j < len(T) and abs(T[j][1] - y) <= 0.4 * u and 0 <= T[j][0] - e < 1.6 * u:
            stelle = b[max(0, int(y - 1.4 * u)) : y, e : T[j][0]]
            if stelle.size and stelle.any(1).sum() > 0.4 * u:
                wechsel.append((e + T[j][0]) / 2)
            e = T[j][0] + T[j][2]
            j += 1

        def haken(q):
            a, z = max(0, int(q - 0.3 * u)), int(q + 0.35 * u)
            s = b[:y, a:z].any(1)[::-1]
            lang = len(s) if s.all() else int(np.argmin(s))
            return 0.45 * u < lang < min(2.2 * u, y - 0.5) and not b[int(y + h + 0.25 * u) : int(y + h + 1.2 * u), a:z].any()

        davor = any(a == "ped" and -0.8 * u < x - x1 < 2 * u for a, _, x1, _ in ped)
        links, rechts = haken(x), haken(e)
        if e - x > 3 * u and rechts and (links or davor):
            if not davor:
                aus.append(("ped", x, x + 1, float(y)))
            aus += [("wechsel", q, q + 1, float(y)) for q in wechsel]
            aus.append(("stern", e - 1, e, float(y)))
        i = j
    return aus


def einrasten(kopf, staff, zeichen):
    """Der Notenleser weiß nur ungefähr, wo ein Ton steht. Hier rückt die Lage auf den nächsten Notenkopf in der richtigen Höhe"""
    u, schl, n = einheit(staff), {0: ("G", 2), 1: ("F", 4)}, 0
    for e in zeichen:
        r, unten = e.rhythm, int(e.position.startswith("lower"))
        if r.startswith("clef_") and r[5] in GRUND:
            schl[unten] = (r[5], int(r[6]))
        if not r.startswith("note") or len(e.pitch) != 2 or not e.image_coordinates:
            continue
        x = e.image_coordinates[0]
        p = staff.get_at(x)
        if p is None:
            continue
        c, linie = schl[unten]
        y5 = p.y[-1] if unten or len(p.y) == 5 else p.y[4]
        y = y5 - ("CDEFGAB".index(e.pitch[0]) + 7 * int(e.pitch[1]) - (GRUND[c] - 2 * (linie - 1))) * u / 2
        a, b, o, z = max(0, int(x - 2.6 * u)), int(x + 2.6 * u), max(0, int(y - 0.32 * u)), int(y + 0.32 * u) + 1
        feld = kopf[o:z, a:b]
        if feld.size == 0:
            continue
        da = np.concatenate([[0], (feld > 0).sum(0) > 0.3 * u, [0]]).astype(np.int8)
        an, aus = np.flatnonzero(np.diff(da) > 0), np.flatnonzero(np.diff(da) < 0)
        M = [(i + j) / 2 + a for i, j in zip(an, aus, strict=True) if j - i > 0.55 * u]
        if M:
            e.image_coordinates = (min(M, key=lambda q: abs(q - x)), y)
            n += 1
    return n


GRUND = {"G": 4 * 7 + 4, "F": 3 * 7 + 3, "C": 4 * 7}  # Ton auf der Schlüssellinie, als Stufe gezählt


def _kreuzform(feld):
    """Ein Doppelkreuz hat vier dunkle Ecken und dazwischen offene Seiten. Unscharfe Notenköpfe sehen den Schablonen sonst zu ähnlich"""
    q = cv2.resize(feld, (20, 20), interpolation=cv2.INTER_AREA).astype(np.float32)
    ecken = min(q[a : a + 4, b : b + 4].mean() for a in (3, 13) for b in (3, 13))
    offen = min(q[2:6, 9:11].mean() + q[14:18, 9:11].mean(), q[9:11, 2:6].mean() + q[9:11, 14:18].mean()) / 2
    return (ecken - offen) / max(30, np.percentile(q, 95) - np.percentile(q, 5))


def doppelkreuze(grau, staff, zeichen):
    """Der Notenleser hält Doppelkreuze oft für aufgelöste Noten. Hier wird das kleine x vor dem Notenkopf gesucht"""
    u = einheit(staff)
    verdacht, vz, schl = [], 0, {0: ("G", 2), 1: ("F", 4)}
    for i, e in enumerate(zeichen):
        r, unten = e.rhythm, int(e.position.startswith("lower"))
        if r.startswith("keySignature_"):
            vz = int(r.split("_")[1])
        elif r.startswith("clef_") and r[5] in GRUND:
            schl[unten] = (r[5], int(r[6]))
        elif r.startswith("note") and vz > -3 and e.lift in ("_", "#") and len(e.pitch) == 2 and e.image_coordinates:
            verdacht.append((i, e, unten, schl[unten]))
    if not verdacht:
        return
    bild = 255 - grau
    alle = [k for k, x in enumerate(zeichen) if x.rhythm.startswith(("barline", "doublebar", "bolddouble", "repeat"))]
    for i, e, unten, (c, linie) in verdacht:
        p = staff.get_at(e.image_coordinates[0])
        if p is None:
            continue
        y5 = p.y[-1] if unten or len(p.y) == 5 else p.y[4]
        stufe = "CDEFGAB".index(e.pitch[0]) + 7 * int(e.pitch[1])
        y = y5 - (stufe - (GRUND[c] - 2 * (linie - 1))) * u / 2
        x = e.image_coordinates[0]
        a, b, o, z = int(x - 4.2 * u), int(x + 2 * u), int(y - 1.1 * u), int(y + 1.1 * u)
        if a < 0 or o < 0 or z >= bild.shape[0] or b >= bild.shape[1]:
            continue
        feld, best, ort = bild[o:z, a:b], 0.0, (0, 0)
        for art, sch in _schablonen():
            if art != "kreuz":
                continue
            for f in (0.85, 1.0, 1.15):
                t = cv2.resize(sch, None, fx=f * u / 16, fy=f * u / 16, interpolation=cv2.INTER_AREA)
                if t.shape[0] < feld.shape[0] and t.shape[1] < feld.shape[1]:
                    m = cv2.matchTemplate(feld, t, cv2.TM_CCOEFF_NORMED)
                    for _ in range(3):  # der Notenkopf daneben passt manchmal besser als das Kreuz
                        _, w, _, (px, py) = cv2.minMaxLoc(m)
                        if w <= max(best, 0.76):
                            break
                        if _kreuzform(feld[py : py + t.shape[0], px : px + t.shape[1]]) > 0.05:
                            best, ort = float(w), ((x - a - px - t.shape[1] / 2) / u, (o + py + t.shape[0] / 2 - y) / u)
                            break
                        m[:, max(0, px - int(0.6 * u)) : px + int(0.6 * u) + 1] = -1
        if best > 0.76 and -1.2 < ort[0] < 2.8 and abs(ort[1]) < 0.22:
            e.lift = "##"
            ende = next((k for k in alle if k > i), len(zeichen))
            for q in zeichen[i + 1 : ende]:  # gilt bis zum Taktstrich
                if q.pitch == e.pitch and q.position[:5] == e.position[:5] and q.lift == "_":
                    q.lift = "##"
                elif q.pitch == e.pitch and q.lift == "#":
                    break


# ---------- Bögen und Wörter ----------
def rest(grau, systeme, masken):
    """Die Tinte ohne Notenlinien, Köpfe, Hälse und Schlüssel. Übrig bleiben Bögen, Balken, Gabeln, Schrift und kleine Zeichen"""
    u = float(np.median([einheit(z) for s in systeme for z in s.staffs])) if systeme else 16.0
    t = _schwarz(grau, u)
    H, B = t.shape
    # Linien: nur dort löschen, wo der Strich nicht dicker als eine Linie ist. Kreuzende Bögen bleiben ganz
    lauf_oben, lauf = np.zeros((H, B), np.int16), np.zeros(B, np.int16)
    for y in range(H):
        lauf = np.where(t[y] > 0, lauf + 1, 0).astype(np.int16)
        lauf_oben[y] = lauf
    lauf_unten, lauf = np.zeros((H, B), np.int16), np.zeros(B, np.int16)
    for y in range(H - 1, -1, -1):
        lauf = np.where(t[y] > 0, lauf + 1, 0).astype(np.int16)
        lauf_unten[y] = lauf
    hoch = lauf_oben + lauf_unten - 1
    for s in systeme:
        for z in s.staffs:
            uz = einheit(z)
            X = np.arange(max(0, int(z.min_x - uz)), min(B, int(z.max_x + uz)))
            for i in range(len(z.grid[0].y)):
                Y = np.rint(_linie(z, i, X)).astype(int)
                da = np.concatenate([hoch[np.clip(Y + d, 0, H - 1), X][t[np.clip(Y + d, 0, H - 1), X] > 0] for d in (-1, 0, 1)])
                dick = max(3, int(np.percentile(da, 40)) + 2) if len(da) else 3
                for d in range(-dick, dick + 1):
                    yy = np.clip(Y + d, 0, H - 1)
                    weg = (t[yy, X] > 0) & (hoch[yy, X] <= dick)
                    t[yy[weg], X[weg]] = 0
    k = cv2.dilate((masken["kopf"] > 0).astype(np.uint8), np.ones((3, 3), np.uint8)) | (masken["hals"] > 0) | cv2.dilate((masken["schl"] > 0).astype(np.uint8), np.ones((7, 7), np.uint8))
    t[k > 0] = 0
    return t, u


def _spuren(b, u):
    """Verfolgt dünne Striche Spalte für Spalte. Kreuzen sich zwei, laufen beide in ihrer Richtung weiter"""
    d = np.diff(np.pad(b.astype(np.int8), ((1, 1), (0, 0))), axis=0)
    ys, xs = np.nonzero(d.T > 0)[::-1]  # nach Spalten geordnet
    ye = np.nonzero(d.T < 0)[1]
    ok = (ye - ys) <= 1.5 * u
    ys, ye, xs = ys[ok], ye[ok], xs[ok]
    start = np.searchsorted(xs, np.arange(b.shape[1] + 1))
    fertig, aktiv, luecke, nah = [], [], max(3, int(0.55 * u)), max(1.5, 0.13 * u)
    for x in range(b.shape[1]):
        i, j = start[x], start[x + 1]
        if i == j and not aktiv:
            continue
        laeufe = [(float(p), float(q), (p + q - 1) / 2) for p, q in zip(ys[i:j].tolist(), ye[i:j].tolist(), strict=True)]
        frei, bleibt = set(range(len(laeufe))), []
        for sp in aktiv:
            X, Y, D, blind = sp
            n = len(X)
            weit = x - X[-1]
            if weit > luecke or blind > 1.3 * u:  # zu lange im Balken: bis zu ihm zurück
                if blind:
                    del X[-blind:], Y[-blind:], D[-blind:]
                if X:
                    fertig.append(sp)
                continue
            k = max(0, n - max(5, int(0.6 * u)))
            steig = (Y[-1] - Y[k]) / (X[-1] - X[k]) if n - k > 3 else 0.0
            soll = Y[-1] + steig * weit
            grenze = nah + 0.25 * abs(steig) + 0.06 * weit * (2 if n < 6 else 1)
            best, wer = 1e9, None
            for m, (p, q, mi) in enumerate(laeufe):
                e = abs(mi - soll)
                if e < best and (e <= grenze or p - 0.5 <= soll <= q - 0.5):
                    best, wer = e, m
            if wer is not None:
                p, q, mi = laeufe[wer]
                dick = float(np.median(D[-12:])) if n > 4 else q - p
                zu = q - p > 1.9 * dick + 1.5 * abs(steig) + 1  # verschmolzen: Kreuzung oder ein anderes Zeichen
                X.append(x)
                Y.append(soll if zu else mi)
                D.append(dick if zu else q - p)
                sp[3] = blind + 1 if zu else 0
                if not zu:
                    frei.discard(wer)
            bleibt.append(sp)
        for m in frei:
            p, q, mi = laeufe[m]
            bleibt.append([[x], [mi], [q - p], 0])
        aktiv = bleibt
    return fertig + aktiv


def gabeln(t, u):
    """Crescendo- und Decrescendo-Gabeln: zwei gerade, dünne Striche, die an einem Ende zusammenlaufen: (art, x0, x1, y)"""
    G = []
    for X, Y, D, _ in _spuren(t, u):
        if len(X) < 0.8 * u or np.median(D) > 0.32 * u:
            continue
        x, y = np.array(X, float), np.array(Y, float)
        m, c = np.polyfit(x, y, 1)
        if abs(m) > 0.5 or np.sqrt(np.mean((m * x + c - y) ** 2)) > 0.075 * u:
            continue
        G.append([x[0], x[-1], m, c])
    G.sort()
    # Von Taktstrichen, Hälsen und Buchstaben zerschnittene Striche wieder verbinden
    i = 0
    while i < len(G):
        a = G[i]
        j = next((j for j in range(i + 1, len(G)) if 0 <= G[j][0] - a[1] < 1.4 * u and abs(G[j][2] - a[2]) < 0.05 and abs(a[2] * G[j][0] + a[3] - G[j][2] * G[j][0] - G[j][3]) < 0.16 * u), None)
        if j is None:
            i += 1
            continue
        b = G.pop(j)
        m = (b[2] * b[1] + b[3] - a[2] * a[0] - a[3]) / (b[1] - a[0])
        G[i] = [a[0], b[1], m, a[2] * a[0] + a[3] - m * a[0]]
    P = []
    for i, a in enumerate(G):
        for b in G[i + 1 :]:
            x0, x1 = max(a[0], b[0]), min(a[1], b[1])
            if x1 - x0 < max(1.0 * u, 0.62 * max(a[1] - a[0], b[1] - b[0])):
                continue
            o, n = (a, b) if a[2] * x0 + a[3] < b[2] * x0 + b[3] else (b, a)
            l, r = min(a[0], b[0]), max(a[1], b[1])
            if r - l < (1.4 if o[2] < n[2] else 2.1) * u:  # Kurze „>“ sind Akzente
                continue
            wl, wr = n[2] * l + n[3] - o[2] * l - o[3], n[2] * r + n[3] - o[2] * r - o[3]
            eng, weit = min(wl, wr), max(wl, wr)
            if not (-0.35 * u < eng < 0.7 * u and 0.55 * u < weit < 2.9 * u and weit - eng > 0.45 * u):
                continue
            if abs(o[2] + n[2]) > 0.55 * abs(o[2] - n[2]) + 0.02:  # beide laufen etwa gleich schräg
                continue
            P.append((abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(eng), "<" if wl < wr else ">", l, r, (o[2] * (l + r) / 2 + o[3] + n[2] * (l + r) / 2 + n[3]) / 2, id(a), id(b)))
    aus, da = [], set()
    for _, art, l, r, y, a, b in sorted(P):
        if a not in da and b not in da:
            da |= {a, b}
            aus.append((art, float(l), float(r), float(y)))
    return aus


def boegen(t, u):
    """Bögen als (x0, y0, x1, y1, oben). oben: Der Bogen steht über den Noten"""
    b = cv2.morphologyEx(t, cv2.MORPH_CLOSE, np.ones((3, max(3, int(0.25 * u)) | 1), np.uint8))
    T = []
    n, teile, st, _ = cv2.connectedComponentsWithStats(b, connectivity=8)
    for X, Y, D, _ in _spuren(b, u):
        if len(X) < 0.6 * u:
            continue
        xs, mitte, dick = np.array(X), np.array(Y), np.array(D)
        g = np.gradient(cv2.blur(mitte.astype(np.float32)[None], (max(3, int(0.5 * u)) | 1, 1))[0])
        quer = np.cos(np.arctan(g))
        if np.percentile(dick * quer, 80) > 0.55 * u or np.percentile(dick, 80) < max(2, 0.11 * u) or len(X) < 0.75 * (X[-1] - X[0]):
            continue
        T.append([xs, mitte])
    T.sort(key=lambda q: q[0][0])
    # Von Hälsen und Taktstrichen zerschnittene Bögen wieder zusammensetzen
    weiter = True
    while weiter:
        weiter = False
        for i, a in enumerate(T):
            for j in range(i + 1, len(T)):
                b_ = T[j]
                luecke = b_[0][0] - a[0][-1]
                if luecke > 2.2 * u:
                    break
                if luecke < -0.6 * u or len(a[0]) < 0.6 * u or len(b_[0]) < 0.6 * u:
                    continue
                if abs(b_[1][:3].mean() - a[1][-3:].mean()) > max(0.35 * u, 0.7 * abs(luecke)):
                    continue
                X, Y = np.concatenate([a[0], b_[0]]), np.concatenate([a[1], b_[1]])
                fa, fb, f = _bogenform(*a, u), _bogenform(*b_, u), _bogenform(X, Y, u, True)
                if fa and fb and (fa * fb < 0 or abs(f) < 1.25 * max(abs(fa), abs(fb))):  # zwei eigene Bögen nebeneinander
                    continue
                if f:
                    T[i] = [X, Y]
                    T.pop(j)
                    weiter = True
                    break
            if weiter:
                break
    aus = []
    for X, Y in sorted(T, key=lambda q: q[0][0] - q[0][-1]):  # lange zuerst
        f = _bogenform(X, Y, u)
        if not f:
            continue
        w = X[-1] - X[0]
        if w < 5 * u:  # Kleine Bögen stehen für sich. Buchstaben, Zahlen und Pausen haben auch runde Teile
            nr = teile[np.clip(np.rint(Y).astype(int), 0, b.shape[0] - 1), X]
            nr = nr[nr > 0]
            if not len(nr):
                continue
            i = np.bincount(nr).argmax()
            _, _, bw, bh, fl = st[i]
            if (nr == i).mean() > 0.6 and (bw < 1.5 * w and bh > abs(f) * u + abs(Y[-1] - Y[0]) + 0.9 * u):
                continue
        doppelt = False
        for X2, Y2 in aus:
            g = np.intersect1d(X, X2, assume_unique=True)
            if len(g) > 0.5 * len(X) and np.median(np.abs(np.interp(g, X, Y) - np.interp(g, X2, Y2))) < 0.4 * u:
                doppelt = True
                break
        if not doppelt:
            aus.append((X, Y))
    return [(float(X[0]), float(Y[:3].mean()), float(X[-1]), float(Y[-3:].mean()), _bogenform(X, Y, u) < 0) for X, Y in aus]


def _bogenform(X, Y, u, stueck=False):
    """Stich des Bogens in Notenlinienabständen (negativ: nach oben gewölbt), sonst 0. Gerechnet wird entlang der Sehne, so gehen auch steile Bögen"""
    dx, dy = X[-1] - X[0], Y[-3:].mean() - Y[:3].mean()
    w = float(np.hypot(dx, dy))
    if w < 1.1 * u or abs(dy) > 2.2 * dx:
        return 0
    c, s = dx / w, dy / w
    x = ((X - X[0]) * c + (Y - Y[0]) * s) / w
    v = -(X - X[0]) * s + (Y - Y[0]) * c
    if x.max() > 1.25 or x.min() < -0.25:
        return 0
    p = np.polyfit(x, v, 6 if w > 14 * u else 4 if w > 5 * u else 3 if w > 3 * u else 2)
    grenze = (0.12 if stueck else 0.16) * u * (1 + w / (30 * u))
    if np.sqrt(np.mean((np.polyval(p, x) - v) ** 2)) > grenze + 0.03 * abs(v.max() - v.min()):
        return 0
    g = np.linspace(0, 1, 41)
    k = np.polyval(p, g)
    ab = k - (k[0] + (k[-1] - k[0]) * g)  # Abweichung von der Sehne
    i = int(np.abs(ab).argmax())
    stich = ab[i] / u
    if stueck:
        return stich or 1e-6
    if abs(stich) < max(0.14, 0.02 * w / u) or abs(stich) > max(0.75, 0.6 * w / u) or not 5 <= i <= 35:
        return 0
    if (np.sign(ab[3:-3]) != np.sign(ab[i])).mean() > 0.08:
        return 0
    return stich


def woerter(t, u, systeme):
    """Schrift außerhalb der Notenlinien, Buchstaben zu Zeilen verbunden: (x0, y0, x1, y1)"""
    n, _, st, _ = cv2.connectedComponentsWithStats(t, connectivity=8)
    H = t.shape[0]
    innen = np.zeros(t.shape, bool)
    for s in systeme:
        for z in s.staffs:
            X = np.arange(max(0, int(z.min_x)), min(t.shape[1], int(z.max_x)))
            for k in range(len(z.grid[0].y) // 5):
                a, b = _linie(z, 5 * k, X) - 0.1 * u, _linie(z, 5 * k + 4, X) + 0.1 * u
                for i in range(0, len(X), 8):
                    innen[int(max(0, a[i])) : int(min(H, b[i])), X[i] : X[i] + 8] = True
    B = []
    for x, y, w, h, fl in st[1:]:
        if not (0.45 * u < h < 3.4 * u and 0.08 * u < w < 9 * u) or fl < 0.05 * u * u or w > 4.5 * h + u or innen[y + h // 2, x + w // 2]:
            continue
        if fl > 0.85 * w * h and w > 0.8 * u or fl < 0.1 * w * h:  # Balken, Striche, Gabeln
            continue
        B.append([x, y, x + w, y + h])
    B.sort()
    Z = []
    for b in B:
        h, best = b[3] - b[1], None
        for z in Z:
            zh = z["h"]
            if b[0] - z["x1"] > 1.0 * max(zh, h, 0.9 * u) or b[0] < z["x1"] - 0.6 * u:
                continue
            deckt = min(b[3], z["y1"]) - max(b[1], z["y0"])
            if deckt > 0.45 * min(h, zh) and max(h, zh) < 3.2 * min(h, zh):
                if best is None or z["x1"] > best["x1"]:
                    best = z
        if best is None:
            Z.append({"x0": b[0], "x1": b[2], "y0": b[1], "y1": b[3], "h": h, "B": [b]})
        else:
            best["B"].append(b)
            best["x1"] = max(best["x1"], b[2])
            L = best["B"][-4:]
            best["y0"], best["y1"] = min(q[1] for q in L), max(q[3] for q in L)
            best["h"] = float(np.median([q[3] - q[1] for q in best["B"]]))
    aus = []
    for z in Z:
        a = np.array(z["B"])
        if len(a) >= 2 or z["x1"] - z["x0"] > 1.6 * z["h"]:
            x0, y0, x1, y1 = a[:, 0].min(), a[:, 1].min(), a[:, 2].max(), a[:, 3].max()
            if x1 - x0 > 1.2 * u and y1 - y0 < 4.5 * u:
                aus.append((int(x0), int(y0), int(x1), int(y1)))
    return aus


# ---------- Vortragsangaben ----------
# Nur Wörter, die in Noten als Anweisung vorkommen. Liedtext, Namen und Seitenzahlen fallen dadurch heraus.
# Vor dem Gleichheitszeichen steht, wie es gedruckt sein kann, dahinter die Schreibweise in Tagwerk
_WORTE = """cresc. cres.=cresc. crescendo decresc. decrescendo dim. dimin.=dim. diminuendo morendo smorz. smorzando calando perdendosi perdendo mancando estinto
forte piano fortissimo pianissimo mezzoforte sforzando subito=subito sub.=subito forza fuoco brio
rit. ritard.=rit. ritardando riten. ritenuto ritenente rall. rallent.=rall. rallentando allarg. allargando accel. acceler.=accel. accelerando string. stringendo stretto stretta affrettando
tempo giusto rubato libitum piacere mosso moto animato animando agitato agitando ravvivando slentando rilasciando comodo
grave largo larghetto lento lentamente adagio adagietto andante andantino moderato allegretto allegro vivace vivacissimo vivo presto prestissimo maestoso sostenuto sosten.=sostenuto sost.=sostenuto ten.=ten. tenuto tranquillo tranquillamente calmo calmando calmato
dolce dol.=dolce dolciss.=dolcissimo dolcissimo espr. espress.=espr. espres.=espr. espressivo espressione cantabile cantab.=cantabile cantando legato legatiss.=legatissimo legatissimo leggiero leggero leggierm.=leggiero leggiermente legg.=leggiero leggieriss.=leggierissimo leggierissimo staccato stacc.=staccato staccatissimo portato portamento marcato marc.=marcato marcatissimo martellato pesante
spirito espirito=spirito voce sotto mezza anima grazia grazioso tenerezza teneramente giocoso scherzando scherz.=scherzando capriccioso semplice semplicemente delicato delicatiss.=delicatissimo delicatissimo delicatamente risoluto energico energia appassionato passionato passione mesto dolente doloroso lamentoso misterioso brillante marziale religioso parlando recitativo recit.=recitativo lusingando veloce velociss.=velocissimo bravura innocente sonoro sonore simile sim.=simile strepitoso impetuoso furioso feroce tempestoso slancio
corda corde sordino sordini ped. pedale gliss. glissando arpeggio tremolo trem.=trem. loco attacca atacca=attacca
fine coda segno capo swing straight shuffle ballad
langsam langsamer ruhig ruhiger bewegt bewegter lebhaft lebhafter schnell schneller mäßig massig=mäßig gemessen innig zart zarter breit breiter ausdruck ausdrucksvoll leise leiser lauter kräftig zurückhaltend verhallend munter fließend rasch rascher feierlich zeitmaß drängend beschleunigend
lent lentement modéré animé animez retenu retenez cédez cedez=cédez dehors doux expressif mouvement serrez léger pressant ralentir
slowly slower faster moderately quickly freely softly gently expressively feeling lively"""
_FUELL = """a un poco molto assai più piu=più meno sempre al alla allo con senza ma non troppo tanto quasi e ed il la le lo l'istesso istesso stesso come prima sopra dal da del di in tutta tutte tutto una tre ben possibile primo i ii doppio movimento volta canto basso melodia mezzo per
sehr etwas nicht zu mit immer nach und wie ein im erstes noch wieder so
très peu à plus moins presque rien sans en au mouv.=mouvement
with a the not too very more less slow fast time march medium feel to"""
_DYN = {"pppp", "ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "ffff", "sfz", "sffz", "fp", "sf", "fz", "rf", "rfz", "sfp", "sff", "ffz"}
_L = {}
_EXAKT = {"dc": "D.C.", "ds": "D.S.", "dcalfine": "D.C. al Fine", "dsalfine": "D.S. al Fine", "dcalcoda": "D.C. al Coda", "dsalcoda": "D.S. al Coda", "dacapo": "Da Capo", "dacapoalfine": "D.C. al Fine", "dalsegno": "Dal Segno", "dalsegnoalfine": "D.S. al Fine", "tocoda": "To Coda", "md": "m.d.", "mg": "m.g.", "ms": "m.s.", "lh": "l.H.", "rh": "r.H.", "gp": "G.P.", "uc": "una corda", "tc": "tre corde", "tempoi": "Tempo I", "tempol": "Tempo I", "tempo": "", "piano": ""}
_MITDYN = {"piu": "più", "meno": "meno", "sempre": "sempre", "subito": "subito", "sub": "subito", "poco": "poco", "molto": "molto", "ma": "", "e": ""}


def _lexikon():
    if not _L:
        for art, liste in ((1, _WORTE), (0, _FUELL)):
            for w in liste.split():
                a, _, b = w.partition("=")
                _L.setdefault(_kahl(a), (b or a, art))
                if a.endswith(".") and len(a) > 4:
                    _L.setdefault(_kahl(a), (b or a, art))
        for d in _DYN - {"p", "f"}:
            _L.setdefault(d, (d, 2))
        _L["mm"] = ("", 0)
    return _L


def _kahl(t):
    t = t.lower().translate(str.maketrans("àáâäèéêëìíîïòóôöùúûüç", "aaaaeeeeiiiioooouuuuc")).replace("ß", "ss")
    return "".join(c for c in t if "a" <= c <= "z")


def _abstand(a, b, grenze):
    if abs(len(a) - len(b)) > grenze:
        return grenze + 1
    z = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        alt, z[0] = z[0], i
        for j, y in enumerate(b, 1):
            alt, z[j] = z[j], min(z[j] + 1, z[j - 1] + 1, alt + (x != y))
        if min(z) > grenze:
            return grenze + 1
    return z[-1]


def deute(text):
    """Macht aus gelesenen Buchstaben eine Vortragsangabe: „pocorit“ → „poco rit.“. Leer, wenn es keine ist. Zurück: Text, Dynamikzeichen"""
    t = _kahl(text)
    if t in _EXAKT:
        return _EXAKT[t], []
    if t[-1:] in ("f", "p") and t[:-1].rstrip("fp") in _MITDYN and t[len(t.rstrip("fp")) :] in _DYN:  # „più f“, „sempre pp“
        return _MITDYN[t.rstrip("fp")], [t[len(t.rstrip("fp")) :]]
    if not 1 <= len(t) <= 70:
        return "", []
    lex, n = _lexikon(), len(t)
    grenzen, i = {0}, 0
    for w in text.split():
        i += len(_kahl(w))
        grenzen.add(i)
    best = [(-1e9, None)] * (n + 1)
    best[0] = (0.0, None)
    for i in range(n):
        if best[i][0] < -1e8:
            continue
        w0 = best[i][0] - 1.6  # ein Buchstabe, der zu nichts gehört
        if w0 > best[i + 1][0]:
            best[i + 1] = (w0, (i, None))
        for w, (aus, art) in lex.items():
            L = len(w)
            grenze = 0 if L <= 5 else 1 if L <= 9 else 2
            for l in range(max(1, L - min(1, grenze)), L + min(1, grenze) + 1):
                if i + l > n:
                    break
                stueck = t[i : i + l]
                if grenze == 0 and stueck != w:
                    continue
                f = 0 if stueck == w else _abstand(stueck, w, grenze)
                if f and w.startswith("decresc") and stueck[0] != "d":  # „e cresc.“ ist nicht „decresc.“
                    continue
                if f > grenze:
                    continue
                p = best[i][0] + L - 1.9 * f - 0.9 + (0.25 * L if art == 1 else 0) - (0 if i in grenzen else 0.7) - (0 if i + l in grenzen else 0.7) - (1.2 if L <= 2 and not (i in grenzen and i + l in grenzen) else 0)
                if p > best[i + l][0]:
                    best[i + l] = (p, (i, (aus, art)))
    worte, i, lose = [], n, 0
    while i > 0:
        v, w = best[i][1]
        if w is None:
            lose += 1
        elif w[0]:
            worte.insert(0, w)
        i = v
    if sum(a == 1 for _, a in worte) >= 2 and n >= 40 and lose > 0.1 * n:  # Ganze Sätze wie bei der Mondscheinsonate bleiben, wie sie dastehen
        return " ".join(text.split()), []
    if not worte or lose > 0.2 * n or (lose and n - lose < 5):
        return "", []
    dyn = [w for w, a in worte if a == 2]
    if not any(a == 1 for _, a in worte):
        # Nur Füllwörter: Ein paar feste Wendungen gelten trotzdem
        satz = " ".join(w for w, a in worte if a == 0)
        gross = not lose and text[:1].isupper() and len(worte) > 1 and all(len(w) > 2 for w, _ in worte)
        return (satz if satz in ("poco a poco", "più", "meno", "non troppo", "sempre", "molto") else satz[:1].upper() + satz[1:] if gross else ""), dyn
    satz = " ".join(w for w, a in worte if a != 2).replace("tempo i", "Tempo I").strip()
    erster = next((c for c in text if c.isalpha()), "")
    return (satz[:1].upper() + satz[1:] if erster.isupper() else satz), dyn


def tempozahl(text):
    """„♩ = 88“ oder „M.M. =88.“ → 88"""
    import re

    m = re.search(r"[=:]\s*(?:ca?\.?\s*)?(\d{2,3})(?!\d)", text)
    return int(m[1]) if m and 24 <= int(m[1]) <= 300 else 0


def texte(grau, t, u, systeme, lies):
    """Gelesene Wörter einer Seite: (x0, y0, x1, y1, Text). lies(Bild) → (Text, Sicherheit)"""
    aus = []
    for x0, y0, x1, y1 in woerter(t, u, systeme):
        # Breite Zeilen an den Wortlücken teilen, das Netz liest am besten einzelne Wörter
        spalten = np.flatnonzero(t[y0:y1, x0:x1].any(0))
        schnitte, a = [], 0
        for i in np.flatnonzero(np.diff(spalten) > 0.42 * u):
            schnitte.append((spalten[a], spalten[i] + 1))
            a = i + 1
        schnitte.append((spalten[a], spalten[-1] + 1))
        teile = []
        for a, b in schnitte:
            if teile and (b - teile[-1][0] < 2.2 * u or b - a < 0.5 * u):
                teile[-1] = (teile[-1][0], b)
            else:
                teile.append((a, b))
        r, L = int(0.22 * u), []
        for a, b in teile:
            zeilen = np.flatnonzero(t[y0:y1, x0 + a : x0 + b].any(1))
            if not len(zeilen):
                continue
            bild = grau[max(0, y0 + zeilen[0] - r) : y0 + zeilen[-1] + 1 + r, max(0, x0 + a - r) : x0 + b + r]
            w, k = lies(bild)
            if k > 0.45 and w:
                L.append((x0 + a, y0 + zeilen[0], x0 + b, y0 + zeilen[-1] + 1, w, k))
        if L:
            aus.append(L)
    # „M. M. ♩ = 88“: Die Note in der Mitte ist zu groß für einen Buchstaben, die Zahl steht deshalb für sich
    weg = set()
    for i, L in enumerate(aus):
        if len(L) == 1 and L[0][4].strip("().,=").isdigit() and L[0][5] > 0.8 and 30 <= int(L[0][4].strip("().,=")) <= 240:
            z = L[0]
            vor = next((M for M in aus if M is not L and 0 < z[0] - M[-1][2] < 9 * u and abs((M[-1][1] + M[-1][3]) / 2 - (z[1] + z[3]) / 2) < 1.3 * u and (_kahl(M[-1][4]) in ("m", "mm") or deute(" ".join(w[4] for w in M))[0])), None)
            if vor:
                vor.append((*z[:4], "= " + z[4].strip("().,="), z[5]))
                weg.add(i)
    return [L for i, L in enumerate(aus) if i not in weg]
