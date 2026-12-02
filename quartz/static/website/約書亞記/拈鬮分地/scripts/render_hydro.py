"""Draw companion hydrography checks on the same Web Mercator terrain."""

from math import ceil, cos, floor, radians, sin

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from build_elevation import BOUNDS, SITE, WORLD_M, mercator_pixel
from hydro_terrain import read_raster

VIEWS = {
    "overview": ("overview", BOUNDS, 1850, "Hydrography | 29.8 to 34.8 N"),
    "jordan": ("jordan", (35.377, 31.737, 35.813, 33.135), 2280, "Jordan Valley"),
    "kanah": ("kanah", (34.751, 32.045, 35.267, 32.204), 1650, "Wadi Qana / Yarkon"),
    "arnon": ("arnon", (35.516, 31.330, 35.934, 31.545), 1550, "Wadi Mujib"),
}
COLOUR = {"water": "#c5dce7", "shore": "#245573", "river": "#015a82", "review": "#a94d09"}


def relief(window, bounds, long_edge):
    dem, zoom, box = read_raster(window)
    west, south, east, north = bounds
    x0, y0 = mercator_pixel(west, north, zoom)
    x1, y1 = mercator_pixel(east, south, zoom)
    x0, y0, x1, y1 = max(floor(x0), box[0]), max(floor(y0), box[1]), min(ceil(x1), box[2]), min(ceil(y1), box[3])
    cropped = dem[y0 - box[1]:y1 - box[1], x0 - box[0]:x1 - box[0]]
    metres = WORLD_M / (256 * 2**zoom) * cos(radians((south + north) / 2))
    y, x = np.gradient(cropped, metres)
    azimuth, altitude = radians(315), radians(45)
    gx, gy = x * 1.9, y * 1.9
    shading = (sin(altitude) + cos(altitude) * (-gx * sin(azimuth) + gy * cos(azimuth))) / np.sqrt(1 + gx**2 + gy**2)
    light = (0.66 + np.clip(shading, 0, 1) * 0.43)[..., None]
    height = np.clip((cropped + 400) / 2350, 0, 1)[..., None]
    low, high = np.array([237, 224, 196]), np.array([205, 206, 182])
    rgb = np.clip((low * (1 - height) + high * height) * light, 0, 255).astype(np.uint8)
    factor = long_edge / max(cropped.shape)
    size = (round(cropped.shape[1] * factor), round(cropped.shape[0] * factor))
    image = Image.fromarray(rgb).resize(size, Image.Resampling.LANCZOS)

    def pixel(point):
        x, y = mercator_pixel(*point, zoom)
        return (float((x - x0) * size[0] / (x1 - x0)), float((y - y0) * size[1] / (y1 - y0)))

    return image, pixel


def dashed(draw, path, *, fill, width, on=7, off=6):
    distance = 0.0
    for a, b in zip(path, path[1:]):
        length = float(np.hypot(b[0] - a[0], b[1] - a[1]))
        position = 0.0
        while position < length:
            phase = distance % (on + off)
            visible = phase < on
            step = min((on if visible else on + off) - phase, length - position)
            # Stabilize the dash phase at floating-point boundaries.
            if step < 1e-8:
                distance += 1e-8
                continue
            if visible:
                points = [tuple(a[i] + (b[i] - a[i]) * t / length for i in range(2))
                          for t in (position, position + step)]
                draw.line(points, fill=fill, width=width)
            position += step
            distance += step


def render(waters, coast, traces, names, diagnostics=False):
    folder = SITE / "tools/out/P2A"
    folder.mkdir(parents=True, exist_ok=True)
    for key, (window, bounds, long_edge, title) in VIEWS.items():
        image, pixel = relief(window, bounds, long_edge)
        draw = ImageDraw.Draw(image)
        for rings in waters.values():
            for ring in rings:
                draw.polygon([pixel(p) for p in ring], fill=COLOUR["water"])
        for ring in (coast, *waters["galilee"], *waters["dead-sea"]):
            draw.line([pixel(p) for p in ring], fill=COLOUR["shore"], width=2)
        for reach in traces:
            raw = reach["coordinates"]
            path = [pixel(p) for p in raw]
            if reach["confidence"] == "low":
                dashed(draw, path, fill=COLOUR["review"], width=3)
            else:
                draw.line(path, fill="#e8f3f8", width=6, joint="curve")
                draw.line(path, fill=COLOUR["river"], width=3, joint="curve")
        font = ImageFont.load_default(size=21)
        small = ImageFont.load_default(size=15)
        margin = 18
        draw.rounded_rectangle((margin, margin, margin + 450, margin + 79),
                               radius=8, fill="#f4f0e3", outline="#8b805f")
        draw.text((margin + 13, margin + 9), title, font=font, fill="#172e39")
        for x, label, colour in ((13, "River / valley", COLOUR["river"]),
                                 (144, "Lower confidence", COLOUR["review"]),
                                 (315, "Shore", COLOUR["shore"])):
            example = [(margin + x, margin + 53), (margin + x + 24, margin + 53)]
            if colour == COLOUR["review"]:
                dashed(draw, example, fill=colour, width=3, on=4, off=3)
            else:
                draw.line(example, fill=colour, width=3)
            draw.text((margin + x + 29, margin + 44), label, font=small, fill="#233e50")
        if not diagnostics:
            for feature, point, offset in names.get(key, []):
                x, y = pixel(point)
                draw.text((x + offset[0], y + offset[1]), feature, fill="#092e48",
                          font=small, stroke_width=2, stroke_fill="#f4f0e3")
        prefix = "draft-" if diagnostics else "hydro-"
        image.save(folder / f"{prefix}{key}.png", optimize=True)
