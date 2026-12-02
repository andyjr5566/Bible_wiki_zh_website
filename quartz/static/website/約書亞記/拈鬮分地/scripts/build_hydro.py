"""Build the WGS84 water layer from pinned sources and georeferenced terrain."""

import argparse
from hashlib import sha256
import json
from itertools import pairwise

import numpy as np

from build_elevation import BOUNDS, OUTPUT, SITE, atomic_write
from hydro_reaches import NAMES, RIVERS, WINDOWS
from hydro_terrain import Flow, dead_sea_shore, distance_m, simplify, terrain
from hydro_worldcover import galilee_shore, read_water
from kanah_terrain import route
from render_hydro import render

DATA = SITE / "src/data"
NATURAL_EARTH = SITE / "collect/natural-earth"
OPENBIBLE = SITE / "collect/openbible/ancient.jsonl"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def coordinates(points):
    result = []
    for lon, lat in points:
        point = [round(float(lon), 6), round(float(lat), 6)]
        if not result or point != result[-1]:
            result.append(point)
    return result


def mediterranean_coast():
    # Pinned NE v5.1.2 coastline already clipped by the stage 1 Mapshaper job.
    data = read_json(DATA / "basemap.json")
    chains = [feature["geometry"]["coordinates"] for feature in data["coastline"]["features"]]
    chains.sort(key=lambda points: min(p[0] for p in points))
    chains = [points if points[0][0] <= points[-1][0] else points[::-1] for points in chains]
    coast = chains[0]
    for chain in chains[1:]:
        if coast[-1] != chain[0]:
            raise ValueError("Natural Earth mainland coastline has an unhandled break")
        coast += chain[1:]
    return coast


def shorelines():
    coast = mediterranean_coast()
    galilee = galilee_shore()
    dead, stats = dead_sea_shore()
    print("Dead Sea calibration:", json.dumps(stats), flush=True)
    if min(p[1] for p in dead) > 31.13 or max(p[1] for p in dead) < 31.77:
        raise ValueError("Dead Sea contour does not cover both basins")
    return {
        "mediterranean": [[*coast, [BOUNDS[0], BOUNDS[3]], coast[0]]],
        "galilee": [coordinates(simplify(galilee, 18))],
        "dead-sea": [coordinates(simplify(dead, 20))],
    }, coast


def comparison_jordan():
    raw = read_json(NATURAL_EARTH / "ne_10m_rivers_lake_centerlines.geojson")
    jordan = [part for feature in raw["features"] if feature["properties"]["name"] == "Jordan"
              for part in feature["geometry"]["coordinates"] if len(part) >= 20]
    return dict(zip(("jordan-upper", "jordan-lower"), jordan, strict=True))


def name_records():
    with OPENBIBLE.open(encoding="utf-8") as source:
        places = {item["id"]: item for item in map(json.loads, source)}
    records = {}
    for key, (name, modern, ancient) in NAMES.items():
        # Me-jarkon supplies a candidate for the modern river. Its own ancient
        # record is a distinct place in the gazetteer, so only cite that candidate.
        evidence_id = "a7d1972" if key == "yarkon" else ancient
        modern_matches = [(mid, value) for mid, value in places.get(evidence_id, {}).get("modern_associations", {}).items()
                          if value["name"].casefold() == modern.casefold()]
        evidence = None
        if modern_matches:
            modern_id, match = modern_matches[0]
            point = next((r["lonlat"] for i in places[evidence_id]["identifications"]
                          for r in i.get("resolutions", []) if r.get("modern_basis_id") == modern_id
                          and r.get("lonlat")), None)
            evidence = {"ancientId": evidence_id, "modernId": modern_id, "score": match["score"],
                        "representativePoint": [float(n) for n in point.split(",")] if point else None}
        records[key] = {"name": name, "modernName": modern, "openBibleId": ancient, "openBibleMatch": evidence}
    records["arnon"]["openBibleAliasIds"] = ["af4c2cd"]
    records["zered"]["openBibleAliasIds"] = ["aaa2177"]
    return records


def nearest(point, line):
    x, y = np.asarray(line).T
    scale = np.cos(np.deg2rad(point[1]))
    dx, dy = np.diff(x) * scale, np.diff(y)
    vx, vy = (point[0] - x[:-1]) * scale, point[1] - y[:-1]
    squared = dx * dx + dy * dy
    along = np.clip(np.divide(vx * dx + vy * dy, squared, out=np.zeros_like(dx), where=squared > 0), 0, 1)
    gap = np.hypot(vx - along * dx, vy - along * dy)
    idx = int(gap.argmin())
    return [float(x[idx] + along[idx] * dx[idx] / scale), float(y[idx] + along[idx] * dy[idx])], idx


def ford_distances(points, guide):
    return [distance_m(p, nearest(p, guide)[0]) for p in points]


def intersection(a, b, line):
    """Return the first intersection, traversing from a towards b."""
    c, d = np.asarray(line[:-1]), np.asarray(line[1:])
    u, v, w = np.subtract(b, a), d - c, c - a
    den = u[0] * v[:, 1] - u[1] * v[:, 0]
    with np.errstate(divide="ignore", invalid="ignore"):
        t = (w[:, 0] * v[:, 1] - w[:, 1] * v[:, 0]) / den
        s = (w[:, 0] * u[1] - w[:, 1] * u[0]) / den
    valid = np.flatnonzero((0 <= t) & (t <= 1) & (0 <= s) & (s <= 1))
    if valid.size:
        index = int(valid[np.argmin(t[valid])])
        return tuple((a + t[index] * u).tolist()), index
    return None


def attach_shore(points, shoreline, grid, max_snap=None):
    # Work backwards from the hydrological outlet. Earlier encounters with a
    # lake (e.g. the Dead Sea's north bay) cannot cut an unrelated upstream reach.
    for index in range(len(points) - 2, max(-1, len(points) - 60), -1):
        crossing = intersection(points[index], points[index + 1], shoreline)
        if crossing:
            return [*points[:index + 1], crossing[0]], {"type": "shore", "snapM": 0}
    projected, _ = nearest(points[-1], shoreline)
    gap = float(distance_m(points[-1], projected))
    if gap <= (max_snap or grid * 2):
        return [*points, tuple(projected)], {"type": "shore", "snapM": round(gap)}
    return points, {"type": "gap", "distanceM": round(gap)}


def join_branch(branch, trunk, search_m, snap_m):
    """Trim a tributary at the first local intersection with its receiving line."""
    exact = {point: i for i, point in enumerate(trunk)}
    for index, point in enumerate(branch):
        if point in exact:
            return branch[:index + 1], exact[point], {"type": "confluence", "snapM": 0}
    candidates = [i for i, point in enumerate(branch) if distance_m(point, branch[-1]) <= search_m]
    for index in candidates:
        if not index:
            continue
        crossing = intersection(branch[index - 1], branch[index], trunk)
        if crossing:
            point, segment = crossing
            trunk.insert(segment + 1, point)
            return [*branch[:index], point], segment + 1, {"type": "confluence", "snapM": 0}
    choices = [(i, *nearest(branch[i], trunk)) for i in candidates]
    index, point, segment = min(choices, key=lambda item: distance_m(branch[item[0]], item[1]))
    distance = float(distance_m(branch[index], point))
    if distance <= snap_m:
        point = tuple(point)
        trunk.insert(segment + 1, point)
        return [*branch[:index + 1], point], segment + 1, {"type": "confluence", "snapM": round(distance)}
    return branch, None, {"type": "gap", "distanceM": round(distance)}


def outlet_channel(start, end, controls):
    """Resolve the short regulated reach below the modern Sea of Galilee outlet."""
    grid = 20
    bounds = (35.55, 32.691, 35.591, 32.721)
    dem, lon, lat = terrain("jordan", bounds, grid)
    satellite, (west, north, dx, dy) = read_water(bounds)
    sat_x = ((lon - west) / dx).astype(int)
    sat_y = ((north - lat) / dy).astype(int)
    wet = satellite[sat_y[:, None], sat_x[None, :]]
    grid_x, grid_y = np.meshgrid(np.arange(len(lon)), np.arange(len(lat)))
    reference = [(float(np.interp(p[0], lon, np.arange(len(lon)))),
                  float(np.interp(p[1], lat[::-1], np.arange(len(lat))[::-1]))) for p in [start, *controls, end]]
    dist = np.full(dem.shape, np.inf)
    for (x, y), (xx, yy) in pairwise(reference):
        vx, vy = xx - x, yy - y
        fraction = np.clip(((grid_x - x) * vx + (grid_y - y) * vy) / (vx * vx + vy * vy), 0, 1)
        dist = np.minimum(dist, np.hypot(grid_x - x - fraction * vx, grid_y - y - fraction * vy) * grid)
    # The WorldCover observations are sparse here. Use elevation and gentle
    # distance to the modern corridor in the intervening dry cells.
    cell = lambda p: (round(p[1]), round(p[0]))
    params = {"drainageWeight": 5.0, "drainageThresholdKm2": 1.0, "uphillWeight": 18.0}
    support = np.where(wet, 20.0, np.maximum(0.01, 1 - dist / 390))
    path = route(dem, support, dist < 390, cell(reference[0]), cell(reference[-1]), params, grid)
    points = [(float(lon[col]), float(lat[row])) for row, col in path]
    return [start, *points[1:-1], end]


def open_flow(window, waters, cache=False):
    name, bounds, grid = WINDOWS[window]
    layers = {river.get("water") for river in RIVERS if river["window"] == window}
    rings = [ring for layer in sorted(layers - {None}) for ring in waters[layer]]
    recipe = json.dumps([name, bounds, grid, rings,
                         read_json(OUTPUT / "manifest.json")["rasters"][name]["sha256"]]).encode()
    for filename in ("hydro_terrain.py", "kanah_terrain.py"):
        recipe += (SITE / "scripts" / filename).read_bytes()
    fingerprint = sha256(recipe).hexdigest()[:12]
    memory = OUTPUT / f"flow-{window}-{fingerprint}.npz"
    if cache and memory.exists():
        flow = Flow.__new__(Flow)
        with np.load(memory) as stored:
            flow.__dict__.update({key: value.item() if value.ndim == 0 else value for key, value in stored.items()})
        return flow
    flow = Flow(name, bounds, grid, rings)
    if cache:
        np.savez_compressed(memory, **flow.__dict__)
    return flow


def extract(flow, spec):
    path = flow.choose(spec["seed"], spec["radius"], spec["minimumArea"], spec["target"], spec["targetRadius"],
                       spec.get("followToOutlet", False))
    if spec["upstreamArea"] is not None:
        clip = None
        if spec["id"] == "hinnom":
            clip = lambda point: point[1] <= 31.777
        upstream = flow.upstream(path[0], spec["upstreamArea"], clip=clip)
        path = [*upstream[:0:-1], *path]
    points = [flow.point(cell) for cell in path]
    return points, {"cells": len(path), "endAreaKm2": round(float(flow.area[path[-1]]), 1),
                    "lengthKm": round(float(sum(distance_m(a, b) for a, b in pairwise(points))) / 1000, 2)}


def reaches(waters, selected, cache):
    groups = dict.fromkeys(spec["window"] for spec in RIVERS if spec["id"] in selected)
    result = {}
    for window in groups:
        flow = open_flow(window, waters, cache)
        for spec in (item for item in RIVERS if item["window"] == window and item["id"] in selected):
            key = spec["id"]
            try:
                points, stats = extract(flow, spec)
                result[key] = (points, stats)
                print(key, coordinates([points[0], points[-1]]), stats, flush=True)
            except ValueError as error:
                print(key, str(error), flush=True)
        del flow
    return result


def split_by_meridian(path, longitude):
    return next(i for i, point in enumerate(path) if point[0] <= longitude)


def sections(key, path, cuts, protected, grid):
    result = []
    limits = [(*cut, grid) if len(cut) == 2 else cut for cut in cuts]
    limits.append((len(path) - 1, None, grid))
    for index, ((start, confidence, section_grid), (end, _, _)) in enumerate(pairwise(limits), 1):
        if start >= end:
            raise ValueError(f"{key}: invalid or empty reach at {start}")
        joints = [start, *sorted(i for i in protected if start < i < end), end]
        line = []
        tolerance = min(62, max(14, section_grid * 0.60))
        for first, last in pairwise(joints):
            part = simplify(path[first:last + 1], tolerance)
            line += part if not line else part[1:]
        result.append({"id": f"{key}-{index:02}", "confidence": confidence,
                       "gridM": section_grid, "simplificationM": tolerance, "coordinates": coordinates(line)})
    return result


def point_label(name_record, river):
    match = name_record["openBibleMatch"]
    point = match and match["representativePoint"]
    if point:
        closest = min(river, key=lambda vertex: distance_m(vertex, point))
        if distance_m(closest, point) < 4500:
            return coordinates([closest])[0]
    return coordinates([river[len(river) // 2]])[0]


def build(waters, coast):
    specs = {river["id"]: river for river in RIVERS}
    traces = reaches(waters, set(specs), False)
    if traces.keys() != specs.keys():
        raise ValueError(f"Missing traces: {sorted(specs.keys() - traces.keys())}")
    names = name_records()
    guide = comparison_jordan()
    paths = {key: list(trace[0]) for key, trace in traces.items()}
    diagnostics = {key: trace[1] for key, trace in traces.items()}
    outlets = {}
    for key, spec in specs.items():
        key_water = spec.get("water")
        if key_water:
            shoreline = coast if key_water == "mediterranean" else waters[key_water][0]
            limit = 350 if key == "arish" else None
            paths[key], outlets[key] = attach_shore(paths[key], shoreline, WINDOWS[spec["window"]][2], limit)

    for key in guide:
        gaps = ford_distances(paths[key], guide[key])
        diagnostics[key]["naturalEarthDeviationM"] = {"median": round(float(np.median(gaps))),
                                                      "p95": round(float(np.percentile(gaps, 95)))}
    modern_lake = waters["galilee"][0]
    natural_earth_lake = next(f["geometry"]["coordinates"][0] for f in
                              read_json(NATURAL_EARTH / "ne_10m_lakes.geojson")["features"]
                              if f["properties"]["name"] == "Sea of Galilee")
    deviation = ford_distances(modern_lake, natural_earth_lake)
    diagnostics["galilee"] = {"naturalEarthDeviationM": {"median": round(float(np.median(deviation))),
                                                        "p95": round(float(np.percentile(deviation, 95)))}}
    # The water class identifies the western Degania outlet. A terrain path
    # in the narrow regulated corridor joins it to the downstream D8 channel.
    start, _ = nearest((35.5748, 32.7099), modern_lake)
    anchor = paths["jordan-lower"][0]
    bridge = outlet_channel(tuple(start), anchor, [(35.5738, 32.7092), (35.5678, 32.7058)])
    paths["jordan-lower"] = bridge[:-1] + paths["jordan-lower"]
    diagnostics["jordan-lower"]["galileeOutletMethod"] = "dem-corridor-worldcover"

    yarmouk_lower = paths.pop("yarmouk-lower")
    yarmouk_upper, seam, seam_receipt = join_branch(paths["yarmouk"], yarmouk_lower, 3500, 170)
    if seam is None:
        raise ValueError(f"Yarmouk zoom 10 to zoom 12 seam: {seam_receipt}")
    paths["yarmouk"] = yarmouk_upper[:-1] + yarmouk_lower[seam:]
    diagnostics["yarmouk"]["zoomTransition"] = seam_receipt
    for child, parent, search, snap in (
        ("yarmouk", "jordan-lower", 1300, 100),
        ("jabbok", "jordan-lower", 2400, 150),
        ("kanah", "yarkon", 5000, 70),
    ):
        paths[child], _, outlets[child] = join_branch(paths[child], paths[parent], search, snap)
        if outlets[child]["type"] == "confluence":
            outlets[child]["to"] = parent
    protected = {key: set() for key in paths}
    for key, connection in outlets.items():
        if connection["type"] == "confluence":
            parent = connection["to"]
            protected[parent].add(paths[parent].index(paths[key][-1]))
    cuts = {
        "jordan-upper": [(0, "medium")],
        "jordan-lower": [(0, "low", 20), (len(bridge) - 1, "medium")],
        "kanah": [(0, "medium"), (split_by_meridian(paths["kanah"], 34.952), "low"),
                  (split_by_meridian(paths["kanah"], 34.933), "medium")],
        "yarmouk": [(0, "medium"), (len(yarmouk_upper) - 1, "medium", 38),
                    (split_by_meridian(paths["yarmouk"], 35.62), "low", 38)],
        "zered": [(0, "medium"), (split_by_meridian(paths["zered"], 35.50), "low")],
        "hinnom": [(0, "low")],
    }
    for key in ("kishon", "yarkon", "sorek", "arish"):
        grid = WINDOWS[specs[key]["window"]][2]
        cuts[key] = [(0, "medium"), (max(1, len(paths[key]) - int(2800 / grid)), "low")]
    # Bundle sections at their shared vertex so the data can serve both display
    # and boundary workflows. Low-confidence sections remain independently styled.
    lines = {key: sections(key, points, cuts.get(key, [(0, "medium")]), protected[key],
                           WINDOWS[specs[key]["window"]][2]) for key, points in paths.items()}
    features = []
    for key, name in names.items():
        if key in waters:
            water_line = coast if key == "mediterranean" else waters[key][0]
            method, source_ids = {
                "mediterranean": ("natural-earth", ["natural-earth", "openbible"]),
                "galilee": ("worldcover-natural-earth-checked", ["worldcover", "natural-earth", "openbible"]),
                "dead-sea": ("dem-contour-historical-water", ["terrain", "landsat1972", "openbible"]),
            }[key]
            props = {**name, "kind": "shoreline", "method": method, "sources": source_ids,
                     "confidence": "medium" if key == "dead-sea" else "high",
                     "labelPoint": name["openBibleMatch"]["representativePoint"],
                     "waterMask": waters[key][0]}
            if key == "dead-sea":
                props["contourElevationM"] = -395
            geometry = {"type": "LineString", "coordinates": water_line}
        else:
            parts = ["jordan-upper", "jordan-lower"] if key == "jordan" else [key]
            line_reaches = [section for part in parts for section in lines[part]]
            method = "dem-natural-earth-checked" if key == "jordan" else "dem-d8"
            source_ids = ["terrain", "natural-earth", "worldcover"] if key == "jordan" else ["terrain"]
            if name["openBibleId"] or name["openBibleMatch"]:
                source_ids.append("openbible")
            props = {**name, "kind": "valley" if key in {"sorek", "hinnom"} else "river",
                     "method": method, "sources": source_ids,
                     "confidence": "low" if key in {"arish", "hinnom"} else "medium",
                     "labelPoint": point_label(name, paths[parts[-1]]),
                     "reaches": [{k: v for k, v in section.items() if k != "coordinates"} for section in line_reaches]}
            geometry = {"type": "MultiLineString", "coordinates": [r["coordinates"] for r in line_reaches]}
        features.append({"type": "Feature", "id": key, "properties": props, "geometry": geometry})

    source_index = {
        "terrain": {"name": "Mapzen Terrain Tiles (AWS Open Data)", "url": "https://registry.opendata.aws/terrain-tiles/"},
        "natural-earth": {"name": "Natural Earth 1:10m", "version": "5.1.2", "license": "Public Domain",
                          "url": "https://www.naturalearthdata.com/about/terms-of-use/"},
        "openbible": {"name": "OpenBible.info Bible Geocoding Data", "version": "7eb18a5ee62f27b9b93bd6689ea272d76dd23b8f",
                      "license": "CC BY 4.0", "url": "https://github.com/openbibleinfo/Bible-Geocoding-Data"},
        "worldcover": {"name": "ESA WorldCover 10 m 2021", "version": "v200", "license": "CC BY 4.0",
                       "attribution": "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium",
                       "url": "https://doi.org/10.5281/zenodo.7254221"},
        "landsat1972": {"name": "NASA Earth Observatory / USGS Landsat 1", "version": "1972-09-15",
                        "license": "U.S. Government public domain",
                        "attribution": "Robert Simmon, NASA Earth Observatory, using Landsat data from the U.S. Geological Survey",
                        "url": "https://science.nasa.gov/earth/earth-observatory/the-dead-sea-77592/"},
    }
    dataset = {"type": "FeatureCollection", "version": 1, "bbox": BOUNDS, "sources": source_index, "features": features}
    atomic_write(DATA / "hydro.json", (json.dumps(dataset, ensure_ascii=False, separators=(",", ":")) + "\n").encode())
    audit = {"outlets": outlets, "extraction": diagnostics, "controls": RIVERS, "windows": WINDOWS}
    audit_path = SITE / "tools/out/P2A/hydro-check.json"
    audit_path.parent.mkdir(parents=True, exist_ok=True)
    atomic_write(audit_path, (json.dumps(audit, indent=2) + "\n").encode())
    print("Outlets:", json.dumps(outlets), flush=True)
    print("Comparison:", json.dumps({k: diagnostics[k] for k in [*guide, "galilee"]}), flush=True)
    render(waters, coast, [section for group in lines.values() for section in group], MAP_LABELS)


MAP_LABELS = {
    "overview": [("Mediterranean Sea", (34.35, 32.57), (-55, 0)),
                 ("Sea of Galilee", (35.63, 32.825), (10, 2)),
                 ("Salt Sea", (35.49, 31.55), (16, -5)),
                 ("Jordan", (35.54, 32.38), (-62, -3)),
                 ("Yarmouk", (35.86, 32.73), (0, -22)),
                 ("Jabbok", (35.86, 32.20), (4, -20)),
                 ("Arnon", (35.89, 31.42), (4, -22)),
                 ("Zered", (35.77, 30.95), (8, -20)),
                 ("Kishon", (35.18, 32.63), (-39, -14)),
                 ("Yarkon", (34.83, 32.10), (-54, -3)),
                 ("Kanah", (35.17, 32.17), (0, -20)),
                 ("Sorek", (34.92, 31.77), (-15, 13)),
                 ("Besor", (34.70, 31.22), (-11, 10)),
                 ("Wadi al Arish", (34.05, 30.64), (15, 0))],
    "jordan": [("Hula Valley", (35.60, 33.05), (24, -28)),
               ("Sea of Galilee", (35.575, 32.814), (-42, -3)),
               ("Degania outlet", (35.566, 32.70), (-119, -12)),
               ("Yarmouk", (35.65, 32.679), (10, -19)),
               ("Lower Jordan", (35.56, 32.42), (-112, -4)),
               ("Jabbok", (35.63, 32.18), (6, -22)),
               ("Salt Sea", (35.56, 31.761), (14, 4))],
    "kanah": [("Mediterranean", (34.762, 32.155), (0, 0)),
              ("Yarkon", (34.832, 32.107), (0, 12)),
              ("Wadi Qana", (35.078, 32.142), (2, -27)),
              ("Confluence", (34.893, 32.125), (-28, -29))],
    "arnon": [("Salt Sea", (35.531, 31.472), (-4, 0)),
              ("Wadi Mujib", (35.633, 31.456), (0, 23)),
              ("Mujib Dam reach", (35.818, 31.401), (0, -30))],
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--diagnose", nargs="+", metavar="REACH",
                        help="preview selected raster traces using disposable flow caches")
    args = parser.parse_args()
    waters, coast = shorelines()
    if args.diagnose:
        selected = {spec["id"] for spec in RIVERS} if args.diagnose == ["all"] else set(args.diagnose)
        traces = reaches(waters, selected, True)
        result = {key: [coordinates(simplify(points, 24)), stats] for key, (points, stats) in traces.items()}
        atomic_write(OUTPUT / "diagnostic.json", json.dumps(result).encode())
        return
    build(waters, coast)


if __name__ == "__main__":
    main()
