"""Metric drainage windows and interpolated shorelines for the P2A water layer."""

from collections import defaultdict
from itertools import pairwise
import json
from math import cos, radians

import numpy as np
from PIL import Image

from build_elevation import OUTPUT, WORLD_M, mercator_pixel, pixel_lonlat
from dead_sea_history import blue_water, condition_salt_ponds
from kanah_terrain import DIRECTIONS, drainage

METRES_PER_DEGREE = WORLD_M / 360


def read_raster(name):
    meta = json.loads((OUTPUT / "manifest.json").read_text(encoding="utf-8"))["rasters"][name]
    with Image.open(OUTPUT / meta["file"]) as image:
        return np.asarray(image), meta["zoom"], meta["pixelBounds"]


def terrain(name, bounds, grid):
    raw, zoom, box = read_raster(name)
    west, south, east, north = bounds
    scale = METRES_PER_DEGREE * cos(radians((south + north) / 2))
    lon = west + np.arange(int((east - west) * scale / grid) + 1) * grid / scale
    lat = north - np.arange(int((north - south) * METRES_PER_DEGREE / grid) + 1) * grid / METRES_PER_DEGREE
    u, v = mercator_pixel(lon, lat, zoom)
    u, v = (u - box[0] - 0.5)[None, :], (v - box[1] - 0.5)[:, None]
    if u.min() < 0 or v.min() < 0 or u.max() >= raw.shape[1] - 1 or v.max() >= raw.shape[0] - 1:
        raise ValueError(f"{bounds}: drainage window exceeds {name} raster")
    i, j = u.astype(int), v.astype(int)
    a, b = (u - i).astype(np.float32), (v - j).astype(np.float32)
    dem = ((1 - b) * ((1 - a) * raw[j, i] + a * raw[j, i + 1])
           + b * ((1 - a) * raw[j + 1, i] + a * raw[j + 1, i + 1]))
    return dem, lon, lat


class Flow:
    def __init__(self, name, bounds, grid, water=()):
        self.dem, self.lon, self.lat = terrain(name, bounds, grid)
        self.grid = grid
        self.rows, self.cols = self.dem.shape
        self.scale = METRES_PER_DEGREE * cos(radians((bounds[1] + bounds[3]) / 2))
        # A one-cell-wide inner shore acts as the outlet for a closed basin.
        # Lower only those outlet cells, leaving valleys and dry land untouched.
        conditioned = self.dem.copy()
        outlets = np.zeros(self.dem.shape, dtype=bool)
        if water:
            from PIL import ImageDraw

            mask = Image.new("1", (self.cols, self.rows))
            draw = ImageDraw.Draw(mask)
            for ring in water:
                draw.polygon([self.pixel(p) for p in ring], fill=1)
            mask = np.asarray(mask)
            inner = mask.copy()
            inner[1:-1, 1:-1] &= (mask[:-2, 1:-1] & mask[2:, 1:-1]
                                  & mask[1:-1, :-2] & mask[1:-1, 2:])
            outlets = mask & ~inner
            conditioned[outlets] = np.minimum(conditioned[outlets], 0)
        receivers, area = drainage(conditioned, grid, outlets)
        self.receiver = receivers.ravel()
        self.area = area.ravel()

    def pixel(self, point):
        lon, lat = point
        return (lon - self.lon[0]) * self.scale / self.grid, (self.lat[0] - lat) * METRES_PER_DEGREE / self.grid

    def point(self, cell):
        row, col = divmod(cell, self.cols)
        return (float(self.lon[col]), float(self.lat[row]))

    def nearby(self, point, radius, threshold):
        col, row = self.pixel(point)
        margin = int(np.ceil(radius / self.grid))
        rows = np.arange(max(0, int(row) - margin), min(self.rows, int(row) + margin + 2))
        cols = np.arange(max(0, int(col) - margin), min(self.cols, int(col) + margin + 2))
        cells = rows[:, None] * self.cols + cols[None, :]
        distance = self.grid * np.hypot(rows[:, None] - row, cols[None, :] - col)
        eligible = (distance <= radius) & (self.area[cells] >= threshold)
        return cells[eligible], distance[eligible]

    def downstream(self, cell, stop=None):
        path = [cell]
        while path[-1] != stop and self.receiver[path[-1]] >= 0:
            path.append(int(self.receiver[path[-1]]))
        return path

    def upstream(self, cell, threshold, stop=None, clip=None):
        path = [cell]
        while path[-1] != stop:
            row, col = divmod(path[-1], self.cols)
            choices = [(row + dr) * self.cols + col + dc for dr, dc in DIRECTIONS
                       if 0 <= row + dr < self.rows and 0 <= col + dc < self.cols]
            sources = [idx for idx in choices if self.receiver[idx] == path[-1] and self.area[idx] >= threshold
                       and (clip is None or clip(self.point(idx)))]
            if not sources:
                break
            path.append(max(sources, key=self.area.__getitem__))
        return path

    def choose(self, seed, radius, threshold, target=None, target_radius=None, follow_to_outlet=False):
        cells, distances = self.nearby(seed, radius, threshold)
        scores = (distances + self.grid) / np.log1p(self.area[cells])
        for idx in np.argsort(scores, kind="stable"):
            cell = int(cells[idx])
            path = self.downstream(cell)
            if target is None:
                return path
            x, y = self.pixel(target)
            rows, cols = np.divmod(path, self.cols)
            distance = self.grid * np.hypot(rows - y, cols - x)
            best = int(distance.argmin())
            if distance[best] <= target_radius:
                return path if follow_to_outlet else path[:best + 1]
        raise ValueError(f"No {threshold} km² channel near {seed} to {target}")


def distance_m(first, second):
    lon, lat = first
    return METRES_PER_DEGREE * np.hypot((lon - second[0]) * cos(radians((lat + second[1]) / 2)),
                                       lat - second[1])


def simplify(points, tolerance):
    """Douglas–Peucker in local metres, retaining section endpoints."""
    xy = np.asarray(points) * [METRES_PER_DEGREE * cos(radians(points[0][1])), METRES_PER_DEGREE]
    keep = {0, len(points) - 1}
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        offset, vector = xy[a + 1:b] - xy[a], xy[b] - xy[a]
        if squared := float(vector @ vector):
            offset -= np.outer(np.clip(offset @ vector / squared, 0, 1), vector)
        distances = np.hypot(offset[:, 0], offset[:, 1])
        pivot = int(distances.argmax())
        if distances[pivot] > tolerance:
            pivot += a + 1
            keep.add(pivot)
            stack.extend(((a, pivot), (pivot, b)))
    return [points[idx] for idx in sorted(keep)]


def contour_loops(dem, level):
    """Marching squares on pixel centres, with an asymptotic saddle decider."""
    above = dem > level
    cases = (above[:-1, :-1].astype(np.uint8) | (above[:-1, 1:] << 1)
             | (above[1:, 1:] << 2) | (above[1:, :-1] << 3))
    vertices = {}
    links = defaultdict(list)
    for row, col in zip(*np.where((cases != 0) & (cases != 15))):
        corners = ((row, col), (row, col + 1), (row + 1, col + 1), (row + 1, col))
        crossing = []
        for first, second in pairwise((*corners, corners[0])):
            if above[first] == above[second]:
                continue
            edge = tuple(sorted((first, second)))
            crossing.append(edge)
            if edge not in vertices:
                a, b = dem[first], dem[second]
                fraction = float((level - a) / (b - a))
                # If a pixel itself equals the level, keep the two adjacent
                # crossings distinct after coordinate rounding (under 0.5 m).
                fraction = min(0.985, max(0.015, fraction))
                vertices[edge] = (first[1] + 0.5 + fraction * (second[1] - first[1]),
                                  first[0] + 0.5 + fraction * (second[0] - first[0]))
        if len(crossing) == 4:
            a, b, c, d = [float(dem[p]) - level for p in corners]
            if a * c < b * d:
                crossing = crossing[1:] + crossing[:1]
        for i in range(0, len(crossing), 2):
            a, b = crossing[i:i + 2]
            links[a].append(b)
            links[b].append(a)

    seen = set()
    for start, adjacent in links.items():
        if start in seen or len(adjacent) != 2:
            continue
        path, last, pos = [start], start, adjacent[0]
        while pos not in seen and pos != start and len(links[pos]) == 2:
            path.append(pos)
            seen.add(pos)
            last, pos = pos, next(p for p in links[pos] if p != last)
        seen.add(start)
        if pos == start:
            yield [vertices[node] for node in (*path, start)]


def ring_area(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in pairwise(ring)) / 2


def contour_geographic(dem, zoom, left, top):
    loops = sorted(contour_loops(dem, -395.0), key=lambda ring: abs(ring_area(ring)), reverse=True)
    for loop in loops:
        x, y = np.asarray(loop).T
        lon, lat = pixel_lonlat(x + left, y + top, zoom)
        yield list(zip(lon.tolist(), lat.tolist()))


def dead_sea_shore():
    dem, zoom, (left, top, _, _) = read_raster("dead-sea")
    image = max(contour_loops(blue_water("1972").astype(np.float32), 0.5), key=lambda ring: abs(ring_area(ring)))
    patched, stats = condition_salt_ponds(dem, zoom, (left, top), image)
    return next(contour_geographic(patched, zoom, left, top)), stats
