"""Resolve the three example sets from STEP name, verse and OpenBible candidates."""

import json
import math
import re
import subprocess
from collections import Counter
from pathlib import Path

import yaml

from kanah_terrain import build_river


SITE = Path(__file__).resolve().parents[1]
OPENBIBLE = "openbible"
OPENBIBLE_ALIASES = {"Kiriath-Sepher": "ad2048e", "Kiriath-sannah": "ad2048e"}
DEBIR_EVIDENCE = {"ma06d55": ["debir-rabud", "debir-alternatives", "debir-distinction"],
                  "m6cb30d": ["debir-alternatives"]}

# A short list of plausible locations for each studied entity. All OpenBible
# alternatives remain visible in the data, including proxies and weak matches.
# A tuple identifies a single resolved location under a repeated upstream ID.
PICKS = {
    "place-tappuah-ephraim": ["Tell Abu Zarad"],
    "place-en-tappuah": ["Ein et Tuta"],
    "place-kanah": ["Wadi Qana"],
    "place-beersheba": ["Tel Beer Sheva", "Bir es Seba"],
    "place-moladah": ["Khirbet el Waten"],
    "place-balah": [("another name for Baalah 1", 34.9122, 31.1421)],
    "place-ezem": ["Umm el Azam"],
    "place-eltolad": ["Khirbet Erqa Saqra"],
    "place-hormah": ["Tel Masos", "Tel Halif"],
    "place-ziklag": ["Tell esh Sharia", "Tel Halif"],
    "place-beth-marcaboth": [("another name for Madmannah", 34.9286, 31.3503),
                             ("another name for Madmannah", 34.9332, 31.3728)],
    "place-hazar-susah": ["another name for Sansannah", "Sbalat Abu Susein"],
    "place-sharuhen": ["Tall al Ajjul", "Tel Sharuhen"],
    "place-rimmon-simeon": ["Tel Halif", "Khirbet Umm er Rammamin"],
}

REASONS = {
    "place-tappuah-ephraim": "他普亞城可比定為阿布札拉德酋長遺址。",
    "place-tappuah-land": "書17:8 把城和周圍的地分開記載。",
    "place-en-tappuah": "隱他普亞有一說指今日的 Ein et Tuta 泉。",
    "place-kanah": "加拿河通常比定為今日的加拿旱溪。",
    "place-sea-west": "書16:8 所述的海指地中海。",
    "place-beersheba": "兩處候選在今日別是巴一帶。和合本把示巴列為別名。",
    "place-moladah": "Khirbet el Waten 約在別是巴東方，接近黃迦勒所述方位。",
    "place-hazar-shual": "黃迦勒將哈薩書亞放在別是巴東南方，城址不詳。",
    "place-balah": "有一說把巴拉比定為圖盧默德巴。",
    "place-ezem": "Umm el Azam 位在別是巴東南方，與黃迦勒所載方向相合。",
    "place-eltolad": "Khirbet Erqa Saqra 在 Umm el Azam 西北西方。黃迦勒把伊利多拉放在以森西北西方。",
    "place-bethul": "比土力有數種位置說法，城址不詳。",
    "place-hormah": "Tel Masos 位於別是巴以東。另有一說指 Tel Halif。",
    "place-ziklag": "Tell esh Sharia 約在別是巴西北，另有一說指 Tel Halif。",
    "place-beth-marcaboth": "伯瑪加博可能與麥瑪拿同城。兩處候選都在別是巴北偏東。",
    "place-hazar-susah": "哈薩蘇撒可能與三撒拿同城，另有一說指 Sbalat Abu Susein。",
    "place-beth-lebaoth": "伯利巴勿可能在南地，城址不詳。",
    "place-sharuhen": "沙魯險的兩處候選都在別是巴以西、迦薩以南一帶。",
    "place-ain": "書19:7 分別列出亞因、利門和亞珊。亞因的位置有不同說法。",
    "place-rimmon-simeon": "西緬的利門有一說是 Tel Halif，另一說是附近的 Khirbet Umm er Rammamin。",
    "place-ether": "書19:7 所列的以帖有不同位置說法。",
    "place-ashan": "黃迦勒把書19:7 的亞珊和書15:42 的亞珊視為兩處。西緬的亞珊城址不詳。",
    "place-baalath-beer": "書19:8 又稱這地方為南地的拉瑪。兩家註釋所述方位不同。",
    "place-debir": "華爾頓和《約書亞記研經資料》都把拉布德廢墟列為可能城址。",
}


def read(path):
    return (SITE / path).read_text(encoding="utf-8-sig")


def name_key(name):
    return re.sub(r"[^a-z0-9]", "", re.sub(r" \d+$", "", name.lower()))


def match(place, entries):
    expected = {"sea": "Great Sea"}.get(place["stepEnglish"], place["stepEnglish"])
    verse = f"Josh.{place['ref'][1:].replace(':', '.')}"
    names = [(expected, verse)]
    for alias in place.get("aliases", []):
        alias_name = alias.get("stepEnglish") or "-".join(word["stepEnglish"] for word in alias["stepParts"])
        alias_verse = f"Josh.{alias.get('ref', place['ref'])[1:].replace(':', '.')}"
        names.append((alias_name, alias_verse))
    matched = [(name, reference, [row for row in entries if reference in row["verses"]
                                 and (name_key(row["name"]) == name_key(name)
                                      or row["id"] == OPENBIBLE_ALIASES.get(name))])
               for name, reference in names]
    main = matched[0][2]
    if len(main) != 1:
        return None, matched
    return main[0], matched


def candidate_list(entry):
    results = []
    counts = Counter(item["id"] for item in entry["candidates"])
    counts_at_point = Counter((item["id"], item["lon"], item["lat"]) for item in entry["candidates"])
    for item in entry["candidates"]:
        lonlat = [item["lon"], item["lat"]]
        upstream = item["id"]
        identifier = upstream or entry["id"]
        if counts[upstream] > 1 or not upstream:
            identifier += f"@{lonlat[0]},{lonlat[1]}"
        if counts_at_point[(upstream, *lonlat)] > 1:
            identifier += f":{name_key(item['name'])}"
        evidence = DEBIR_EVIDENCE.get(upstream, []) if entry["id"] == "ad2048e" else []
        results.append({
            "id": identifier, "ancientId": entry["id"], "openBibleId": upstream,
            "name": item["name"], "type": item["type"], "kind": item["kind"],
            "coordinate": lonlat, "score": item["score"],
            "sourceIds": [OPENBIBLE, *(["prose"] if evidence else [])], "evidenceIds": evidence,
        })
    return results


def distance_km(a, b):
    lon_a, lat_a = map(math.radians, a)
    lon_b, lat_b = map(math.radians, b)
    distance = math.sin((lat_b - lat_a) / 2)**2 + math.cos(lat_a) * math.cos(lat_b) * math.sin((lon_b - lon_a) / 2)**2
    return 6371.0088 * 2 * math.asin(math.sqrt(distance))


def locate(candidates, picks, max_span, force=None):
    selected = []
    for pick in picks:
        matches = [item for item in candidates if item["name"] == pick
                   or (item["name"], *item["coordinate"]) == pick]
        if len(matches) == 1:
            selected.extend(matches)
    if force is not None:
        specified = [candidate for candidate in candidates if candidate["name"] == force]
        selected = specified if len(specified) == 1 else []
    span = max((distance_km(a["coordinate"], b["coordinate"]) for a in selected for b in selected), default=0)
    used = []
    coordinate = None
    placement = {"mode": "不詳"}
    if len(selected) >= 2 and span <= max_span:
        weights = [p["score"] for p in selected]
        if any(weight is None or weight <= 0 for weight in weights):
            raise ValueError("A weighted centre needs positive scores for every selected candidate")
        coordinate = [round(sum(p["coordinate"][axis] * weight for p, weight in zip(selected, weights)) / sum(weights), 6)
                      for axis in range(2)]
        used = [p["id"] for p in selected]
        placement = {"mode": "一帶", "candidateIds": used, "spanKm": round(span, 3),
                     "radiusKm": round(max(distance_km(coordinate, p["coordinate"]) for p in selected), 3)}
    elif selected:
        ranked = sorted(selected, key=lambda p: p["score"] if p["score"] is not None else -math.inf, reverse=True)
        if len(ranked) == 1 or ranked[0]["score"] != ranked[1]["score"]:
            best = ranked[0]
            used = [best["id"]]
            coordinate = best["coordinate"]
            placement = {"mode": "點", "candidateId": best["id"]}
    return placement, coordinate, [c["id"] for c in candidates if c["id"] not in used], round(span, 3)


def resolve_places(spec, entries):
    resolved = {}
    for place in spec["places"]:
        identifier = place["id"]
        entry, matches = match(place, entries)
        kind = place.get("kind")
        matching_types = {
            "地區": {"region"}, "河谷": {"river", "valley"}, "海域": {"body of water"},
        }.get(kind, {"spring"} if identifier == "place-en-tappuah" else {"settlement"})
        candidates = [item for item in candidate_list(entry) if item["type"] in matching_types] if entry else []
        force = "Khirbet Rabud" if identifier == spec["debir"]["placeId"] else None
        placement, coordinate, alternatives, span = locate(
            candidates, PICKS.get(identifier, []), spec["candidatePolicy"]["maxMedianSpanKm"], force,
        )
        candidate_ids = [item["id"] for item in candidates]
        if len(candidate_ids) != len(set(candidate_ids)):
            raise ValueError(f"Duplicate candidate IDs for {identifier}")
        resolved[identifier] = {
            **place, "versionId": spec["reconstruction"]["id"],
            "match": {"status": "找到" if candidates else "找不到",
                      "ancientId": entry["id"] if entry else None, "name": entry["name"] if entry else None,
                      "namesAndVerses": [{"name": name, "osis": verse, "ancientIds": [row["id"] for row in rows]}
                                         for name, verse, rows in matches]},
            "candidates": candidates, "placement": placement, "coordinate": coordinate,
            "lon": coordinate[0] if coordinate else None, "lat": coordinate[1] if coordinate else None,
            "credibleSpanKm": span if coordinate else None, "alternativeIds": alternatives,
            "candidateSpanKm": round(max((distance_km(a["coordinate"], b["coordinate"])
                                          for a in candidates for b in candidates), default=0), 3) if candidates else None,
            "confidence": ("中" if identifier in {"place-kanah", "place-tappuah-ephraim", "place-debir",
                                                      "place-beersheba", "place-rimmon-simeon"} else "低")
                          if coordinate else "未定",
            "reason": REASONS[identifier],
        }
    return resolved


def build():
    spec = yaml.safe_load(read("spec/boundaries.yaml"))
    places = resolve_places(spec, json.loads(read("src/data/ob-candidates.json")))
    river_place = places[spec["kanah"]["river"]["placeId"]]
    terrain = build_river(SITE / "collect/terrain-tiles", river_place["coordinate"]) if river_place["coordinate"] else {
        "method": "找不到", "parameters": {}, "tiles": [], "reaches": [],
    }
    kanah = spec["kanah"]
    segments = [
        {**segment, "line": None, "method": segment["drawing"], "robustness": None,
         **({"valleyReachIds": [reach["id"] for reach in terrain["reaches"]]} if segment.get("watercourseId") else {})}
        for segment in kanah["segments"]
    ]
    simeon = spec["simeon"]
    groups = [
        {**group, "points": [{"placeId": identifier, "coordinate": places[identifier]["coordinate"]}
                             for identifier in group["placeIds"]]}
        for group in simeon["groups"]
    ]
    debir = places[spec["debir"]["placeId"]]
    return {
        "version": "v0-trial",
        "sources": spec["reconstruction"]["sources"] + [
            {"id": OPENBIBLE, "name": "OpenBible.info《Bible Geocoding Data》",
             "revision": "7eb18a5ee62f27b9b93bd6689ea272d76dd23b8f", "attribution": "OpenBible.info（CC BY 4.0）",
             "locator": "https://github.com/openbibleinfo/Bible-Geocoding-Data"},
            {"id": "terrain-tiles", "name": "Mapzen Terrain Tiles（AWS Open Data）",
             "revision": "Terrarium zoom 12，瓦片雜湊見加拿河底圖紀錄", "attribution": "Mapzen Terrain Tiles；SRTM／USGS",
             "locator": "https://registry.opendata.aws/terrain-tiles/"},
        ],
        "places": places,
        "kanah": {"id": kanah["id"], "placeId": river_place["id"],
                  "placeIds": list(dict.fromkeys(
                      [note["subject"] for note in kanah["relationNotes"]]
                      + [segment["to"] for segment in segments if segment.get("to")],
                  )),
                  "relationNotes": kanah["relationNotes"], "segments": segments,
                  "river": {"drawSeparately": True, "sourceIds": [OPENBIBLE, "terrain-tiles"], **terrain}},
        "simeon": {"id": simeon["id"], "owner": simeon["owner"], "within": simeon["within"],
                   "groups": groups, "villageExtent": simeon["villageExtent"], "rendering": simeon["rendering"]},
        "debir": {"id": spec["debir"]["id"], "placeId": debir["id"], "candidates": debir["candidates"],
                  "references": spec["debir"]["references"], "context": spec["debir"]["context"],
                  "position": {**debir["placement"], "coordinate": debir["coordinate"],
                               "adoptedCandidateId": debir["placement"].get("candidateId"), "confidence": debir["confidence"]},
                  "alternativeIds": debir["alternativeIds"], "sourceUrl": "https://www.openbible.info/geo/ancient/ad2048e/debir-1"},
    }


if __name__ == "__main__":
    data = build()
    (SITE / "src/data/examples.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8", newline="\n",
    )
    subprocess.run(["node", SITE / "scripts/sync-example-places.mjs"], check=True)
    print(f"examples.json: {len(data['places'])} places across three examples")
