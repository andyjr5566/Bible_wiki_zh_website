"""Recover the submerged southern basin where the DEM records modern salt ponds."""

from hashlib import file_digest
from shutil import copyfileobj
from urllib.request import urlopen

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from build_elevation import OUTPUT, pixel_lonlat

IMAGE_BASE = "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/77000/77592"
IMAGES = {
    "1972": ("deadsea_mss_1972259_lrg.jpg", "0cbfec8c73d36366474e841376b985a84548c4b573b5139d0377faffa95e4bff"),
    "2011": ("deadsea_etm_2011284_lrg.jpg", "9ba09094cd69eeb5c4d1c6a10daddc1375b83cd16aceae1581bf5f0d9ce6985e"),
}


def historical_image(year):
    name, digest = IMAGES[year]
    file = OUTPUT / name
    download = file.with_suffix(".part")
    if not file.exists():
        with urlopen(f"{IMAGE_BASE}/{name}", timeout=60) as response, download.open("wb") as stream:
            copyfileobj(response, stream)
    with (file if file.exists() else download).open("rb") as stream:
        if file_digest(stream, "sha256").hexdigest() != digest:
            raise ValueError("Historical Landsat image SHA-256 mismatch")
    if not file.exists():
        download.replace(file)
    with Image.open(file) as image:
        return np.asarray(image.convert("RGB"))[::2, ::2].astype(np.int16)


def blue_water(year):
    red, green, blue = historical_image(year).transpose(2, 0, 1)
    mask = ((red < 63) & (green < 112)) | ((red < 113) & (blue > green + 15) & (blue > red + 45))
    # Close narrow dike strips and classification holes in the RGB composite.
    image = Image.fromarray(mask.astype(np.uint8) * 255)
    width = 7 if year == "1972" else 3
    return np.asarray(image.filter(ImageFilter.MaxFilter(width)).filter(ImageFilter.MinFilter(width))) > 0


def calibrate():
    """Locate the NASA composite using its paired 2011 view and ESA WorldCover."""
    from hydro_worldcover import read_water

    image = blue_water("2011")
    reference, (west, north, dx, dy) = read_water((35.344, 31.078, 35.54, 31.245))
    # Both NASA frames were published at the same image size and footprint.
    # Register to the southern salterns locally, avoiding the retreating north lake.
    stride = 8
    cols = (west + (np.arange(reference.shape[1])[::stride] + 0.5) * dx - 35.43) * 10
    rows = (north - (np.arange(reference.shape[0])[::stride] + 0.5) * dy - 31.18) * 10
    x, y = np.meshgrid(cols, rows)
    layer = reference[::stride, ::stride]
    expected = int(np.count_nonzero(layer))

    def pixels(x, y, m):
        return ((m[0] + x * m[2] + y * m[3]).astype(int),
                (m[1] + x * m[4] + y * m[5]).astype(int))

    def overlap(matrix):
        ix, iy = pixels(x, y, matrix)
        imported = image[iy, ix]
        common = np.count_nonzero(layer & imported)
        return common / (expected + np.count_nonzero(imported) - common)

    values = np.array([420.0, 1230.0, 168.0, 0.0, 0.0, -199.0])
    score = overlap(values)
    for step in (12.0, 6.0, 3.0, 1.5, 0.75, 0.35):
        while True:
            choices = [values + delta * step for delta in np.vstack([np.eye(6), -np.eye(6)])]
            scores = [overlap(choice) for choice in choices]
            winner = int(np.argmax(scores))
            if scores[winner] <= score:
                break
            values, score = choices[winner], scores[winner]
    if score < 0.78:
        raise ValueError(f"Southern Dead Sea image registration insufficient: {score:.3f}")
    return values, pixels, {"waterIoU": round(float(score), 3)}


def condition_salt_ponds(dem, zoom, origin, image_shore):
    from hydro_worldcover import read_water

    transform, pixels, comparison = calibrate()
    historic = Image.new("1", (1001, 1760))
    ImageDraw.Draw(historic).polygon(image_shore, fill=1)
    mask = np.asarray(historic)
    left, top = origin
    lon, lat = pixel_lonlat(left + np.arange(dem.shape[1]) + 0.5, top + np.arange(dem.shape[0]) + 0.5, zoom)
    rows = np.flatnonzero((lat > 31.03) & (lat < 31.317))
    cols = np.flatnonzero((lon > 35.335) & (lon < 35.575))
    xy = np.meshgrid((lon[cols] - 35.43) * 10, (lat[rows] - 31.18) * 10)
    x, y = pixels(*xy, transform)
    window = np.ix_(rows, cols)
    values = dem[window]
    inside_historical_water = mask[y, x]
    replace = inside_historical_water & (values >= -395) & (values <= -378)
    contemporary, (west, north, dx, dy) = read_water((35.33, 31.025, 35.58, 31.32))
    cx = ((lon[cols] - west) / dx).astype(int)
    cy = ((north - lat[rows]) / dy).astype(int)
    new_water = contemporary[cy[:, None], cx[None, :]] & ~inside_historical_water
    # Some present salt works occupy ground beneath the chosen level. Their
    # open-water pixels outside the Landsat footprint are later excavations.
    remove = (lat[rows, None] < 31.24) & new_water & (values <= -395)
    conditioned = dem.copy()
    values[replace] = -396.0
    values[remove] = -394.0
    conditioned[window] = values
    return conditioned, {**comparison, "conditionedPixels": int(np.count_nonzero(replace)),
                         "excludedModernWaterPixels": int(np.count_nonzero(remove))}
