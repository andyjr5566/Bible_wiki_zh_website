"""Read a window of the pinned ESA WorldCover COG without loading the 36k² tile."""

from hashlib import file_digest
from math import ceil, floor
from urllib.request import urlopen
from shutil import copyfileobj
import zlib

import numpy as np
from PIL import Image

from build_elevation import OUTPUT
from hydro_terrain import contour_loops, ring_area

WORLD_COVER_FILE = "ESA_WorldCover_10m_2021_v200_N30E033_Map.tif"
WORLD_COVER_URL = f"https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/{WORLD_COVER_FILE}"
WORLD_COVER_HASH = "ebf8b8bde6240429c9246abc936f17a5219699f8315057410480f7ea89b59bae"


def source():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    file = OUTPUT / WORLD_COVER_FILE
    if file.exists():
        return file
    temporary = file.with_suffix(".tmp")
    with urlopen(WORLD_COVER_URL, timeout=60) as response, temporary.open("wb") as stream:
        copyfileobj(response, stream)
    with temporary.open("rb") as stream:
        if file_digest(stream, "sha256").hexdigest() != WORLD_COVER_HASH:
            raise ValueError("ESA WorldCover SHA-256 mismatch")
    temporary.replace(file)
    return file


def read_water(bounds):
    """Return class 80 with the top-left corner and pixel width in degrees."""
    old_limit = Image.MAX_IMAGE_PIXELS
    file = source()
    with file.open("rb") as stream:
        if file_digest(stream, "sha256").hexdigest() != WORLD_COVER_HASH:
            raise ValueError("ESA WorldCover SHA-256 mismatch")
        Image.MAX_IMAGE_PIXELS = None
        try:
            with Image.open(stream) as image:
                tags, width = dict(image.tag_v2), image.width
        finally:
            Image.MAX_IMAGE_PIXELS = old_limit
    x_res, y_res, _ = tags[33550]
    _, _, _, west, north, _ = tags[33922]
    w, s, e, n = bounds
    x0, x1 = floor((w - west) / x_res), ceil((e - west) / x_res)
    y0, y1 = floor((north - n) / y_res), ceil((north - s) / y_res)
    if (tags[259], tags[317], tags[277]) != (8, 1, 1):
        raise ValueError("Unexpected ESA source TIFF layout")
    tile_w, tile_h = tags[322], tags[323]
    columns = ceil(width / tile_w)
    water = np.empty((y1 - y0, x1 - x0), dtype=bool)
    with file.open("rb") as stream:
        for yi in range(y0 // tile_h, ceil(y1 / tile_h)):
            for xi in range(x0 // tile_w, ceil(x1 / tile_w)):
                idx = yi * columns + xi
                stream.seek(tags[324][idx])
                blob = zlib.decompress(stream.read(tags[325][idx]))
                tile = np.frombuffer(blob, dtype=np.uint8).reshape(tile_h, tile_w)
                row, col = yi * tile_h, xi * tile_w
                left, right = max(x0, col), min(x1, col + tile_w)
                top, bottom = max(y0, row), min(y1, row + tile_h)
                water[top - y0:bottom - y0, left - x0:right - x0] = +                    tile[top - row:bottom - row, left - col:right - col] == 80
    return water, (west + x0 * x_res, north - y0 * y_res, x_res, y_res)


def galilee_shore():
    mask, (west, north, dx, dy) = read_water((35.47, 32.685, 35.71, 32.925))
    loop = max(contour_loops(mask.astype(np.float32), 0.5), key=lambda ring: abs(ring_area(ring)))
    return [(west + x * dx, north - y * dy) for x, y in loop]
