"""Generate the board material maps locally with NumPy and Pillow.

The baked textures are seamless in both axes. Lighting and frame shadows are
applied separately in CSS, so the room light never tiles with the material.
"""
from pathlib import Path
import numpy as np
from PIL import Image

PUBLIC = Path(__file__).resolve().parent.parent / 'public'


class Material:
    def __init__(self, seed, w, h):
        self.w, self.h = w, h
        self.rng = np.random.default_rng(seed)
        self.y, self.x = np.indices((h, w), dtype='f')

    def noise(self, sx=1, sy=None, x=None, y=None):
        """Interpolate periodic, normally distributed samples using a cubic fade."""
        rows, cols = round(self.h / (sy or sx)), round(self.w / sx)
        g = self.rng.standard_normal((rows, cols), dtype=np.float32)
        if x is y is None and sx == 1 and not sy:
            return g

        def axis(t, size, count):
            q = t * (count / size)
            k = np.floor(q)
            f = q - k
            ind = k.astype('i') % count
            return ind, (ind + 1) % count, f * f * (3 - f * 2)

        l, r, u = axis(self.x[:1] if x is None else x, self.w, cols)
        t, b, v = axis(self.y[:, :1] if y is None else y, self.h, rows)
        return (g[t, l] * (1 - u) + g[t, r] * u) * (1 - v) + (g[b, l] * (1 - u) + g[b, r] * u) * v

    def bake(self, name, red, green, blue, quality):
        colors = np.stack((red, green, blue), axis=-1).clip(0, 255)
        image = Image.fromarray(colors.astype(np.uint8))
        image.save(PUBLIC / (name + '.webp'), quality=quality, method=5)


def periodic(t, period):
    return (t + period * .5) % period - period * .5


def walnut():
    """Flat-sawn veneer, with ink-dark pores along the annual growth bands."""
    m = Material(98142, 2048, 1216)
    x, y, n = m.x, m.y, m.noise
    displacement = n(295, 172) * 16 + n(142, 96) * 6 + n(56, 38) * 1.7 + n(12, 9) * .43
    displacement += n(5) * .18 + n() * .12
    # Local flow around an oval branch end, with a small resin-filled centre.
    knot = np.zeros_like(x)
    for cx, cy, rx, ry in [(472, 768, 83, 31), (1647, 327, 53, 22), (1864, 1060, 42, 15)]:
        dx = periodic(x - cx, m.w) / rx
        dy = (periodic(y - cy, m.h) + n(42, 19) * 1.6 + n(5, 2) * .4) / ry
        r = np.hypot(dx, dy)
        displacement -= ry * dy * np.exp(-.33 * r * r) * .92
        knot += (np.cos(17 * r) * 7 - 8) * np.exp(-1.3 * r * r) - 24 * np.exp(-12 * r * r)

    v = y + displacement
    # Vary the cut depth slowly, yielding the tapered arches of flat-sawn walnut.
    phase = y * 0
    tone = y * 0
    seam = y * 0
    for a, b, l, center, wave, depth in [
        (0, 214, 0, 110, .35, 65), (214, 475, 9, 196, 1.68, 49),
        (475, 655, -4, 560, .67, 89), (655, 915, 4, 720, 4.7, 104),
        (915, 1216, -2, 1087, 2.8, 63),
    ]:
        here = (y >= a) & (y < b)
        theta = x * (np.pi * 2 / m.w) + wave
        d = depth + 23 * np.cos(theta) + 7.3 * np.cos(3 * theta + 3.3)
        ring = np.hypot(v - center, d)
        phase[here] = ring[here] * (np.pi / 5.7) + a
        tone[here] = l
        seam[y == a] = -26
        seam[y == a + 1] = 8

    phase += n(70, 30, y=v) * .55 + n(8, 4, y=v) * .16
    bands = 3.6 * np.sin(phase) - 9.5 * (.5 + .5 * np.cos(phase)) ** 6
    bands += n(310, 21, y=v) * 6 + n(234, 7.4, y=v) * 4 + n(101, 3, y=v) * 5
    pores = n(9, 1, y=v) * .85 + n(25, 1.25, y=v) * .65
    pores += n(2, 1) * .32 + np.cos(phase + .9) * .31
    pores = pores * 3.9 - 18 * np.maximum(0, -pores - 1.2)
    l = 102 + bands + pores + n() * 4.6 + n(65, 1, y=v) * 3 + tone + knot + seam
    stain = n(187, 64) * 2.2 + n(63, 5, y=v) * 1.3
    m.bake('walnut', l + stain, l * .705 - 6 - stain, l * .525 - 11 - stain, 89)


def chalk():
    """Fine ground slate with irregular wiped chalk and isolated dust specks."""
    m = Material(21238, 1536, 1088)
    x, y, n = m.x, m.y, m.noise
    r = m.rng
    dust = n(178) * 2.9 + n(50) * 1.35 + n(14) * .98 + n(4) * 1.3
    # The wiper leaves streaks along the direction of travel. Individual fibres
    # and the angle, length and pressure of each pass are different.
    for _ in range(31):
        cx, cy = r.random(2) * [m.w, m.h]
        length, width = r.uniform(128, 406), r.uniform(25, 85)
        ang = r.uniform(-.6, .6)
        a = periodic(x - cx, m.w)
        b = periodic(y - cy, m.h)
        along = (a * np.cos(ang) + b * np.sin(ang)) / length
        across = (b * np.cos(ang) - a * np.sin(ang)) + r.uniform(-84, 84) * along ** 2
        mask = np.maximum(0, 1 - along ** 2) ** .85 * np.clip((width - abs(across)) * .25, 0, 1)
        fibres = r.normal(0, 1, 300).astype('f')
        ridges = fibres[across.astype('i') % 300] + fibres[(across * .37).astype('i') % 300] * 1.6
        dust += (r.uniform(-3.1, 4.8) + ridges * .81) * mask
    specks = np.maximum(n() - 2.3, 0) * 43
    l = 39 + dust + n() * 5.1 + n(2) * 1.2 + specks
    m.bake('slate', l * .95, l + 9, l + 8, 86)


def cork():
    """Compressed cork bark. Warped, closely packed grains with chipped edges."""
    m = Material(416603, 896, 896)
    x, y, n = m.x, m.y, m.noise
    r = m.rng
    u = x + .95 * n(7) + .47 * n(2) + .29 * n()
    v = y + 1.3 * n(6) + .56 * n(2) + .31 * n()
    z = np.zeros_like(x)
    dye = z.copy()
    pores = z.copy()
    for size, amount in [(7.5, 1), (3.4, .46)]:
        count = int(m.w / size)
        dx, dy = r.random((2, count, count), dtype='f')
        X, Y = u / m.w * count, v / m.h * count
        I, J = np.floor(X).astype('i'), np.floor(Y).astype('i')
        nearest, edge = np.full_like(z, 10), np.full_like(z, 10)
        patch = np.zeros_like(I)
        for a in range(-1, 2):
            for b in range(-1, 2):
                A, B = (I + a) % count, (J + b) % count
                d = ((I + a) + dx[B, A] - X) ** 2 + ((J + b) + dy[B, A] - Y) ** 2
                patch = np.where(d < nearest, B * count + A, patch)
                edge = np.minimum(edge, np.maximum(d, nearest))
                nearest = np.minimum(nearest, d)
        shade = r.standard_normal(count * count, dtype='f')[patch]
        z += amount * (shade * 16 - np.maximum(-shade - 1.1, 0) * 26)
        dye += amount * r.standard_normal(count * count, dtype='f')[patch]
        pores -= amount * np.exp((nearest - edge) * 15) * 16
    # Directional chip highlights, punctures, and broken pore walls.
    z += .32 * (np.roll(z, -1, 0) - np.roll(z, 1, 0))
    holes = np.maximum(n(1.6) - 1.36, 0) * 53
    l = 170 + z + pores + n() * 16 + n(2) * 9 + n(13) * 4.2 + n(67) * 2.8 - holes
    m.bake('cork', l + dye * 3, .84 * l - 24 - dye * 4, .72 * l - 49 - dye * 6, 92)


def wire():
    """One raised steel loop over a punched sheet, repeated along the spine."""
    y, x = np.indices((152, 192), dtype='f') / 4
    pixels = np.zeros((*x.shape, 4), dtype='f')

    def over(rgb, alpha):
        a = np.clip(alpha[..., None], 0, 1)
        pixels[:, :, :3] = rgb * a + (1 - a) * pixels[:, :, :3]
        pixels[:, :, 3:] = a + (1 - a) * pixels[:, :, 3:]

    def disc(cx, cy, radius):
        return np.clip((radius - np.hypot(x - cx, y - cy)) * 4, 0, 1)

    over([255, 255, 250], disc(30, 21.8, 6.4))
    over([115, 92, 67], disc(30, 21, 6.5))
    over([37, 30, 25], disc(30, 20.6, 6.3))
    over([17, 11, 8], disc(30, 19.2, 5.5))

    t = np.clip((x - 1.5) / 28.5, 0, 1)
    arc = np.sqrt(np.maximum(0, 1 - (2 * t - 1) ** 2))
    v = y - (16.8 + t * 5 - arc * 3.1)
    offset = x - (t * 28.5 + 1.5)
    shadow = offset ** 2 + (v - (2.4 + 2.4 * arc)) ** 2
    over([42, 25, 16], .52 * np.exp(-shadow / 22))
    over([34, 18, 9], .83 * np.exp(-((v - 1.8) ** 2 + offset ** 2) / 11))
    radius = 2.07 + arc * .34
    side = v / radius
    glint = np.exp(-((side + .37) / .24) ** 2)
    edge = np.exp(-((side - .64) / .19) ** 2)
    reflection = 1 + .21 * np.cos(t * 11) + .08 * np.sin(t * 23)
    brightness = (46 - side * 15 + glint * 186 + edge * 79) * reflection * (.44 + .56 * arc)
    metal = brightness[..., None] * np.array([1, .953, .815])
    over(metal, (radius - np.hypot(v, offset)) * 4)
    pixels[:, :, :3] /= np.maximum(.001, pixels[:, :, 3:])
    pixels[:, :, 3] *= 255
    Image.fromarray(pixels.clip(0, 255).astype('uint8')).save(PUBLIC / 'spiral.webp', quality=96)


if __name__ == '__main__':
    walnut()
    chalk()
    cork()
    wire()
