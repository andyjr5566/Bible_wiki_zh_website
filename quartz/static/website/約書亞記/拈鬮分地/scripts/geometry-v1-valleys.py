"""Recheck two bounded reaches with two drainage-weighted A* trials."""

import json
import sys

import numpy as np

from hydro_terrain import Flow
from kanah_terrain import compare, route


def run_trial(line, window, grid, trials):
    points = np.asarray(line)
    west, south = points.min(axis=0) - 0.027
    east, north = points.max(axis=0) + 0.027
    flow = Flow(window, (west, south, east, north), grid)
    guide = np.asarray([flow.pixel(p) for p in points]) * grid
    yy, xx = np.indices(flow.dem.shape, dtype=np.float32) * grid
    separation = np.full_like(xx, np.inf)
    for a, b in zip(guide, guide[1:]):
        vx, vy = b - a
        if not (vx or vy):
            continue
        fraction = np.clip(((xx - a[0]) * vx + (yy - a[1]) * vy) / (vx * vx + vy * vy), 0, 1)
        np.minimum(separation, np.hypot(xx - a[0] - vx * fraction, yy - a[1] - vy * fraction), out=separation)

    paths = []
    snaps = []
    for trial in trials:
        mask = separation <= trial["corridorHalfWidthM"]
        cells = []
        for point in (line[0], line[-1]):
            ids, offsets = flow.nearby(point, trial["snapRadiusM"], trial["drainageThresholdKm2"])
            eligible = mask.ravel()[ids]
            if not eligible.any():
                return {"gridM": grid, "trials": trials, "possibleValleySwitch": True,
                        "failure": trial["id"] + ": channel control did not snap"}
            cell = ids[eligible][np.argmin(offsets[eligible])]
            cells.append(divmod(int(cell), flow.cols))
        try:
            path = route(flow.dem, flow.area.reshape(flow.dem.shape), mask, *cells, trial, grid_m=grid)
        except ValueError as error:
            return {"gridM": grid, "trials": trials, "possibleValleySwitch": True, "failure": str(error)}
        paths.append(np.array(path)[:, ::-1] * grid)
        snaps.append([flow.point(row * flow.cols + col) for row, col in cells])
    coordinates = [flow.point(int(y / grid) * flow.cols + int(x / grid)) for x, y in paths[0]]
    return {"gridM": grid, "trials": trials, "snaps": snaps, "route": coordinates, **compare(*paths),
            "maxTrialToGuideM": round(max(float(separation[tuple((p / grid).astype(int)[:, ::-1].T)].max())
                                          for p in paths), 1)}


def trial(id, width, radius, threshold, drainage, uphill):
    return {"id": id, "corridorHalfWidthM": width, "snapRadiusM": radius,
            "drainageThresholdKm2": threshold, "drainageWeight": drainage, "uphillWeight": uphill}


if __name__ == "__main__":
    lines = json.load(sys.stdin)
    print(json.dumps({
        "arnon": run_trial(lines["arnon"], "arnon", 42,
                           [trial("A", 420, 180, 5, 3.4, 20), trial("B", 850, 220, 12, 4.8, 32)]),
        "hinnom": run_trial(lines["hinnom"], "hinnom", 33,
                            [trial("A", 180, 95, 0.03, 3.4, 20), trial("B", 350, 145, 0.08, 4.8, 32)]),
    }))
