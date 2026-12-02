"""Assemble offline city evidence and publish reviewed, pending recommendations."""

import argparse
import csv
from difflib import SequenceMatcher
import html
from io import TextIOWrapper
import json
from math import asin, cos, radians, sin, sqrt
from pathlib import Path
import re
import statistics
import unicodedata
from zipfile import ZipFile


SITE = Path(__file__).resolve().parents[1]
VAULT = SITE.parents[3]
CANDIDATE_PATH = SITE / "evidence/位置候選.json"
REFERENCE = SITE / "collect/reference/data"
PREFIXES = {"CT": "ccbiblestudy_CT", "GT": "ccbiblestudy_GT", "KC": "kingcomments", "BH": "biblehub_study"}
BOOKS = {"書": ("joshua", "Josh", "Jos"), "士": ("judges", "Judg", "Jdg"), "代上": ("1chronicles", "1Chr", "1Ch")}
PLACE_WORDS = r"位於|在今|現今|直到|以東|以西|以南|以北|方約|遺址|廢墟|遺跡|不詳|不明|考證|辨認|可能是|大概是|推測|同一|不同於|之別|今為|不確定|地點|西岸|東岸|南岸|北岸|modern|identified|archaeolog|site of|likely near|located|probably|location|uncertain|ruins"
TAG = re.compile(r"<[^>]+>")


def read(path):
    return json.loads((SITE / path).read_text(encoding="utf-8-sig"))


def norm(value):
    value = unicodedata.normalize("NFKD", value).lower().replace("’", "'")
    value = "".join(c for c in value if not unicodedata.combining(c))
    words = re.findall(r"[a-z0-9]+", value)
    return "".join(w for w in words if w not in {
        "tel", "tell", "tall", "khirbet", "khirbat", "khurbat", "kh", "k", "hirbet",
        "el", "al", "ad", "ed", "es", "ez", "et", "en", "er", "ash", "an",
    })


def variants(value):
    return {norm(v) for v in re.split(r"[/;|,()]| – ", value) if len(norm(v)) >= 3}


def near_names(a, b):
    return any(x == y or (min(len(x), len(y)) >= 6 and abs(len(x) - len(y)) <= 2 and
                         SequenceMatcher(None, x, y).ratio() >= 0.86) for x in a for y in b)


def km(a, b):
    x, y, u, v = map(radians, (*a, *b))
    return 12742 * asin(sqrt(sin((y - v) / 2) ** 2 + cos(y) * cos(v) * sin((x - u) / 2) ** 2))


def verse(ref):
    m = re.fullmatch(r"(書|士|代上)(\d+):(\d+)", ref)
    return (m[1], int(m[2]), int(m[3])) if m else None


def csv_from(zip_file, ending):
    name, = (name for name in zip_file.namelist() if name.endswith(ending))
    return csv.DictReader(TextIOWrapper(zip_file.open(name), encoding="utf-8-sig", newline=""))


def local_references():
    pleiades = {}
    with ZipFile(REFERENCE / "pleiades-datasets-4.1.zip") as archive:
        for row in csv_from(archive, "/gis/places.csv"):
            if not row["representative_longitude"] or not row["representative_latitude"]:
                continue
            point = [float(row["representative_longitude"]), float(row["representative_latitude"])]
            if 32 < point[0] < 38.5 and 28 < point[1] < 36:
                pleiades[row["id"]] = [row["title"], point, variants(row["title"]), row["location_precision"]]
        for row in csv_from(archive, "/gis/names.csv"):
            if row["place_id"] in pleiades:
                for column in ("title", "romanized_form_1", "romanized_form_2", "romanized_form_3"):
                    pleiades[row["place_id"]][2].update(variants(row[column]))
    iron = []
    with ZipFile(REFERENCE / "villages-to-empire-dataset-1.2.zip") as archive:
        for row in csv_from(archive, "/archaeo_sites.csv"):
            if "Iron Age" not in row["Period"] or not row["Longitude"] or not row["Latitude"]:
                continue
            names = variants("|".join(row[col] for col in ("Name", "NameAlt", "AncientName")))
            fields = {k: row[k] for k in ("SiteID", "Name", "Period", "LocQual", "Source", "Pages")}
            iron.append(([float(row["Longitude"]), float(row["Latitude"])], names, fields))
    return pleiades, iron


def tipnr_index():
    index = {}
    for n, line in enumerate((REFERENCE / "tipnr.txt").read_text(encoding="utf-8-sig").splitlines(), 1):
        fields = line.split("\t")
        if len(fields) < 5 or not fields[0].startswith("– ") or "@" not in fields[1]:
            continue
        name = fields[1].split("@")[0]
        pos = fields[2].split("«")[0]
        for ref in re.findall(r"\b(?:Jos|Jdg|1Ch)\.\d+\.\d+", fields[4]):
            key = (ref, norm(name))
            index.setdefault(key, []).append({"line": n, "entity": fields[1], "strong": pos})
    return index


def get_candidates(place, compact, raw, by_verse, place_refs, primary):
    ob_id = place.get("ob")
    if not ob_id:
        for refs in ([primary], place_refs):
            matches = {r["id"] for target in refs for r in by_verse.get(target, ())
                       if norm(re.sub(r" \d+$", "", r["friendly_id"])) == norm(place["step"])}
            if len(matches) == 1:
                ob_id, = matches
                break
    source = raw.get(ob_id, {})
    source_refs = {r["osis"] for r in source.get("verses", ())}
    exact = sorted(source_refs.intersection(place_refs))
    if not exact:
        return ob_id, exact, []
    compact_rows = {(r["id"], r["type"], r["name"]):r for r in compact.get(ob_id, {}).get("candidates", ())}
    candidates = {}
    for identification in source.get("identifications", ()):
        label = html.unescape(TAG.sub("", identification["description"]))
        for r in identification.get("resolutions", ()):
            if not r.get("lonlat"):
                continue
            point = [round(float(v), 6) for v in r["lonlat"].split(",")]
            site = html.unescape(TAG.sub("", r.get("description", label)))
            id = r.get("modern_basis_id") or identification["id"]
            paired = compact_rows.get((identification["id"], r["type"], label), {})
            score = paired.get("score", identification.get("score", {}).get("time_total"))
            record = {"id": id, "label": label, "site": site, "coordinate": point, "type": r["type"],
                      "geometry": r.get("lonlat_type", "point"), "score": score, "landOrWater": r.get("land_or_water"),
                      "identificationId": identification["id"]}
            key = (id, tuple(point))
            if key not in candidates or sort_score(record) > sort_score(candidates[key]):
                candidates[key] = record
    return ob_id, exact, sorted(candidates.values(), key=sort_score, reverse=True)


def sort_score(row):
    return row["score"] if row["score"] is not None else -10000


def add_crosschecks(candidates, place, pleiades, iron):
    ancient = variants(place["step"] or "")
    for row in candidates:
        point = row["coordinate"]
        site = variants(row["site"]) | variants(row["label"])
        cross = []
        for id, (title, target, names, precision) in pleiades.items():
            if abs(point[0] - target[0]) > .05 or abs(point[1] - target[1]) > .04:
                continue
            d = km(point, target)
            if d <= 4 and precision != "rough" and near_names(site | ancient, names):
                cross.append({"id": id, "title": title, "coordinate": target, "distanceKm": round(d, 2)})
        if cross:
            row["pleiades"] = sorted(cross, key=lambda r: r["distanceKm"])
        matches = []
        for target, names, record in iron:
            if (abs(point[0] - target[0]) <= .014 and abs(point[1] - target[1]) <= .010
                    and km(point, target) <= 1 and near_names(site | ancient, names)):
                matches.append({**record, "distanceKm": round(km(point, target), 2)})
        if matches:
            row["iron"] = matches


def chinese_number(text):
    numerals = {c: i for i, c in enumerate("零一二三四五六七八九")}
    if "十" in text:
        left, right = text.split("十")
        return 10 * numerals.get(left, 1) + numerals.get(right, 0)
    return int(text) if text.isascii() else numerals.get(text)


def commentary_index(places):
    all_paths = {}
    for place in places:
        for ref in place["allRefs"]:
            key = verse(ref)
            if not key:
                continue
            book, chapter, _ = key
            for source, prefix in PREFIXES.items():
                path = VAULT / "raw_data" / f"{prefix}_{BOOKS[book][0]}_{chapter}.txt"
                if path.exists():
                    all_paths[(source, book, chapter)] = path
    cache = {}
    for (source, book, chapter), path in all_paths.items():
        start = end = 0
        entries = []
        previous_heading = ""
        for index, raw in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
            heading = re.match(r"^【(?:書|士|代上)([一二三四五六七八九十]+|[0-9]+:)(\d+)(?:[～~–－-](\d+))?", raw)
            english_heading = re.match(r"^(?:Joshua|Judges|1 Chronicles) \d+:(\d+)$", raw)
            kc_heading = re.match(r"^(\d+)(?:\s*-\s*(\d+))?\s+[A-Z]", raw)
            if heading and source in ("CT", "GT"):
                c = chinese_number(heading[1].rstrip(":"))
                if c == chapter:
                    start, end = int(heading[2]), int(heading[3] or heading[2])
            elif source == "BH" and english_heading:
                start = end = int(english_heading[1])
                previous_heading = ""
                continue
            elif source == "KC" and kc_heading:
                start, end = int(kc_heading[1]), int(kc_heading[2] or kc_heading[1])
            if start and raw.strip() and not raw.startswith(("〔原文字義〕", "〔靈意註解〕")):
                entries.append((index, start, end, raw, previous_heading))
            if source == "BH" and raw.strip():
                previous_heading = raw.strip()
        cache[(source, book, chapter)] = (path, entries)
    return cache


def pick_quotes(place, cache):
    result = []
    chinese_names = sorted({place["name"], *place.get("aliases", ())}, key=len, reverse=True)
    eng = re.sub(r"[^a-zA-Z0-9 -]", "", place["step"] or "").strip()
    english_name = re.compile(r"\b" + re.escape(eng) + r"\b", re.I) if eng else None
    geo = re.compile(PLACE_WORDS, re.I)
    for ref in place["allRefs"]:
        key = verse(ref)
        if not key:
            continue
        book, chapter, v = key
        for source in PREFIXES:
            found = cache.get((source, book, chapter))
            if not found:
                continue
            path, rows = found
            hits = []
            for line, start, end, text, heading in rows:
                if not start <= v <= end:
                    continue
                if source in ("CT", "GT"):
                    for name in chinese_names:
                        # Keep the named clause and its complete source line in the receipt.
                        target = re.search(r"[『「“‘]" + re.escape(name) + r"[』」”’](?:[：:]|(?=.{0,5}(?:位於|在|大概|可能|是)))", text)
                        if not target:
                            continue
                        clause = re.split(r"[；;]|[『「“‘][\u4e00-\u9fff]{1,8}[』」”’][：:]", text[target.start()+len(target[0]):], maxsplit=1)[0]
                        if geo.search(clause):
                            hits.append((line, text, target[0] + clause))
                            break
                    else:
                        if source == "GT" and any(name in text for name in chinese_names) and geo.search(text) and (
                            re.search(r"遺址|廢墟|考證|辨認|位置不明|地點不詳|即今|現今", text)
                            and not re.match(r"^●[「『]", text)
                        ):
                            hits.append((line, text, text))
                elif (english_name and (english_name.search(text) or (source == "BH" and english_name.search(heading)))
                        and geo.search(text) and len(text) > 35 and not re.match(r"^(?:Jos|Jdg|1Ch) \d", text)):
                    hits.append((line, text, text))
            for line, text, clause in hits:
                if any(r["line"] == line and r["file"].endswith(path.name) for r in result):
                    continue
                author = re.split(r"──|――|——|－－", text)
                result.append({"ref": ref, "source": source, "author": author[-1].strip() if len(author) > 1 else None,
                               "file": f"raw_data/{path.name}", "line": line, "quote": text, "clause": clause})
    return result


def collect():
    existing = read("evidence/位置候選.json")
    known = {row["id"]: row for row in existing["places"] if row.get("batch") != "P2B3"}
    places = {row["id"]: row for row in read("spec/places.yaml")["places"]}
    groups = {}
    for group in read("spec/lists/cities.yaml")["groups"]:
        for row in group["cities"]:
            groups.setdefault(row["placeId"], []).append(
                {"id": group["id"], "tribeId": group["tribeId"], "ref": row["ref"], "name": group["name"]})
    targets = [places[id] for id in groups if id not in known or not known[id]["proposal"].get("coordinate")]
    compact = {row["id"]:row for row in read("src/data/ob-candidates.json")}
    raw = {}
    by_verse = {}
    for line in (SITE / "collect/openbible/ancient.jsonl").read_text(encoding="utf8").splitlines():
        row = json.loads(line)
        raw[row["id"]] = row
        for ref in row.get("verses", ()):
            by_verse.setdefault(ref["osis"], []).append(row)
    pleiades, iron = local_references()
    index = tipnr_index()
    commentary = commentary_index(targets)
    step_lines = {}
    result = []
    for row in targets:
        refs = [verse(s) for s in row["allRefs"] if verse(s)]
        ob_refs = [f"{BOOKS[b][1]}.{c}.{v}" for b, c, v in refs]
        primary = verse(row.get("stepSource", {}).get("ref", ""))
        primary = f"{BOOKS[primary[0]][1]}.{primary[1]}.{primary[2]}" if primary else ob_refs[0]
        ob, exact, options = get_candidates(row, compact, raw, by_verse, ob_refs, primary)
        add_crosschecks(options, row, pleiades, iron)
        entry = row.get("stepSource")
        token = ""
        if entry:
            path = entry["file"]
            file = VAULT / path
            if file.exists():
                if path not in step_lines:
                    step_lines[path] = file.read_text(encoding="utf-8-sig").splitlines()
                line = step_lines[path][entry["line"] - 1]
                match = re.search(r"\bH\d{4}[A-Z]?", line)
                token = match[0] if match else ""
        tipnr = {}
        for b, c, v in refs:
            ref = f"{BOOKS[b][2]}.{c}.{v}"
            for (hit_ref, name), hits in index.items():
                if hit_ref == ref and (name == norm(row["step"] or "") or
                        (token and any(hit["strong"] == token for hit in hits))):
                    tipnr.update({hit["line"]: hit for hit in hits if name == norm(row["step"] or "") or hit["strong"] == token})
        result.append({
            "id": row["id"], "name": row["name"], "category": row["category"], "refs": row["allRefs"],
            "openBible": ob, "openBibleRefs": exact, "step": {"source":entry, "strong":token, "tipnr": list(tipnr.values())},
            "groups": groups[row["id"]], "candidates": options, "commentary": pick_quotes(row, commentary),
            "batch": "P2B3", "reviewStatus": "pending",
            **({"priorDecision": "暫留名冊"} if row["id"] in known else {}),
        })
    return result


def in_ring(point, ring):
    x, y = point
    hits = 0
    for a, b in zip(ring, ring[1:]):
        if (a[1] > y) != (b[1] > y) and x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]):
            hits += 1
    return hits % 2 == 1


def is_water(point, masks):
    return any(in_ring(point, ring) for ring in masks)


def print_review(rows, path):
    lines = []
    for i, r in enumerate(rows, 1):
        tools = " ".join(f"{c['id']} {c['site']} {c['score']} ({c['coordinate'][0]:.3f},{c['coordinate'][1]:.3f})"
                         + (" P:" + "/".join(p["title"] for p in c["pleiades"]) if c.get("pleiades") else "")
                         + (" I:" + "/".join(set(p["Name"] for p in c["iron"])) if c.get("iron") else "")
                         + (f" [{c['type']}]" if c["type"] != "settlement" else "")
                         + (" 水" if c.get("waterMask") else "") for c in r["candidates"][:5])
        notes = [f"{c['source']}{c['line']} {c['clause'][:150]}" for c in r["commentary"] if c["source"] in ("CT", "GT")]
        lines.append(f"{i:03d} {r['id'][6:]} {r['name']} {r['groups'][0]['id']} {tools}\n    " + " | ".join(notes[:3]))
    path.write_text("\n".join(lines) + "\n", encoding="utf8")


def water_masks():
    return [f["properties"]["waterMask"] for f in read("src/data/hydro.json")["features"] if "waterMask" in f["properties"]]


def display_point(option):
    return (option["type"] == "settlement" and not option["waterMask"] and option["landOrWater"] != "water"
            and not re.search(r"^(within|along|in the region|near)\b", option["site"], re.I))


def decisions(rows, masks):
    path = SITE / "scripts/city-placement-review.tsv"
    reviewed = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        id, order, reason = line.split("|", 2)
        if id in reviewed:
            raise ValueError(f"Duplicate review: {id}")
        reviewed["place-" + id] = ([int(rank) for rank in order.split(",") if rank != "0"], reason)
    invalid_keys = reviewed.keys() - {r["id"] for r in rows}
    if invalid_keys:
        raise ValueError(f"Unknown review IDs: {invalid_keys}")
    for row in rows:
        options = row["candidates"]
        ranks, reason = reviewed.get(row["id"], ([], ""))
        selected = [options[rank-1] for rank in ranks]
        proposal = {"mode": "待定位", "adopted": [], "reason": reason}
        if selected:
            if not all(display_point(option) for option in selected):
                raise ValueError(f"Selected water, non-settlement or area-only proxy: {row['id']}")
            points = [r["coordinate"] for r in selected]
            span = max(km(a, b) for a in points for b in points)
            if span > 25:
                raise ValueError(f"Do not merge distant sites: {row['id']} ({span:.2f} km)")
            point = [round(statistics.median(axis), 6) for axis in zip(*points)]
            if is_water(point, masks):
                raise ValueError(f"Median falls in water: {row['id']}")
            proposal.update({"mode": "一帶" if len(points) > 1 else "點", "adopted": [r["id"] for r in selected],
                             "labels": [r["site"] for r in selected], "coordinate": point, "spanKm": round(span, 2)})
        elif not reason:
            land = [option for option in options if display_point(option)]
            if not options:
                reason = "同經節的資料沒有可核對的城址座標，仍留經文及註釋所指一帶。"
            elif not land and any(option["waterMask"] for option in options):
                reason = "現有具座標說中包含水面位置，缺可採的陸地城址。"
            elif not land:
                reason = "候選只給方圓或地物的代表位置，城址仍待定位。"
            elif any(re.search(r"確實地點不詳|位置不明|地點不詳|確切位置不明", r["clause"])
                     for r in row["commentary"] if r["source"] in ("CT", "GT")):
                reason = "註釋保留城址未明。具名候選與城名的對應仍待查，方位資料列在原句。"
            elif len(land) > 1:
                spread = max(km(a["coordinate"], b["coordinate"]) for a in land for b in land)
                reason = ("多個具名候選跨距超過二十五公里，現有方位或遺址證據不足以選一說。"
                          if spread > 25 else "候選雖在同一帶，尚無足以採納的城址辨認，保留各原點。")
            else:
                reason = "保留具名候選。這一址與經文地名的對應仍缺可核實的方位或具名辨認。"
            proposal["reason"] = reason
        row["proposal"] = proposal


def check_distances(rows, existing, masks):
    places = {r["id"]: r for r in [*existing, *rows]}
    listed = {}
    for group in read("spec/lists/cities.yaml")["groups"]:
        for item in group["cities"]:
            id = item["placeId"]
            p = places[id]["proposal"].get("coordinate")
            if p and not is_water(p, masks):
                listed.setdefault(group["tribeId"], {})[id] = p
    outliers = []
    for row in rows:
        point = row["proposal"].get("coordinate")
        if not point:
            continue
        comparisons = []
        for tribe in dict.fromkeys(g["tribeId"] for g in row["groups"]):
            distances = sorted(
                (km(point, p), id) for id, p in listed[tribe].items() if id != row["id"])
            nearest = {"placeId": distances[0][1], "km": round(distances[0][0], 2)} if distances else None
            far = [{"placeId": id, "km": round(d, 2)} for d, id in distances if d > 40]
            comparisons.append({"tribeId": tribe, "nearest": nearest, "fartherThan40Km": far})
            if distances and distances[0][0] > 40:
                outliers.append((row, tribe, places[distances[0][1]], distances[0][0]))
        row["distanceChecks"] = comparisons
    return outliers


def append_chapter(path, text):
    marker = "\n## 城邑\n"
    old = path.read_bytes()
    # Preserve original bytes up through the first edition, including its newline convention.
    newline = b"\r\n" if b"\r\n" in old else b"\n"
    old = old.split(marker.encode().replace(b"\n", newline))[0]
    data = (marker + "\n" + text.strip() + "\n").encode().replace(b"\n", newline)
    if not old.endswith(newline):
        old += newline
    path.write_bytes(old + data)


def render_chapter(rows):
    chapter = [
        "本章補查城邑清單中尚無第一版建議的地點。各城分筆沿用名冊。這批點位為待總監裁決的建議。",
        "各城完整候選與註釋原句見 [候選明細](evidence/位置候選.json)。"
        "Pleiades 對照限同名且相距四公里以內，鐵器時代對照限名稱相合且相距一公里以內。"
        "遺址的年代與位置供核對，城名身分依經文及具名辨認判斷。",
    ]
    for row in rows:
        group_refs = list(dict.fromkeys(g["ref"] for g in row["groups"]))
        lines = [f"### {row['name']} · {'、'.join(group_refs)}", f"`{row['id']}`"]
        candidates = row["candidates"]
        if candidates:
            rendered = [f"{x['site']}（{x['score'] if x['score'] is not None else '無分數'}"
                        f"{'，落水' if x['waterMask'] else ''}）" for x in candidates[:4]]
            lines.append("OpenBible 候選　" + "、".join(rendered) + ("等，完整明細見候選表。" if len(candidates) > 4 else "。"))
        primary = [x for x in candidates if x["id"] in row["proposal"]["adopted"]]
        evidence = primary or candidates[:2]
        pleiades = {p["id"]:p for x in evidence for p in x.get("pleiades", ())}
        if pleiades:
            lines.append("Pleiades 對照　" + "、".join(f"[{p['title']}（{p['id']}）](https://pleiades.stoa.org/places/{p['id']})"
                                                   for p in pleiades.values()) + "。")
        iron = {(p["SiteID"],p["Period"],p["Source"]):p for x in evidence for p in x.get("iron", ())}
        if iron:
            lines.append("鐵器時代記錄　" + "、".join(f"{p['Name']}（{p['Period']}，{p['Source']}"
                                                   f"{'，頁 ' + p['Pages'] if p['Pages'] else ''}）"
                                                   for p in list(iron.values())[:3]) + "。")
        quotes = [q for q in row["commentary"] if q["source"] in ("CT", "GT") and len(q["clause"]) <= 150
                  and not q["clause"].startswith("【")]
        if quotes:
            quote = next((q for q in quotes if re.search(r"遺址|廢墟|現今|目前|考證", q["clause"])), quotes[0])
            lines.append(f"> {quote['clause'].strip()}\n>\n> {quote['author'] or quote['source']}，"
                         f"`{quote['file']}:{quote['line']}`")
        proposal = row["proposal"]
        point = proposal.get("coordinate")
        status = (f"{'、'.join(proposal['labels'])}（{point[0]:.6f}, {point[1]:.6f}）"
                  if point else "暫留名冊")
        lines.append(f"**建議**　{status}。{proposal['reason']}")
        if row.get("priorDecision"):
            lines.append("第一版總監裁決為暫留名冊，這筆複核建議供另行裁決。")
        chapter += lines
    return "\n\n".join(chapter)


def publish(rows, masks):
    data = read("evidence/位置候選.json")
    original = [r for r in data["places"] if r.get("batch") != "P2B3"]
    decisions(rows, masks)
    outliers = check_distances(rows, original, masks)
    new = [r for r in rows if not r.get("priorDecision")]
    rechecked = [r for r in rows if r.get("priorDecision")]
    data["places"] = original + new
    data["cityRechecks"] = rechecked
    data["cityReview"] = {"batch": "P2B3", "status": "待總監裁決", "count": len(new), "recheckCount": len(rechecked),
                          "sources": "collect/reference/manifest.json"}
    CANDIDATE_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    append_chapter(SITE / "位置考證.md", render_chapter(new) + "\n\n### 第一版留名冊的城邑複核\n\n"
                   + render_chapter(rechecked).split("\n\n", 2)[-1])
    print(json.dumps({
        "total": len(rows),
        "located": sum(bool(r["proposal"].get("coordinate")) for r in rows),
        "holding": sum(not r["proposal"].get("coordinate") for r in rows),
        "newLocated": sum(bool(r["proposal"].get("coordinate")) for r in new),
        "recheckedLocated": sum(bool(r["proposal"].get("coordinate")) for r in rechecked),
        "waterCandidates": sum(c["waterMask"] for r in rows for c in r["candidates"]),
        "outliers": [{"place":r["id"], "tribe":tribe, "nearest":near["id"], "km":round(d,2)}
                     for r, tribe, near, d in outliers],
    }, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("review", type=Path)
    parser.add_argument("table", type=Path)
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    rows = collect()
    masks = water_masks()
    for row in rows:
        for candidate in row["candidates"]:
            candidate["waterMask"] = is_water(candidate["coordinate"], masks)
    args.review.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf8")
    print_review(rows, args.table)
    if args.publish:
        publish(rows, masks)
