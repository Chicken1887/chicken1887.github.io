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


def _linie(staff, i, X):
    return np.interp(X, [p.x for p in staff.grid], [p.y[i] for p in staff.grid])


def suche(grau, systeme):
    """Je System eine Liste (art, x0, x1, y, Zeile im System, 0 oben oder 1 unten im Klaviersystem)"""
    einheiten = []  # fünf Linien von oben nach unten
    for si, s in enumerate(systeme):
        for zi, z in enumerate(s.staffs):
            n = len(z.grid[0].y) // 5
            for k in range(n):
                einheiten.append((si, zi, k, k == n - 1, z, k * 5))
    einheiten.sort(key=lambda e: np.median([p.y[e[5]] for p in e[4].grid]))
    aus = [[] for _ in systeme]
    for i, (si, zi, k, letzte, z, o) in enumerate(einheiten):
        u = float(z.average_unit_size)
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
    return aus


def ueberschriften(grau, systeme):
    """Abstand zum System darüber und Buchstaben dazwischen. Daran erkennt die Seite, wo ein neues Stück anfängt"""
    aus, vor = [], 0.0
    for s in systeme:
        u = float(np.median([z.average_unit_size for z in s.staffs]))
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


GRUND = {"G": 4 * 7 + 4, "F": 3 * 7 + 3, "C": 4 * 7}  # Ton auf der Schlüssellinie, als Stufe gezählt


def doppelkreuze(grau, staff, zeichen):
    """Der Notenleser hält Doppelkreuze oft für aufgelöste Noten. Hier wird das kleine x vor dem Notenkopf gesucht"""
    u = float(staff.average_unit_size)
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
                    _, w, _, (px, py) = cv2.minMaxLoc(m)
                    mx, my = a + px + t.shape[1] / 2, o + py + t.shape[0] / 2
                    if w > best:
                        best, ort = float(w), ((x - mx) / u, (my - y) / u)
        if best > 0.76 and -1.2 < ort[0] < 2.8 and abs(ort[1]) < 0.22:
            e.lift = "##"
            ende = next((k for k in alle if k > i), len(zeichen))
            for q in zeichen[i + 1 : ende]:  # gilt bis zum Taktstrich
                if q.pitch == e.pitch and q.position[:5] == e.position[:5] and q.lift == "_":
                    q.lift = "##"
                elif q.pitch == e.pitch and q.lift == "#":
                    break
