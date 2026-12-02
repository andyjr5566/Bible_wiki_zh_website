"""Mosaic AWS Terrarium tiles as georeferenced floating-point GeoTIFFs."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import file_digest, sha256
from io import BytesIO
import json
import math
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image, TiffImagePlugin

SITE = Path(__file__).resolve().parents[1]
TILES = SITE / "collect/terrain-tiles"
OUTPUT = TILES / "P2A"
SNAPSHOT = SITE / "collect/terrain-p2a-tiles.json"
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
WORLD_M = 2 * math.pi * 6378137
BOUNDS = (33.6, 29.8, 37.2, 34.8)
REGIONS = {
    "overview": (10, BOUNDS),
    "jordan": (12, (35.36, 31.70, 35.82, 33.24)),
    "kanah": (12, (34.73, 32.02, 35.30, 32.23)),
    "arnon": (12, (35.45, 31.23, 36.24, 31.66)),
    "jabbok": (12, (35.48, 31.90, 36.23, 32.40)),
    "hinnom": (12, (35.17, 31.73, 35.29, 31.82)),
    "dead-sea": (12, (35.26, 30.86, 35.66, 31.84)),
}


def mercator_pixel(lon, lat, zoom):
    size = 256 * 2**zoom
    x = (np.asarray(lon) + 180) / 360 * size
    y = (1 - np.arcsinh(np.tan(np.deg2rad(lat))) / np.pi) / 2 * size
    return x, y


def pixel_lonlat(x, y, zoom):
    size = 256 * 2**zoom
    return (np.asarray(x) / size * 360 - 180,
            np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * np.asarray(y) / size)))))


def fetch_tile(tile, expected):
    z, x, y = tile
    name = f"{z}_{x}_{y}.png"
    file = TILES / name
    if not file.exists():
        for attempt in range(3):
            try:
                with urlopen(URL.format(z=z, x=x, y=y), timeout=25) as response:
                    data = response.read()
                if expected.get(name) != sha256(data).hexdigest():
                    raise ValueError(f"{name}: upstream tiles differ from the P2A snapshot")
                decode(data, name)
                atomic_write(file, data)
                break
            except OSError:
                if attempt == 2:
                    raise
    digest = sha256(file.read_bytes()).hexdigest()
    if expected.get(name) != digest:
        raise ValueError(f"{name}: cached tile differs from the P2A snapshot")
    return name, digest


def decode(data, name):
    with Image.open(BytesIO(data), formats=["PNG"]) as image:
        if image.size != (256, 256):
            raise ValueError(f"{name}: invalid Terrarium tile size")
        rgb = np.asarray(image.convert("RGB"), dtype=np.float32)
    return rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768


def atomic_write(file, data):
    temporary = file.with_suffix(file.suffix + ".tmp")
    temporary.write_bytes(data)
    temporary.replace(file)


def extent(zoom, bounds):
    west, south, east, north = bounds
    left, top = mercator_pixel(west, north, zoom)
    right, bottom = mercator_pixel(east, south, zoom)
    return math.floor(left), math.floor(top), math.ceil(right), math.ceil(bottom)


def tiles_for(zoom, box):
    left, top, right, bottom = box
    return [(zoom, x, y) for y in range(top // 256, (bottom - 1) // 256 + 1)
            for x in range(left // 256, (right - 1) // 256 + 1)]


def mosaic(zoom, box):
    left, top, right, bottom = box
    dem = np.empty((bottom - top, right - left), dtype=np.float32)
    for z, x, y in tiles_for(zoom, box):
        file = TILES / f"{z}_{x}_{y}.png"
        tile = decode(file.read_bytes(), file.name)
        a, b = max(left, x * 256), max(top, y * 256)
        c, d = min(right, (x + 1) * 256), min(bottom, (y + 1) * 256)
        dem[b - top:d - top, a - left:c - left] = tile[b - y * 256:d - y * 256, a - x * 256:c - x * 256]
    return dem


def geotiff(file, dem, zoom, box):
    scale = WORLD_M / (256 * 2**zoom)
    left, top = box[:2]
    tags = TiffImagePlugin.ImageFileDirectory_v2()
    tags[33550] = (scale, scale, 0.0)
    tags[33922] = (0.0, 0.0, 0.0, -WORLD_M / 2 + left * scale, WORLD_M / 2 - top * scale, 0.0)
    tags[34735] = (1, 1, 0, 3, 1024, 0, 1, 1, 1025, 0, 1, 1, 3072, 0, 1, 3857)
    tags.tagtype[34735] = 3  # GeoKeyDirectoryTag uses unsigned short.
    temporary = file.with_suffix(".tif.tmp")
    Image.fromarray(dem).save(temporary, format="TIFF", compression="tiff_adobe_deflate", tiffinfo=tags)
    temporary.replace(file)


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    boxes = {name: (zoom, extent(zoom, bounds)) for name, (zoom, bounds) in REGIONS.items()}
    tiles = sorted({tile for zoom, box in boxes.values() for tile in tiles_for(zoom, box)})
    snapshot = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    expected = snapshot["tiles"]
    if snapshot["tileUrl"] != URL or set(expected) != {f"{z}_{x}_{y}.png" for z, x, y in tiles}:
        raise ValueError("The requested elevation mosaic differs from the P2A tile snapshot")
    with ThreadPoolExecutor(max_workers=16) as pool:
        tile_hashes = dict(pool.map(lambda tile: fetch_tile(tile, expected), tiles))

    rasters = {}
    for name, (zoom, box) in boxes.items():
        dem = mosaic(zoom, box)
        filename = f"{name}.tif"
        file = OUTPUT / filename
        geotiff(file, dem, zoom, box)
        with file.open("rb") as stream:
            digest = file_digest(stream, "sha256").hexdigest()
        rasters[name] = {"file": filename, "sha256": digest, "zoom": zoom,
                         "requestBbox": REGIONS[name][1], "pixelBounds": box,
                         "shape": list(dem.shape), "bytes": file.stat().st_size}
        print(name, dem.shape, file.stat().st_size, flush=True)
    receipt = {"tileUrl": URL, "crs": "EPSG:3857", "units": "metres",
               "rasters": rasters, "tiles": tile_hashes}
    atomic_write(OUTPUT / "manifest.json", (json.dumps(receipt, indent=2) + "\n").encode())
    print(f"{len(tiles)} source tiles", flush=True)


if __name__ == "__main__":
    main()
