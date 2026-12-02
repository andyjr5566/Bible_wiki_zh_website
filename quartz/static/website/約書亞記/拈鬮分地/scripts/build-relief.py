"""Build the provisional Web Mercator hillshade from AWS Terrarium tiles."""

import argparse
import io
import json
import math
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image


SITE = Path(__file__).resolve().parents[1]
WEST, SOUTH, EAST, NORTH = BBOX = (33.6, 29.8, 37.2, 34.8)
ZOOM = 9
TILE_SIZE = 256
WORLD = TILE_SIZE * 2**ZOOM
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"


def world_x(lon):
    return (lon + 180) / 360 * WORLD


def world_y(lat):
    return (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * WORLD / 2


def longitude(x):
    return np.asarray(x) / WORLD * 360 - 180


def latitude(y):
    return np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * np.asarray(y) / WORLD))))


def read_tile(directory, xy):
    x, y = xy
    file = directory / f"{ZOOM}_{x}_{y}.png"
    cached = file.exists()
    if cached:
        data = file.read_bytes()
    else:
        url = URL.format(z=ZOOM, x=x, y=y)
        with urllib.request.urlopen(url, timeout=60) as response:
            data = response.read()

    with Image.open(io.BytesIO(data), formats=["PNG"]) as image:
        if image.size != (TILE_SIZE, TILE_SIZE):
            raise ValueError(f"Invalid Terrarium tile dimensions: {file.name}")
        rgb = np.asarray(image.convert("RGB"), dtype=np.float32)
    if not cached:
        file.write_bytes(data)
    elevation = rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768
    return x, y, elevation


def render(elevation, x0, y0):
    # Match the sketch's lighting and tints at the midpoint latitude.
    metres = 2 * math.pi * 6378137 * math.cos(math.radians((NORTH + SOUTH) / 2)) / WORLD
    gy, gx = np.gradient(elevation * 3, metres)
    slope = np.arctan(np.hypot(gx, gy))
    aspect = np.arctan2(-gx, gy)
    azimuth, altitude = math.radians(315), math.radians(45)
    shade = np.sin(altitude) * np.cos(slope) + np.cos(altitude) * np.sin(slope) * np.cos(azimuth - aspect)
    light = (0.62 + 0.45 * np.clip(shade, 0, 1))[..., None]
    tint = np.clip((elevation + 400) / 1600, 0, 1)[..., None]
    low, high = np.array([226, 216, 190]), np.array([196, 196, 172])
    rgb = np.clip((low * (1 - tint) + high * tint) * light, 0, 255)

    # Provisional masks from the sketch. The Natural Earth vectors supply the outlines.
    height, width = elevation.shape
    lon = longitude(x0 + np.arange(width) + 0.5)[None, :]
    lat = latitude(y0 + np.arange(height) + 0.5)[:, None]
    sea = (elevation < -5) & ((lon < 35.2) | (lat > 32.95))
    dead_sea = (elevation < -395) & (lon > 35.30) & (lon < 35.65) & (lat > 31.0) & (lat < 31.80)
    galilee = (elevation < -207) & (lon > 35.50) & (lon < 35.67) & (lat > 32.69) & (lat < 32.91)
    rgb[sea | dead_sea | galilee] = [200, 214, 220]
    return Image.fromarray(rgb.astype(np.uint8))


def main(tiles, output):
    tiles.mkdir(parents=True, exist_ok=True)
    output.mkdir(parents=True, exist_ok=True)
    x0, x1 = math.floor(world_x(WEST)), math.ceil(world_x(EAST))
    y0, y1 = math.floor(world_y(NORTH)), math.ceil(world_y(SOUTH))
    left, right = x0 // TILE_SIZE, (x1 - 1) // TILE_SIZE
    top, bottom = y0 // TILE_SIZE, (y1 - 1) // TILE_SIZE
    mosaic = np.empty(((bottom - top + 1) * TILE_SIZE, (right - left + 1) * TILE_SIZE), dtype=np.float32)
    tile_indices = [(x, y) for x in range(left, right + 1) for y in range(top, bottom + 1)]
    with ThreadPoolExecutor(max_workers=8) as pool:
        for x, y, elevation in pool.map(lambda xy: read_tile(tiles, xy), tile_indices):
            i, j = (x - left) * TILE_SIZE, (y - top) * TILE_SIZE
            mosaic[j:j + TILE_SIZE, i:i + TILE_SIZE] = elevation
    ox, oy = left * TILE_SIZE, top * TILE_SIZE
    image = render(mosaic[y0 - oy:y1 - oy, x0 - ox:x1 - ox], x0, y0)
    image.save(output / "relief-v0.png", optimize=True)

    meta = {
        "crs": "EPSG:3857",
        "zoom": ZOOM,
        "N": WORLD,
        "origin_x": x0,
        "origin_y": y0,
        "width": image.width,
        "height": image.height,
        "bbox": BBOX,
        "image_bbox": [float(longitude(x0)), float(latitude(y1)), float(longitude(x1)), float(latitude(y0))],
        "source": "AWS Terrain Tiles (Terrarium)",
    }
    (output / "relief-v0.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    print(f"relief-v0.png: {image.width} x {image.height}, {len(tile_indices)} Terrarium tiles")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tiles", type=Path, nargs="?", default=SITE / "collect/terrain-tiles")
    parser.add_argument("output", type=Path, nargs="?", default=SITE / "public/relief")
    args = parser.parse_args()
    main(args.tiles, args.output)
