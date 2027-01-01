"""Draws the frames of the interface as little landscapes: a height for every pixel, a material, two lights.
The same knots are tied three times: in rope, in gold wire, in thorns. All sizes are for twice the pixel density."""
import numpy as np, sys
from scipy.ndimage import gaussian_filter as blur, distance_transform_edt as edt, map_coordinates
from PIL import Image
OUT = '../src/skin/art/'

def noise(shape, sx, sy, seed):
    """Smooth noise that repeats at its edges."""
    r = np.random.default_rng(seed).standard_normal(shape)
    fy, fx = np.fft.fftfreq(shape[0])[:, None], np.fft.rfftfreq(shape[1])[None]
    f = np.fft.irfft2(np.fft.rfft2(r) * np.exp(-2 * (np.pi ** 2) * ((fx * sx) ** 2 + (fy * sy) ** 2)), shape)
    return f / (f.std() + 1e-9)
def cells(n, count, seed):
    """Distance to the closest border between cells: cracks. Repeats."""
    rng = np.random.default_rng(seed); p = rng.random((count, 2)) * n
    from scipy.spatial import cKDTree
    t = cKDTree(p, boxsize=n); y, x = np.mgrid[0:n, 0:n]
    w = np.stack([noise((n, n), 9, 9, seed + 1), noise((n, n), 9, 9, seed + 2)], -1) * 5
    d, _ = t.query((np.stack([y, x], -1) + w) % n, k=2)
    return d[..., 1] - d[..., 0]

# Two lights for each kind: how it lies there, and how it looks where the lantern (or what comes from inside) falls on it.
LIGHT = dict(
    driftwood=dict(dim=((-.45, -.65, .62), (.60, .70, .80), (.15, .19, .24)), lit=((-.15, -.4, .9), (1.75, 1.18, .66), (.30, .19, .11))),
    wire=dict(dim=((-.45, -.65, .62), (.80, .76, .72), (.20, .20, .23)), lit=((0, -.35, .93), (1.55, 1.3, .95), (.36, .32, .26))),
    thorns=dict(dim=((-.45, -.65, .62), (.62, .52, .52), (.13, .10, .11)), lit=((.1, .6, .75), (1.35, .55, .30), (.30, .09, .05))),
    # Shines by itself, so there is only one picture of it.
    chosen={'': ((-.4, -.65, .65), (1.25, 1.1, .8), (.16, .12, .07))})
class Relief:
    def __init__(s, w, h):
        s.w, s.h = w, h; s.H = np.full((h, w), -1e3); s.alb = np.zeros((h, w, 3)); s.ks = np.zeros((h, w)); s.pw = np.full((h, w), 20.); s.em = np.zeros((h, w, 3))
    def put(s, mask, H, alb, ks=.1, pw=20, em=None, over=True):
        m = mask & ((H > s.H) if over else True)
        s.H[m] = np.broadcast_to(H, s.H.shape)[m]; s.alb[m] = np.broadcast_to(alb, s.alb.shape)[m]
        s.ks[m] = np.broadcast_to(ks, s.H.shape)[m]; s.pw[m] = pw; s.em[m] = 0 if em is None else np.broadcast_to(em, s.em.shape)[m]
    def tube(s, pts, r, kind, base=0, seed=1):
        """pts: x, y, z along a line. r: a number or one for each point."""
        pts = np.asarray(pts, float); d = np.diff(pts[:, :2], axis=0); L = np.r_[0, np.cumsum(np.hypot(*d.T))]
        n = max(4, int(L[-1] / 1.0)); q = np.linspace(0, L[-1], n)
        P = np.stack([np.interp(q, L, pts[:, i]) for i in range(3)], -1); R = np.interp(q, L, np.broadcast_to(r, len(pts)).astype(float))
        T = np.gradient(P[:, :2], axis=0); T /= np.hypot(*T.T)[:, None] + 1e-9
        H = np.full((s.h, s.w), -1e3); U = np.zeros_like(H); V = np.zeros_like(H); RR = np.ones_like(H)
        for (x, y, z), (tx, ty), rr, u in zip(P, T, R, q):
            x0, x1, y0, y1 = int(max(0, x - rr - 1)), int(min(s.w, x + rr + 2)), int(max(0, y - rr - 1)), int(min(s.h, y + rr + 2))
            if x1 <= x0 or y1 <= y0: continue
            yy, xx = np.mgrid[y0:y1, x0:x1]; dx, dy = xx - x, yy - y; dd = dx * dx + dy * dy
            h = np.where(dd < rr * rr, z + np.sqrt(np.maximum(0, rr * rr - dd)), -1e3); sub = np.s_[y0:y1, x0:x1]; m = h > H[sub]
            H[sub] = np.where(m, h, H[sub]); U[sub] = np.where(m, u + dx * tx + dy * ty, U[sub]); V[sub] = np.where(m, (dx * -ty + dy * tx) / rr, V[sub]); RR[sub] = np.where(m, rr, RR[sub])
        m = H > -1e2; KIND[kind](s, m, H + base, U, np.clip(V, -1, 1), RR, seed)
    def render(s, name, shadow=7, scale=1.0, crop=None, q=90):
        a = blur((s.H > -1e2).astype(float), .6); H = np.where(s.H > -1e2, s.H, -4.); Hs = blur(H, .7)
        gy, gx = np.gradient(Hs); N = np.stack([-gx, -gy, np.full_like(gx, 1.15)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True)
        ao = np.clip(1 - np.clip(blur(H, 5) - H, 0, 12) * .075, .25, 1) * np.clip(1 - np.clip(blur(H, 14) - H, 0, 20) * .02, .5, 1)
        for tag, (dirn, light, amb) in LIGHT[name.split('-')[-1]].items():
            L = np.array(dirn); L = L / np.linalg.norm(L); hv = L + [0, 0, 1]; hv /= np.linalg.norm(hv)
            di = np.clip((N * L).sum(-1), 0, 1)[..., None]; sp = (np.clip((N * hv).sum(-1), 0, 1) ** s.pw * s.ks)[..., None]
            c = (s.alb * (np.array(amb) + di * light) + sp * light) * ao[..., None] + s.em * (1 if tag == 'dim' else 1.35)
            c = 1 - np.exp(-c * 1.35); c = np.clip(c, 0, 1) ** (1 / 1.9)
            sh = np.clip(blur(np.roll(a, (shadow // 2 + 1, 2), (0, 1)), shadow) * .85, 0, .8) if shadow else np.zeros_like(a)
            al = a + (1 - a) * sh; rgb = np.where(al[..., None] > 0, c * a[..., None] / np.maximum(al, 1e-4)[..., None], 0)
            glow = s.em.max(-1).max() > 0
            if glow:
                g = np.stack([blur(s.em[..., i], 7) for i in range(3)], -1) * .55; rgb = np.clip(rgb + g, 0, 1); al = np.clip(al + g.max(-1) * .5, 0, 1)
            im = Image.fromarray((np.dstack([rgb, al]) * 255).round().astype('uint8'), 'RGBA')
            if crop: im = im.crop(crop)
            if scale != 1: im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
            im.save(f'{OUT}{name}{tag and "-" + tag}.webp', quality=q, method=6)

# ---- what a tube can be made of ----
def rope(s, m, H, U, V, R, seed):
    a = np.arcsin(V) / np.pi; ph = U / 17 + a * 1.5; k = np.abs(np.cos(np.pi * ph)); fib = noise((s.h, s.w), 1, 1, seed) * .5 + np.sin(U * 1.1 + a * 60) * .5
    h = H + k ** .55 * R * .30 + fib * .16; alb = np.array([.50, .39, .25]) * (.62 + .5 * k[..., None] ** .8) * (1 + .1 * fib[..., None]); s.put(m, h, alb, .05, 8)
def gold(s, m, H, U, V, R, seed):
    a = np.arcsin(V) / np.pi; k = np.abs(np.cos(np.pi * (U / 24 + a * 1.0))); s.put(m, H + k ** .4 * R * .26, np.array([.86, .62, .26]) * (.45 + .6 * k[..., None]), 1.1, 38)
def glowing(s, m, H, U, V, R, seed):
    """Gold wire with light between its strands. A strand every 32, so that 192 repeat without a seam."""
    a = np.arcsin(V) / np.pi; k = np.abs(np.cos(np.pi * (U / 32 + a * 1.1))); fib = np.sin((U / 32 + a * 1.1) * np.pi * 8) * .5 + .5; gap = np.clip(1 - k / .45, 0, 1) ** 1.3
    s.put(m, H + k ** .45 * R * .34 + fib * .25, np.array([.86, .50, .09]) * ((.18 + .9 * k ** 1.3) * (1 - .55 * V ** 4) * (.88 + .2 * fib))[..., None], 1.5, 44, (gap * (1 - V ** 2))[..., None] * [1.5, .55, .05])
def thorn(s, m, H, U, V, R, seed):
    a = np.arcsin(V) / np.pi; k = np.abs(np.cos(np.pi * (U / 31 + a * .8))); g = noise((s.h, s.w), 1.5, 1.5, seed)
    crack = np.clip(1 - k / .16, 0, 1) * np.clip(noise((s.h, s.w), 16, 16, seed + 5) + .5, 0, 1.4); s.put(m, H + k ** .5 * R * .24 + g * .5, np.array([.17, .11, .10]) * (.7 + .5 * k[..., None]) * (1 + .12 * g[..., None]), .38, 16, crack[..., None] * [1.5, .33, .05])
def iron(s, m, H, U, V, R, seed): s.put(m, H + noise((s.h, s.w), 1.4, 1.4, seed) * .22, np.array([.17, .185, .20]), .5, 18)
def brass(s, m, H, U, V, R, seed): s.put(m, H, np.array([.80, .64, .36]), 1., 40)
def horn(s, m, H, U, V, R, seed): s.put(m, H + np.sin(U * .75) * .5, np.array([.15, .10, .09]) * (1 + .25 * np.sin(U * .75))[..., None], .55, 22)
KIND = dict(rope=rope, gold=gold, thorn=thorn, iron=iron, brass=brass, horn=horn, glowing=glowing)

def ring(cx, cy, R, a, n, leads=3, lift=5, turn=0.):
    """A Turk's head: the knot a sailor ties around a post."""
    t = np.linspace(0, 2 * np.pi * leads, 900); r = R + a * np.cos(n * t / leads); z = lift * np.sin((2 if leads == 3 else 1) * n * t / leads)
    return np.stack([cx + r * np.cos(t + turn), cy + r * np.sin(t + turn), z], -1)
def ball(s, cx, cy, r, what, base=0):
    y, x = np.mgrid[0:s.h, 0:s.w]; dx, dy = (x - cx) / r, (y - cy) / r; d2 = dx * dx + dy * dy; m = d2 < 1; z = np.sqrt(np.maximum(0, 1 - d2)); H = base + z * r * .8
    if what == 'glass':
        rim = (1 - z)[..., None] ** 1.5; s.put(m, H, np.array([.05, .20, .19]) * (1 + 2.6 * rim) + np.clip(dx * .6 + dy * .8, 0, 1)[..., None] * [.05, .32, .28], 1.7, 90)
    if what == 'eye':
        d = np.sqrt(d2); iris = d < .56; pupil = (np.abs(dx) < .07 + .0 * dy) & (np.abs(dy) < .46); alb = np.where(iris[..., None], np.array([.86, .66, .25]), np.array([.92, .90, .86])); alb = np.where(pupil[..., None], .02, alb)
        s.put(m, H, alb, .9, 70, np.where((iris & ~pupil)[..., None], np.array([.75, .52, .16]), 0) * (1 - d[..., None] * .9))
    if what == 'coal':
        c = cells(max(s.w, s.h), int((max(s.w, s.h) / 15) ** 2), 5)[:s.h, :s.w]; g = np.clip(1 - c / 4, 0, 1); s.put(m, H - g * 2, np.array([.07, .05, .05]), .4, 18, g[..., None] * [2., .5, .07])
    if what == 'ember': s.put(m, H, np.array([.9, .5, .1]), 1.5, 60, (.35 + .65 * z)[..., None] * [1.7, .95, .28])
    if what == 'nail': s.put(m, H * .8 + noise((s.h, s.w), 1.5, 1.5, 3) * .3, np.array([.16, .17, .18]), .6, 20)

# ---- the board behind the rope ----
def board(s, t, u, thick, theme, H0=0, seed=3, wob=1.0):
    """t: way in from the outer edge. u: way along. Both as arrays."""
    N = 960; ui, ti = np.round(u).astype(int) % N, np.round(t).astype(int) % N
    def f(name, make):
        key = (theme, name, seed)
        if key not in CACHE: CACHE[key] = make()
        return CACHE[key][ti, ui]
    if theme == 'driftwood':
        g = f('g', lambda: noise((N, N), 46, 1.1, seed)); g2 = f('g2', lambda: noise((N, N), 90, 3.2, seed + 1)); edge = f('e', lambda: np.repeat(noise((1, N), 13, 0, seed + 2), N, 0)); chip = f('c', lambda: np.clip(noise((N, N), 26, .8, seed + 3) - 1.6, 0, 2))
        t0 = edge * 1.3 * wob + 2.5; m = (t > t0) & (t < thick); prof = np.clip((t - t0) / 7, 0, 1) ** .5 * np.minimum(1, np.maximum(0, thick - t) / 5) ** .5
        s.put(m, H0 + prof * 9 + g * .75 + g2 * .5 - chip * 3, np.array([.33, .305, .265]) * (1 + .16 * g2[..., None] + .10 * g[..., None]) * (1 - .3 * np.minimum(1, chip))[..., None], .06, 10)
    if theme == 'wire':
        v = f('v', lambda: noise((N, N), 20, 7, seed)); m = (t > 3) & (t < thick); flute = np.abs(np.sin(np.pi * np.clip((t - 3) / (thick - 3), 0, 1) * 3)) ** .6
        s.put(m, H0 + 3 + flute * 6, np.array([.80, .79, .80]) * (1 + .035 * v[..., None]) * (1 - .1 * (np.abs(v) < .05))[..., None], .35, 30)
    if theme == 'thorns':
        c = f('c', lambda: cells(N, 1500, seed)); g = f('g', lambda: noise((N, N), 2, 2, seed)); edge = f('e', lambda: np.repeat(noise((1, N), 6, 0, seed + 2), N, 0)); hot = f('h', lambda: noise((N, N), 22, 22, seed + 4)); t0 = edge * 3 * wob + 5
        m = (t > t0) & (t < thick); prof = np.clip((t - t0) / 5, 0, 1) ** .5; crack = np.clip(1 - c / 2.6, 0, 1); s.put(m, H0 + prof * 8 + g * .5 + np.minimum(c, 6) * .5 - crack * 3, np.array([.105, .085, .085]) * (1 + .15 * g[..., None]), .3, 14, (crack * np.clip(hot * .8 + .75, .12, 1.5))[..., None] * [1.45, .30, .045])
CACHE = {}
def sides(n):
    """For a square picture: the way in from the closest side, and the way along that side."""
    y, x = np.mgrid[0:n, 0:n].astype(float); d = np.stack([y, n - 1 - x, n - 1 - y, x]); k = d.argmin(0); return d.min(0), np.choose(k, [x, y, x, y]) + np.choose(k, [0, 170, 330, 610]) * 0, k
ROPE = dict(driftwood='rope', wire='gold', thorns='thorn'); HEART = dict(driftwood='glass', wire='eye', thorns='coal'); BEAD = dict(driftwood='iron', wire='brass', thorns='iron')

def loop(n, inset, r):  # a square line with round corners
    a, b, c = inset, n - 1 - inset, r; q = np.linspace(0, np.pi / 2, 14); P = []
    for cx, cy, s0 in ((b - c, a + c, -np.pi / 2), (b - c, b - c, 0), (a + c, b - c, np.pi / 2), (a + c, a + c, np.pi)): P += [(cx + c * np.cos(s0 + t), cy + c * np.sin(s0 + t), 0) for t in q]
    return np.array(P + P[:1])

def spikes(s, n, pad, theme, corner, small=False):
    y, x = np.mgrid[0:s.h, 0:s.w].astype(float)
    if theme == 'wire':  # blades of light, all alike
        for k in range(4):
            along, out = (x, y) if k % 2 == 0 else (y, x); far = (n - 1 - out) if k in (1, 2) else out; t = far - pad; step = 24 if small else 40; ph = ((along + step / 2) % step) - step / 2; which = np.floor((along + step / 2) / step) % 2; ln = np.where(which == 0, pad * .95, pad * .55)
            half = 4.2 * np.clip((t + ln) / ln, 0, 1); m = (t < 6) & (np.abs(ph) < half) & (along > corner) & (along < n - corner); s.put(m, 5 - np.abs(ph) * 1.4, np.array([.86, .72, .42]), 1., 40)
    if theme == 'thorns':
        rng = np.random.default_rng(8); step = 40 if small else 60
        for k in range(4):
            for i, a in enumerate(np.arange(corner + step / 2, n - corner, step)):
                j = (i * step) % 480 // step; ln = pad * (.55 + .4 * ((j * 37) % 7) / 6); lean = ((j * 53) % 9 - 4) * (1.6 if small else 3); q = np.linspace(0, 1, 12); al, ou = a + lean * q ** 2, pad + 8 - q * (ln + 8)
                if k in (1, 2): ou = n - 1 - ou
                s.tube(np.stack([al, ou, 2 + 0 * q] if k % 2 == 0 else [ou, al, 2 + 0 * q], -1), (4.5 if small else 7) * (1 - q) ** .7 + .6, 'horn')

def frame_big(theme):
    """960 with corners of 240; the frame begins 44 inside, so that rays and thorns have room."""
    n, pad = 960, 44; s = Relief(n, n); t, u, k = sides(n); t = t - pad
    board(s, t, u, 40, theme, 0); q = loop(n, pad + 50, 10); s.tube(q, 9.5, ROPE[theme], base=2); s.tube(loop(n, pad + 64, 6), 3, BEAD[theme], base=1)
    spikes(s, n, pad, theme, 190)
    for cx in (pad + 52, n - 1 - pad - 52):
        for cy in (pad + 52, n - 1 - pad - 52):
            if theme == 'wire':
                y, x = np.mgrid[0:n, 0:n]; dx, dy = x - cx, y - cy; r = np.hypot(dx, dy); an = np.arctan2(dy, dx); st = 2 * np.pi / 24; ph = ((an + st / 2) % st - st / 2) * r; which = np.round(an / st) % 2; ln = np.where(which == 0, 96, 78); m = (r > 40) & (r < ln) & (np.abs(ph) < 5 * np.clip((ln - r) / 40, 0, 1)); s.put(m, 9 - np.abs(ph) * 1.2, np.array([.88, .74, .44]), 1., 40)
            if theme == 'thorns':
                sx, sy = np.sign(cx - n / 2), np.sign(cy - n / 2); q = np.linspace(0, 1, 40)
                for f in (0, 1):
                    a0 = np.arctan2(sy, sx) + (1 if f else -1) * (1.15 - .95 * q); rr = 48 + 52 * q; s.tube(np.stack([cx + rr * np.cos(a0), cy + rr * np.sin(a0), 6 + 0 * q], -1), 12 * (1 - q) ** .75 + .8, 'horn', base=4)
            s.tube(ring(cx, cy, 45, 17, 7 if theme != 'thorns' else 7), 9.5, ROPE[theme], base=15); ball(s, cx, cy, 23, HEART[theme], 10)
    s.render(f'big-{theme}', 9)

def frame_small(theme):
    """384 with corners of 96; the frame begins 16 inside."""
    n, pad = 384, 16; s = Relief(n, n); t, u, k = sides(n); t = t - pad; board(s, t, u, 14, theme, 0, 5, .7); s.tube(loop(n, pad + 18, 6), 5.4, ROPE[theme], base=2)
    spikes(s, n, pad, theme, 70, True)
    for cx in (pad + 17, n - 1 - pad - 17):
        for cy in (pad + 17, n - 1 - pad - 17): s.tube(ring(cx, cy, 15, 6.5, 5), 5., ROPE[theme], base=9); ball(s, cx, cy, 7, HEART[theme], 8)
    s.render(f'small-{theme}', 5)

def chosen():
    """The golden rope around whoever is selected, the same in every look: 384 with corners of 96. The middle of the rope lies 40 inside."""
    n, at = 384, 40; s = Relief(n, n); s.tube(loop(n, at, 14), 13, 'glowing')
    for cx in (at + 4, n - 1 - at - 4):
        for cy in (at + 4, n - 1 - at - 4): s.tube(ring(cx, cy, 17, 6.5, 5), 5.6, 'glowing', base=10); ball(s, cx, cy, 9, 'ember', 12)
    s.render('chosen', 7)

def plank(theme):
    """A board to press: 480 x 120, ends of 60, with a rope around each end."""
    w, h = 480, 120; s = Relief(w, h); y, x = np.mgrid[0:h, 0:w].astype(float); t = np.minimum(np.minimum(y - 10, h - 11 - y), np.minimum(x - 8, w - 9 - x)); u = x + 200
    N = 960; ty = y; board(s, np.where(t < 12, t, ty), u, 200, theme, 0, 7, .5) if theme != 'wire' else s.put(t > 0, 3 + np.minimum(1, t / 8) ** .5 * 7, np.array([.62, .61, .64]) * (1 + .04 * noise((h, w), 30, 5, 2)[..., None]), .3, 30)
    if theme != 'wire': s.H[(t <= 1.5)] = -1e3
    if theme != 'wire': s.H += np.minimum(0, (np.minimum(1, np.maximum(0, t) / 7) ** .5 - 1) * 8)
    for x0 in (26, 38, w - 27, w - 39): q = np.linspace(-1, 1, 40); s.tube(np.stack([x0 + 0 * q, h / 2 + q * 50, 8 - 9 * np.abs(q) ** 6], -1), 5.8, ROPE[theme], base=6)
    s.render(f'plank-{theme}', 4)

def slot(theme):
    n = 160; s = Relief(n, n); t, u, k = sides(n); board(s, t - 3, u, 15, theme, 0, 9, .5); m = t >= 16; y, x = np.mgrid[0:n, 0:n]
    c = {'driftwood': [.012, .021, .023], 'wire': [.022, .021, .028], 'thorns': [.028, .011, .009]}[theme]; s.put(m, -6 + 0 * t, np.array(c) * (1 + .12 * noise((n, n), 2, 2, 4)[..., None]), .02, 8); s.tube(loop(n, 17, 5), 2.2, BEAD[theme], base=1); s.render(f'slot-{theme}', 0)

def wheel(theme):
    n = 1100; s = Relief(n, n); c = n / 2 - .5; y, x = np.mgrid[0:n, 0:n].astype(float); dx, dy = x - c, y - c; r = np.hypot(dx, dy); an = np.arctan2(dy, dx); u = an / (2 * np.pi) * 960 * 3
    disc = {'driftwood': [.012, .023, .025], 'wire': [.024, .022, .030], 'thorns': [.028, .012, .010]}[theme]; s.put(r < 480, -7 + 0 * r, np.array(disc) * (1 + .1 * noise((n, n), 3, 3, 6)[..., None]), .02, 8)
    board(s, 500 - r, u, 40, theme, 0, 3); board(s, np.where(r < 200, r - 164, 999), u / 2, 32, theme, 0, 4) 
    for R, w in ((452, 9), (208, 7)): q = np.linspace(0, 2 * np.pi, 400); s.tube(np.stack([c + R * np.cos(q), c + R * np.sin(q), 0 * q], -1), w, ROPE[theme], base=3)
    for i in range(8):
        a = (i + .5) * np.pi / 4; q = np.linspace(214, 444, 40); s.tube(np.stack([c + q * np.cos(a), c + q * np.sin(a), 0 * q], -1), 3.4, BEAD[theme], base=-3); ex, ey = c + 478 * np.cos(a), c + 478 * np.sin(a); s.tube(ring(ex, ey, 21, 8.5, 5), 6.2, ROPE[theme], base=13); ball(s, ex, ey, 9, HEART[theme], 11)
        if theme == 'thorns': q = np.linspace(0, 1, 20); aa = a + np.pi / 8 + .06 * q ** 2; rr = 494 + 46 * q; s.tube(np.stack([c + rr * np.cos(aa), c + rr * np.sin(aa), 0 * q + 3], -1), 12 * (1 - q) ** .7 + .7, 'horn')
    if theme == 'wire':
        st = 2 * np.pi / 96; ph = ((an + st / 2) % st - st / 2) * r; wh = np.round(an / st) % 4; ln = np.where(wh == 0, 546, np.where(wh == 2, 530, 518)); m = (r > 496) & (r < ln) & (np.abs(ph) < 6 * np.clip((ln - r) / 34, 0, 1)); s.put(m, 5 - np.abs(ph), np.array([.88, .74, .44]), 1., 40)
    s.render(f'wheel-{theme}', 10, .8)

def rule(theme):
    w, h = 960, 72; s = Relief(w, h); q = np.linspace(0, 1, 60); c = w / 2; taper = lambda q: 5.2 * np.clip(q * 5, .12, 1)
    s.tube(np.stack([14 + q * (c - 70), h / 2 + 0 * q, 0 * q], -1), taper(q), ROPE[theme]); s.tube(np.stack([w - 14 - q * (c - 70), h / 2 + 0 * q, 0 * q], -1), taper(q), ROPE[theme])
    s.tube(ring(c, h / 2, 21, 8, 5), 6, ROPE[theme], base=8); ball(s, c, h / 2, 9.5, HEART[theme], 6)
    for sx in (-1, 1): s.tube(ring(c + sx * 62, h / 2, 10, 4.5, 5), 3.8, ROPE[theme], base=6)
    s.render(f'rule-{theme}', 4)

def cloth():
    n = 512; y, x = np.mgrid[0:n, 0:n]; v = (np.sin(x * 2 * np.pi / 4) * np.where((y // 2) % 2, 1, -1)) * .5; st = noise((n, n), 60, .8, 1) * .5 + noise((n, n), .8, 60, 2) * .5; big = noise((n, n), 60, 60, 3)
    for name, c, f in (('driftwood', (17, 33, 35), lambda: v * .5 + st * 1.1 + big * 1.6), ('wire', (27, 26, 33), lambda: st * .5 + big * 1.4), ('thorns', (27, 14, 13), lambda: noise((n, n), 2, 2, 5) * .9 + big * 2.2)):
        k = f()[..., None]; im = np.array(c) + k * np.array(c) * .055
        if name == 'thorns': cr = np.clip(1 - cells(n, 60, 11) / 1.6, 0, 1)[..., None] * np.clip(noise((n, n), 50, 50, 12)[..., None], 0, 1.5); im = im + cr * [34, 9, 2]
        Image.fromarray(np.clip(im, 0, 255).astype('uint8')).save(f'{OUT}cloth-{name}.webp', quality=82, method=6)

if __name__ == '__main__':
    what = sys.argv[1:] or ['frame_big', 'frame_small', 'plank', 'slot', 'wheel', 'rule', 'chosen']
    for w in what:
        name, _, th = w.partition(':')
        if name in ('cloth', 'chosen'): globals()[name](); continue
        for theme in ([th] if th else ['driftwood', 'wire', 'thorns']): globals()[name](theme)
