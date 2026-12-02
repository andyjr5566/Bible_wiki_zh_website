"""Render relief plates from geometry-v1, respecting boundary gaps and fill bridges."""

import json
import os
from argparse import ArgumentParser
from math import ceil, floor
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFont

from build_elevation import BOUNDS, SITE
from render_hydro import dashed, relief


VIEWS = {
    "overview": ("全區", BOUNDS, None),
    "transjordan": ("約但河東", (35.30, 31.25, 36.14, 33.52), ("reuben", "gad", "manasseh-east")),
    "judah": ("猶大", (33.65, 30.48, 35.72, 32.02), ("judah",)),
    "joseph": ("約瑟家", (34.46, 31.75, 35.68, 32.73), ("ephraim", "manasseh-west")),
    "benjamin": ("便雅憫", (34.98, 31.67, 35.72, 32.02), ("benjamin",)),
    "galilee": ("加利利四支派", (34.88, 32.32, 35.85, 33.67), ("asher", "zebulun", "issachar", "naphtali")),
    "manasseh": ("河東與河西瑪拿西", (34.69, 31.92, 36.26, 33.17), ("manasseh-west", "manasseh-east")),
}
COLOURS = {
    "reuben": "#c98138", "gad": "#9862aa", "manasseh-east": "#754888", "judah": "#bd6943",
    "ephraim": "#8e9c42", "manasseh-west": "#b47d36", "benjamin": "#42679b", "simeon": "#a66148",
    "zebulun": "#bd8a2d", "issachar": "#ad656a", "asher": "#728f45", "naphtali": "#6e67a9", "dan": "#577f7f",
}
WATER = "#c4dfe8"
HYDRO = "#216c8c"
INK = "#422e2f"
PAPER = "#f6f0df"


def font(size, bold=False):
    directory = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
    return ImageFont.truetype(str(directory / ("msjhbd.ttc" if bold else "msjh.ttc")), size)


def label(draw, point, text, size, fill=INK, bold=False):
    draw.text(point, text, font=font(size, bold), fill=fill, anchor="mm",
              stroke_width=2, stroke_fill=PAPER)


def polygon_mask(size, polygons, pixel, opacity=148):
    mask = Image.new("L", size)
    draw = ImageDraw.Draw(mask)
    for polygon in polygons:
        draw.polygon([pixel(p) for p in polygon[0]], fill=opacity)
        for hole in polygon[1:]:
            draw.polygon([pixel(p) for p in hole], fill=0)
    return mask


def halo_mask(size, halo, pixel):
    width, height = size
    alpha = np.zeros((height, width), dtype=np.uint8)
    radius = halo["radiusM"]
    for lon, lat in halo["centers"]:
        x, y = pixel((lon, lat))
        rx = abs(pixel((lon + radius / 94400, lat))[0] - x)
        ry = abs(pixel((lon, lat + radius / 111320))[1] - y)
        x0, x1 = max(0, floor(x - rx)), min(width, ceil(x + rx))
        y0, y1 = max(0, floor(y - ry)), min(height, ceil(y + ry))
        if x0 >= x1 or y0 >= y1:
            continue
        yy, xx = np.ogrid[y0:y1, x0:x1]
        strength = np.maximum(0, 1 - np.hypot((xx - x) / rx, (yy - y) / ry))
        window = alpha[y0:y1, x0:x1]
        np.maximum(window, (199 * strength**2).astype(np.uint8), out=window)
    land_mask = polygon_mask(size, halo["mask"], pixel, opacity=255)
    return ImageChops.multiply(Image.fromarray(alpha), land_mask)


def fade_bridges(mask, bridges, pixel):
    alpha = np.array(mask)
    height, width = alpha.shape
    zoom = abs(pixel((35.61, 32))[0] - pixel((35.60, 32))[0]) / 944
    for bridge in bridges:
        a, b = map(pixel, bridge["coordinates"])
        radius = max(2, zoom * bridge["fadeM"])
        x0 = max(0, floor(min(a[0], b[0]) - radius))
        y0 = max(0, floor(min(a[1], b[1]) - radius))
        x1 = min(width, ceil(max(a[0], b[0]) + radius))
        y1 = min(height, ceil(max(a[1], b[1]) + radius))
        if x0 >= x1 or y0 >= y1:
            continue
        yy, xx = np.ogrid[y0:y1, x0:x1]
        dx, dy = b[0] - a[0], b[1] - a[1]
        fraction = np.clip(((xx - a[0]) * dx + (yy - a[1]) * dy) / (dx * dx + dy * dy), 0, 1)
        proportion = np.clip(np.hypot(xx - a[0] - dx * fraction, yy - a[1] - dy * fraction) / radius, 0, 1)
        alpha[y0:y1, x0:x1] = (alpha[y0:y1, x0:x1] * (0.05 + 0.95 * proportion)).astype(np.uint8)
    return Image.fromarray(alpha)


def boundary_paths(data):
    topology = data["segmentGeometry"]
    if "transform" in topology:
        raise ValueError("Expected unquantized topology")
    paths = {}
    for part in topology["objects"]["boundaryParts"]["geometries"]:
        points = []
        for index in part["arcs"]:
            arc = topology["arcs"][index] if index >= 0 else list(reversed(topology["arcs"][~index]))
            points.extend(arc[1:] if points else arc)
        paths[part["id"]] = points
    return paths


def marker(draw, x, y, colour, radius=4):
    draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=PAPER, outline=colour, width=2)


def narrative_places(draw, data, image, pixel, point_markers, overview):
    places = data["places"]
    shown = set()
    label_boxes = []
    size = 13 if overview else 16
    for id, row in places.items():
        if "placementRuling" not in row or id in shown:
            continue
        point = (row["lon"], row["lat"])
        x, y = pixel(point)
        if not (6 < x < image.width - 6 and 6 < y < image.height - 6):
            continue
        members = [id, *row.get("sameSiteAs", [])]
        shown.update(members)
        name = "／".join(places[id]["name"] for id in reversed(members))
        text_only = row["placementRuling"] == 17
        color = HYDRO if text_only else INK
        if not text_only and point not in point_markers:
            marker(draw, x, y, color)
            point_markers.add(point)
        offsets = [(0, 0), (0, -12), (0, 12)] if text_only else [
            (0, -12), (0, 12), (size * len(name) / 2 + 9, 0), (-size * len(name) / 2 - 9, 0),
        ]
        for dx, dy in offsets:
            cx, cy = x + dx, y + dy
            box = draw.textbbox((cx, cy), name, font=font(size), anchor="mm", stroke_width=2)
            a, b, c, d = box
            if a < 0 or b < 0 or c > image.width or d > image.height:
                continue
            if any(a < r and c > l and b < bot and d > top for l, top, r, bot in label_boxes):
                continue
            label(draw, (cx, cy), name, size, color)
            label_boxes.append(box)
            break


def plate(data, paths, key, title, bounds, group):
    image, pixel = relief("overview", bounds, 1680)
    tribes = data["tribes"]
    selected = ["allot-" + id for id in group] if group else list(tribes)
    draw = ImageDraw.Draw(image)
    for feature in data["natural"].values():
        if "waterMask" in feature:
            draw.polygon([pixel(p) for p in feature["waterMask"]], fill=WATER)
    for id in sorted(selected, key=lambda id: tribes[id]["kind"] == "cluster"):
        fill = data["fills"][id]
        if fill["coordinates"]:
            mask = polygon_mask(image.size, fill["coordinates"], pixel)
            alpha = fade_bridges(mask, fill["bridges"], pixel)
        else:
            alpha = halo_mask(image.size, tribes[id]["halo"], pixel)
        image.paste(COLOURS[id[6:]], (0, 0), alpha)
    draw = ImageDraw.Draw(image)
    for feature in data["natural"].values():
        geometry = feature["geometry"]
        if geometry["type"] == "Point":
            continue
        lines = [geometry["coordinates"]] if geometry["type"] == "LineString" else geometry["coordinates"]
        for line in lines:
            draw.line([pixel(p) for p in line], fill=HYDRO, width=2 if feature["biblical"] else 1, joint="curve")

    segments = {id: data["segments"][id] for tribe in selected for id in tribes[tribe]["segmentIds"]}
    part_ids = dict.fromkeys(id for segment in segments.values() for id in segment["partIds"])
    end_uses = {}
    for id in part_ids:
        coordinates = paths[id]
        line = [pixel(p) for p in coordinates]
        for end in (coordinates[0], coordinates[-1]):
            at = tuple(round(v, 5) for v in end)
            end_uses[at] = end_uses.get(at, 0) + 1
        if data["parts"][id]["drawing"] == "dashed":
            dashed(draw, line, fill=INK, width=3, on=8, off=7)
        else:
            draw.line(line, fill=INK, width=3, joint="curve")
    for pos, count in end_uses.items():
        if count == 1:
            marker(draw, *pixel(pos), INK, radius=4)
    for segment in segments.values():
        for id in segment["gapEndpoints"]:
            row = data["places"][id]
            if row["category"] not in {"海", "河", "溪", "地區"}:
                marker(draw, *pixel((row["lon"], row["lat"])), INK, radius=3)

    point_markers = set()
    for id in selected:
        tribe = tribes[id]
        if tribe["kind"] == "cluster":
            for point in tribe["halo"]["centers"]:
                key_point = tuple(point)
                if key_point in point_markers:
                    continue
                point_markers.add(key_point)
                marker(draw, *pixel(point), COLOURS[id[6:]], radius=5)
    for id in selected:
        tribe = tribes[id]
        if tribe["label"]:
            x, y = pixel(tribe["label"])
            name = {"allot-manasseh-east": "河東瑪拿西", "allot-manasseh-west": "河西瑪拿西"}.get(id, tribe["name"])
            label(draw, (x, y), name, 20 if key == "overview" else 23, bold=True)
    water_labels = {
        "jordan": (35.52, 32.32), "dead-sea": (35.44, 31.53), "galilee": (35.59, 32.81),
        "mediterranean": (34.45, 32.55), "arnon": (35.77, 31.41), "jabbok": (35.67, 32.11),
        "kanah": (34.97, 32.19), "arish": (34.04, 30.99), "hinnom": (35.23, 31.74),
    }
    if key == "overview":
        water_labels.update(galilee=(35.74, 32.85), hinnom=(35.23, 31.68))
    elif key == "benjamin":
        water_labels.update(jordan=(35.578, 31.928), **{"dead-sea": (35.50, 31.714)})
    elif key == "joseph":
        water_labels.update(jordan=(35.59, 32.24), mediterranean=(34.57, 32.25))
    elif key == "judah":
        water_labels.update(mediterranean=(34.18, 31.72))
    elif key == "galilee":
        water_labels.update(jordan=(35.68, 32.98), mediterranean=(34.98, 33.45))
    for id, point in water_labels.items():
        x, y = pixel(point)
        if 55 < x < image.width - 55 and 35 < y < image.height - 35:
            label(draw, (x, y), data["natural"][id]["name"], 19, HYDRO, True)

    narrative_places(draw, data, image, pixel, point_markers, key == "overview")
    panel = Image.new("RGB", (image.width, image.height + 101), PAPER)
    panel.paste(image, (0, 78))
    panel_draw = ImageDraw.Draw(panel)
    panel_draw.text((21, 12), title, font=font(29, True), fill=INK)
    preview = data.get("cityReview", {}).get("status") == "待總監裁決"
    subtitle = data["label"] + ("　城邑建議位置" if preview else "")
    panel_draw.text((23, 48), subtitle, font=font(15), fill="#5a5041")
    for i, (caption, style) in enumerate((("沿地物", "solid"), ("推估走向", "dashed"), ("斷口端點", "gap"), ("河海", "water"))):
        x = panel.width - 385 + i * 93
        if x < 200:
            break
        if style == "dashed":
            dashed(panel_draw, [(x, 37), (x + 21, 37)], fill=INK, width=3, on=5, off=3)
        elif style == "gap":
            marker(panel_draw, x + 10, 37, INK)
        else:
            panel_draw.line([(x, 37), (x + 21, 37)], fill=HYDRO if style == "water" else INK, width=3)
        panel_draw.text((x + 26, 28), caption, font=font(14), fill=INK)
    panel_draw.text((18, panel.height - 20), "淡色光暈為城邑群與地標　｜　地形：Mapzen Terrain Tiles　海岸：Natural Earth",
                    font=font(13), fill="#5a5041")
    panel.save(SITE / "tools/out/P2B" / f"{key}.png", optimize=True)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("views", nargs="*", metavar="VIEW")
    args = parser.parse_args()
    if unknown := set(args.views) - VIEWS.keys():
        parser.error("Unknown view: " + ", ".join(sorted(unknown)))
    data = json.loads((SITE / "src/data/geometry-v1.json").read_text(encoding="utf8"))
    paths = boundary_paths(data)
    for key in args.views or VIEWS:
        plate(data, paths, key, *VIEWS[key])
