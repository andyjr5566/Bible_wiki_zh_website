"""Trace a provisional Wadi Qana reach using terrain rather than a river vector."""

from collections import deque
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from heapq import heappop, heappush
from io import BytesIO
from itertools import pairwise
from math import cos, hypot, pi, radians
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image


ZOOM = 12
TILE_SIZE = 256
WORLD = TILE_SIZE * 2**ZOOM
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
BOUNDS = (34.85, 32.08, 35.22, 32.22)
PROJECTION = "+proj=eqc +lat_ts=32.14 +lat_0=32.14 +lon_0=35 +R=6378137 +units=m"
METRES_PER_DEGREE = pi * 6378137 / 180
X_SCALE = METRES_PER_DEGREE * cos(radians(32.14))
GRID_M = 33
DIRECTIONS = ((-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1))
# Western control is OpenBible's point along Wadi Qana. The eastern search centre is
# a rounded visual check on the same modern watercourse at the reserve. Both are
# modern proxies for a terrain trial only. No external river geometry is copied.
EAST_CONTROL = (35.103, 32.135)
# The first comparison separated the eastern and western halves at 34.99.
# The other cuts bracket the divergent subreach at cells common to both runs.
COMPARISON_MERIDIANS = (34.99, 34.952, 34.933)
TRIALS = (
    {"id": "A", "corridorHalfWidthM": 2600, "snapRadiusM": 320, "drainageThresholdKm2": 1.0,
     "drainageWeight": 3.4, "uphillWeight": 20.0},
    {"id": "B", "corridorHalfWidthM": 3300, "snapRadiusM": 460, "drainageThresholdKm2": 1.4,
     "drainageWeight": 4.8, "uphillWeight": 32.0},
)


def project(lon, lat):
    return (lon - 35) * X_SCALE, (lat - 32.14) * METRES_PER_DEGREE


def degrees(x, y):
    return [round(x / X_SCALE + 35, 6), round(y / METRES_PER_DEGREE + 32.14, 6)]


def pixel(lon, lat):
    return ((lon + 180) / 360 * WORLD - 0.5,
            (1 - np.arcsinh(np.tan(np.deg2rad(lat))) / pi) * WORLD / 2 - 0.5)


def load_tile(folder, tile):
    x, y = tile
    file = folder / f"{ZOOM}_{x}_{y}.png"
    if file.exists():
        data = file.read_bytes()
    else:
        with urlopen(URL.format(z=ZOOM, x=x, y=y), timeout=40) as response:
            data = response.read()
    with Image.open(BytesIO(data), formats=["PNG"]) as image:
        if image.size != (TILE_SIZE, TILE_SIZE):
            raise ValueError(f"{file.name}: invalid tile size")
        rgb = np.asarray(image.convert("RGB"), dtype=np.float32)
    if not file.exists():
        temporary = file.with_suffix(".tmp")
        temporary.write_bytes(data)
        temporary.replace(file)
    elevation = rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768
    return x, y, elevation, {"file": file.name, "sha256": sha256(data).hexdigest()}


def terrain(folder):
    folder.mkdir(parents=True, exist_ok=True)
    west, south, east, north = BOUNDS
    xa, ya = pixel(west, north)
    xb, yb = pixel(east, south)
    left, top, right, bottom = (int(v) // TILE_SIZE for v in (xa, ya, xb + 1, yb + 1))
    image = np.empty(((bottom - top + 1) * TILE_SIZE, (right - left + 1) * TILE_SIZE), dtype=np.float32)
    tiles = [(x, y) for x in range(left, right + 1) for y in range(top, bottom + 1)]
    receipts = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        for x, y, elevation, receipt in pool.map(lambda tile: load_tile(folder, tile), tiles):
            i, j = (x - left) * TILE_SIZE, (y - top) * TILE_SIZE
            image[j:j + TILE_SIZE, i:i + TILE_SIZE] = elevation
            receipts.append(receipt)

    ox, oy = project(west, north)
    east_x, south_y = project(east, south)
    x = np.arange(ox, east_x, GRID_M)
    y = np.arange(oy, south_y, -GRID_M)
    # Sample pixel centres bilinearly onto an even metric grid.
    u, v = pixel(x / X_SCALE + 35, y / METRES_PER_DEGREE + 32.14)
    u = (u - left * TILE_SIZE)[None, :]
    v = (v - top * TILE_SIZE)[:, None]
    i, j = u.astype(int), v.astype(int)
    a, b = u - i, v - j
    dem = ((1 - b) * ((1 - a) * image[j, i] + a * image[j, i + 1])
           + b * ((1 - a) * image[j + 1, i] + a * image[j + 1, i + 1]))
    return dem, x, y, receipts


def drainage(dem, grid_m=GRID_M, outlets=None):
    """Priority-Flood depression filling, D8 receivers and cell accumulation."""
    height, width = dem.shape
    elevations = dem.ravel().tolist()
    receivers = [-2] * len(elevations)
    queue = []
    for row in range(height):
        for col in (range(width) if row in (0, height - 1) else (0, width - 1)):
            idx = row * width + col
            receivers[idx] = -1
            heappush(queue, (elevations[idx], idx))
    if outlets is not None:
        for idx in np.flatnonzero(outlets).tolist():
            if receivers[idx] == -2:
                receivers[idx] = -1
                heappush(queue, (elevations[idx], idx))
    while queue:
        level, idx = heappop(queue)
        row, col = divmod(idx, width)
        for dr, dc in DIRECTIONS:
            r, c = row + dr, col + dc
            if 0 <= r < height and 0 <= c < width:
                other = r * width + c
                if receivers[other] == -2:
                    receivers[other] = idx
                    elevations[other] = max(level, elevations[other])
                    heappush(queue, (elevations[other], other))

    filled = np.array(elevations).reshape(dem.shape)
    receivers = np.array(receivers).reshape(dem.shape)
    cells = np.arange(dem.size).reshape(dem.shape)
    best = np.zeros((height - 2, width - 2))
    centre = filled[1:-1, 1:-1]
    interior = receivers[1:-1, 1:-1]
    for dr, dc in DIRECTIONS:
        neighbour = np.s_[1 + dr:height - 1 + dr, 1 + dc:width - 1 + dc]
        slope = (centre - filled[neighbour]) / hypot(dr, dc)
        steeper = (slope > best) & (interior != -1)
        interior[steeper] = cells[neighbour][steeper]
        best[steeper] = slope[steeper]

    downstream = receivers.ravel().tolist()
    incoming = np.bincount(receivers[receivers >= 0], minlength=dem.size).tolist()
    accumulation = [1] * dem.size
    ready = deque(idx for idx, count in enumerate(incoming) if count == 0)
    processed = 0
    while ready:
        idx = ready.popleft()
        processed += 1
        other = downstream[idx]
        if other >= 0:
            accumulation[other] += accumulation[idx]
            incoming[other] -= 1
            if incoming[other] == 0:
                ready.append(other)
    if processed != dem.size:
        raise ValueError("D8 receivers contain a cycle")
    return receivers, np.array(accumulation).reshape(dem.shape) * grid_m**2 / 1_000_000


def corridor_distance(x, y, start, end):
    vx, vy = end[0] - start[0], end[1] - start[1]
    dx, dy = x[None, :] - start[0], y[:, None] - start[1]
    t = np.clip((dx * vx + dy * vy) / (vx**2 + vy**2), 0, 1)
    return np.hypot(dx - t * vx, dy - t * vy)


def snap(x, y, control, area, mask, trial):
    distance = np.hypot(x[None, :] - control[0], y[:, None] - control[1])
    eligible = mask & (distance <= trial["snapRadiusM"]) & (area >= trial["drainageThresholdKm2"])
    if not np.any(eligible):
        raise ValueError(f"{trial['id']}: no eligible channel cell within snap radius")
    # Prefer the closest stream cell on a well developed drainage line, not a nearby minor gully.
    score = np.where(eligible, distance / np.log1p(area), np.inf)
    row, col = np.unravel_index(score.argmin(), score.shape)
    return (int(row), int(col)), {"coordinate": degrees(x[col], y[row]),
                                  "distanceM": round(float(distance[row, col]), 1),
                                  "drainageKm2": round(float(area[row, col]), 3)}


def route(dem, area, mask, start, end, trial, grid_m=GRID_M):
    """A* within the valley corridor, with drainage and uphill costs per metre."""
    height, width = dem.shape
    penalty = trial["drainageWeight"] * trial["drainageThresholdKm2"] / (trial["drainageThresholdKm2"] + area)
    costs = {start: 0.0}
    prev = {}
    queue = [(0.0, 0.0, start)]
    moves = [(dr, dc, grid_m * hypot(dr, dc)) for dr, dc in DIRECTIONS]
    while queue:
        _, cost, cell = heappop(queue)
        if cost != costs[cell]:
            continue
        if cell == end:
            path = [end]
            while path[-1] != start:
                path.append(prev[path[-1]])
            return list(reversed(path))
        row, col = cell
        for dr, dc, length in moves:
            r, c = other = (row + dr, col + dc)
            if not (0 <= r < height and 0 <= c < width and mask[other]):
                continue
            rise = max(0.0, dem[other] - dem[cell])
            updated = cost + length * (1 + penalty[other]) + trial["uphillWeight"] * rise
            if updated < costs.get(other, float("inf")):
                costs[other], prev[other] = updated, cell
                heuristic = grid_m * hypot(r - end[0], c - end[1])
                heappush(queue, (updated + heuristic, updated, other))
    raise ValueError(f"{trial['id']}: no path within corridor")


def compare(first, second):
    offset = first[:, None, :] - second[None, :, :]
    distances = np.sqrt(np.sum(offset**2, axis=2))
    longest = 0.0
    for path, closest in ((first, distances.min(axis=1)), (second, distances.min(axis=0))):
        running = 0.0
        for (a, b), (left, right) in zip(pairwise(path), pairwise(closest)):
            running = running + float(np.linalg.norm(a - b)) if min(left, right) > 180 else 0.0
            longest = max(longest, running)
    deviations = np.concatenate((distances.min(axis=1), distances.min(axis=0)))
    return {"p95M": round(float(np.percentile(deviations, 95)), 1), "maxM": round(float(deviations.max()), 1),
            "longestSeparatedM": round(longest, 1), "separationThresholdM": 180, "sustainedThresholdM": 400,
            "possibleValleySwitch": longest >= 400}


def downstream_gap(receivers, first, last):
    width = receivers.shape[1]
    cells = receivers.ravel()
    idx = first[0] * width + first[1]
    distance = float("inf")
    while idx >= 0:
        row, col = divmod(idx, width)
        distance = min(distance, GRID_M * hypot(row - last[0], col - last[1]))
        idx = int(cells[idx])
    return round(distance, 1)


def split_reaches(points):
    cuts = [0]
    for lon in COMPARISON_MERIDIANS:
        meridian, _ = project(lon, 32.14)
        cuts.append(next(i for i in range(cuts[-1] + 1, len(points)) if points[i, 0] <= meridian))
    cuts.append(len(points) - 1)
    return [points[start:end + 1] for start, end in pairwise(cuts)]


def build_river(folder, west_control):
    dem, x, y, receipts = terrain(Path(folder))
    receivers, area = drainage(dem)
    start, end = project(*EAST_CONTROL), project(*west_control)
    corridor = corridor_distance(x, y, start, end)
    runs = []
    for trial in TRIALS:
        mask = corridor <= trial["corridorHalfWidthM"]
        try:
            a, a_info = snap(x, y, start, area, mask, trial)
            b, b_info = snap(x, y, end, area, mask, trial)
            gap = downstream_gap(receivers, a, b)
            if a == b or gap > GRID_M * 2:
                raise ValueError(f"{trial['id']}: the D8 trace misses the downstream control by {gap} m")
            path = route(dem, area, mask, a, b, trial)
            points = np.array([(x[col], y[row]) for row, col in path])
            runs.append((trial, {"start": a_info, "end": b_info, "d8DownstreamClosestM": gap},
                         split_reaches(points)))
        except (ValueError, StopIteration) as error:
            runs.append((trial, {"error": str(error) or "route did not cross an analysis meridian"},
                         [None] * (len(COMPARISON_MERIDIANS) + 1)))

    reaches = []
    for index in range(len(COMPARISON_MERIDIANS) + 1):
        available = [halves[index] for _, _, halves in runs]
        result = compare(*available) if all(path is not None for path in available) else None
        dashed = result is None or result["possibleValleySwitch"]
        primary = available[0] if available[0] is not None else available[1]
        reaches.append({
            "id": f"kanah-valley-{index + 1:02}",
            "drawing": "斷開" if primary is None else "改畫虛線" if dashed else "沿谷線",
            "line": None if primary is None else [degrees(*point) for point in primary],
            "robustness": result,
            "trials": [{"parameters": trial, "snap": snap_result,
                        "line": None if path is None else [degrees(*point) for point in path]}
                       for (trial, snap_result, _), path in zip(runs, available)],
        })
    return {
        "method": "Terrarium 高程轉等距圓柱公尺格網，填窪後算 D8 流向和上游匯流面積，再取受限最低成本路徑。",
        "parameters": {"projection": PROJECTION, "gridM": GRID_M, "zoom": ZOOM, "bounds": BOUNDS,
                       "gridShape": list(dem.shape), "startControl": EAST_CONTROL, "endControl": west_control,
                       "comparisonMeridians": COMPARISON_MERIDIANS,
                       "baseCostPerM": 1, "cost": "length * (1 + drainageWeight * threshold/(threshold+area)) + uphillWeight * rise"},
        "tiles": receipts,
        "reaches": reaches,
    }
