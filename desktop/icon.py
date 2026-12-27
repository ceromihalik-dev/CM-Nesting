"""Generate CM Nesting's Windows icon using Python 3 (stdlib only)."""
from struct import pack, pack_into
from pathlib import Path

SIZES = (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)


def color(x, y):
    """Sample the nested L shapes in a 64 by 64 symbol grid."""
    dx = max(0, abs(x - 32) - 19)
    dy = max(0, abs(y - 32) - 19)
    if dx * dx + dy * dy > 12 ** 2:
        return None
    # New amber mark shared with the desktop toolbar.
    x, y = x * 34 / 64, y * 34 / 64
    if (6 <= x < 28 and 6 <= y < 28 and (x < 12 or y >= 22)) or (
        15 <= x < 28 and 6 <= y < 19 and (x < 21 or y < 12)
    ) or (24 <= x < 28 and 15 <= y < 19):
        return 28, 32, 37
    return 255, 172, 85


def icon(n, sample=color):
    # Bottom-up 32-bit Windows DIB with alpha and monochrome fallback mask.
    buf = bytearray(pack("<IiiHHIIiiII", 40, n, 2 * n, 1, 32, 0, 4 * n * n, 0, 0, 0, 0))
    stride = 4 * ((n + 31) // 32)
    mask = bytearray(n * stride)
    scale = 64 / n
    samples = 4 if n < 128 else 2
    offsets = [(i + 0.5) / samples for i in range(samples)]
    for row in range(n):
        for x in range(n):
            pixels = [sample((x + u) * scale, (n - 1 - row + v) * scale)
                      for u in offsets for v in offsets]
            visible = [col for col in pixels if col is not None]
            if not visible:
                buf.extend(bytes(4))
                mask[row * stride + x // 8] |= 128 >> (x % 8)
            else:
                r, g, b = [round(sum(chans) / len(visible)) for chans in zip(*visible)]
                a = round(255 * len(visible) / len(pixels))
                buf.extend((b, g, r, a))
    return buf + mask


def generate(target, sample=color):
    images=[icon(n, sample) for n in SIZES]
    header=pack('<HHH',0,1,len(images))
    pos=6+16*len(images)
    for n,img in zip(SIZES,images):
        header+=pack('<BBBBHHII',n%256,n%256,0,0,1,32,len(img),pos)
        pos+=len(img)
    Path(target).write_bytes(header+b''.join(images))


def project_color(x, y):
    """Folded document with a smaller, teal version of the nesting glyph."""
    if not (6 <= x < 58 and 1 <= y < 63) or x-y > 41:
        return None
    if y < 3 or x-y > 38 or x < 8 or x >= 56 or y >= 61:
        return (21, 65, 66)
    if x >= 38 and y < 21:
        return (31, 119, 111) if x < 40 or y >= 19 else (184, 245, 230)
    mark=color((x-8)*64/48, (y-13)*64/48)
    return (16, 49, 56) if mark == (28, 32, 37) else (97, 219, 191)


if __name__ == '__main__':
    generate(Path(__file__).with_name('nest.ico'))
