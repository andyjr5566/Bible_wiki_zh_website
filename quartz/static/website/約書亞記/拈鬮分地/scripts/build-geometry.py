"""Convert the fixed sketch coordinates without running its rendering code."""

import ast
import json
import re
from pathlib import Path


SITE = Path(__file__).resolve().parents[1]
PLACE_IDS = {
    "示羅": "place-shiloh",
    "吉甲": "place-gilgal",
    "耶利哥": "place-jericho",
    "耶路撒冷": "place-jerusalem",
    "亭拿西拉": "place-timnath-serah",
    "別是巴": "place-beersheba",
    "米吉多": "place-megiddo",
    "伯善": "place-beth-shean",
    "多珥": "place-dor",
    "以伯蓮": "place-ibleam",
    "隱多珥": "place-en-dor",
    "利善": "place-leshem",
    "迦薩": "place-gaza",
    "亞實突": "place-ashdod",
    "迦特": "place-gath",
    "伯特利": "place-bethel",
    "基述": "place-geshur",
    "瑪迦": "place-maacah",
    "約帕": "place-joppa",
}
UNCONQUERED = {
    "非利士人的全境": ("unconq-philistines", "書13:2"),
    "基述人的全地": ("unconq-geshur", "書13:2"),
    "西頓人之地": ("unconq-sidonians", "書13:4–6"),
    "全利巴嫩": ("unconq-lebanon", "書13:5"),
}
CLANS = {"亞倫": "亞倫子孫", "哥轄": "哥轄其餘的子孫", "革順": "革順", "米拉利": "米拉利"}
SKETCH_NAMES = {"河東": "瑪拿西東", "河西": "瑪拿西西"}


def lonlat(pair):
    lat, lon = pair
    return [lon, lat]


def path(pairs):
    return [lonlat(pair) for pair in pairs]


def ring(pairs):
    line = path(pairs)
    return line if line[-1] == line[0] else [*line, line[0]]


def read_sketch():
    source = (SITE / "示意稿/scripts/scenes.py").read_text(encoding="utf-8-sig")
    fields = {"T", "LABEL", "CLUSTERS", "UNCONQ", "UNCONQ_LABEL", "PLACES", "LEVITE", "RIVERS"}
    return {
        node.targets[0].id: ast.literal_eval(node.value)
        for node in ast.parse(source).body
        if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name)
        and node.targets[0].id in fields
    }


def read_survey():
    design = (SITE / "設計稿.md").read_text(encoding="utf-8-sig")
    section = design.split("### 4.2 ", 1)[1].split("#### 第 8 幕", 1)[0]
    row = section.split("21 組基準座標", 1)[1].splitlines()[1]
    coordinates = [[float(lon), float(lat)] for lat, lon in re.findall(r"\(([\d.]+),\s*([\d.]+)\)", row)]
    if len(coordinates) != 21 or len({tuple(point) for point in coordinates}) != 21:
        raise ValueError("設計稿須列出 21 個不同的勘地停駐點。")
    return coordinates


def build():
    sketch = read_sketch()
    samples = json.loads((SITE / "spec/samples.json").read_text(encoding="utf-8-sig"))
    tribes = {}
    for allotment in samples["allotments"]:
        if allotment["kind"] != "支派":
            continue
        name = allotment["holder"]
        key = SKETCH_NAMES[allotment["bank"]] if name == "瑪拿西" else name
        cluster = key in sketch["CLUSTERS"]
        tribes[allotment["id"]] = {
            "name": name, "kind": "cluster" if cluster else "polygon",
            "ring": [] if cluster else ring(sketch["T"][key]),
            "points": path(sketch["CLUSTERS"][key]) if cluster else [],
            "label": lonlat(sketch["LABEL"][key]),
        }

    levites = []
    place_ids = {**PLACE_IDS, **{row["name"]: row["placeId"] for row in samples["leviteCities"]}}
    for short, rows in sketch["LEVITE"].items():
        grants = [row for row in samples["leviteCities"] if row["clan"] == CLANS[short]]
        for (name, lat, lon), grant in zip(rows, grants, strict=True):
            if name != grant["name"]:
                raise ValueError(f"{short}分城順序不符：{name}／{grant['name']}")
            levites.append({
                "grantId": grant["id"], "name": name, "clan": grant["clan"], "refuge": grant["refuge"],
                "lon": lon, "lat": lat,
            })
    return {
        "version": "v0-schematic",
        "tribes": tribes,
        "unconquered": [
            {"id": UNCONQUERED[name][0], "name": name, "ring": ring(pairs),
             "label": lonlat(sketch["UNCONQ_LABEL"][name]), "ref": UNCONQUERED[name][1]}
            for name, pairs in sketch["UNCONQ"].items()
        ],
        "places": {place_ids[name]: {"name": name, "lon": lon, "lat": lat}
                   for name, (lat, lon) in sketch["PLACES"].items()},
        "levite": levites,
        "rivers": [{"name": name, "line": path(points)} for name, points in sketch["RIVERS"].items()],
        "survey": read_survey(),
    }


if __name__ == "__main__":
    data = build()
    (SITE / "src/data/geometry-v0.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n",
    )
    print(f"geometry-v0.json: {len(data['tribes'])} tribes, {len(data['levite'])} grants, {len(data['survey'])} survey points")
