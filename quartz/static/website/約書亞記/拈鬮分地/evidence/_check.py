"""逐筆核對階段 2B 的證據格式、原檔行號、摘句與署名。"""

from functools import cache
import json
from pathlib import Path
import re


HERE = Path(__file__).resolve().parent
PACKS = ("scenes-a", "scenes-b", "tribes", "kanah-more", "episodes", "taken")
EARLIER = ("ch18", "debir", "gezer", "kanah", "simeon")
ID = re.compile(r"#### ([a-z0-9]+(?:-[a-z0-9]+)*)")
META = re.compile(
    r"(.+?) ｜ (經文明說|經文沒說|註釋解讀|綜合整理) ｜ (.+?) ｜ "
    r"`([^:`]+):([1-9][0-9]*)`(?: ｜ \[原圖\]\(https?://[^)]+\))?"
)
USE = "用途（內部）　"
AUTHOR = re.compile(r"(?:――|──|——|－－)\s*(.*?)\s*$")
BOOK_REFS = {"約書亞記": "書", "民數記": "民", "士師記": "士", "撒母耳記下": "撒下"}
COMMENT_STEMS = {"CT": "ccbiblestudy_CT", "GT": "ccbiblestudy_GT",
                 "KC": "kingcomments", "BH": "biblehub_study"}
COMMENT_REFS = {"joshua": "書", "numbers": "民"}
COMMENT_BOOKS = {"joshua": "Joshua", "numbers": "Numbers"}


@cache
def lines(path):
    return path.read_text(encoding="utf-8-sig").split("\n")


def entries(path):
    """回傳每個四級標題對應的一行引文與詮釋資料。"""
    content = lines(path)
    for i, heading in enumerate(content):
        if not heading.startswith("#### "):
            continue
        if i + 6 >= len(content):
            raise ValueError(f"{path.name}:{i+1} 證據欄位未填完")
        _, blank1, metadata, blank2, quote, blank3, use = content[i:i+7]
        id_match = ID.fullmatch(heading)
        meta_match = META.fullmatch(metadata)
        if (not id_match or not meta_match or blank1 or blank2 or blank3
                or not quote.startswith("> ") or not quote[2:].strip()
                or not use.startswith(USE) or not use[len(USE):].strip()):
            raise ValueError(f"{path.name}:{i+1} 證據欄位格式錯誤")
        ref, kind, source, file, line = meta_match.groups()
        yield id_match[1], kind, (ref, source, file, int(line), quote[2:])


def original_line(root, item):
    ref, source, file, line, quote = item
    if source == "和合本":
        match = re.fullmatch(r"raw_scripture/([^/]+)/第([0-9]+)章\.txt", file)
        if not match or match[1] not in BOOK_REFS or ref != f"{BOOK_REFS[match[1]]}{match[2]}:{line}":
            raise ValueError("和合本經節與來源路徑或行號不符")
    else:
        tag, _, attribution = source.partition(" ")
        stem = COMMENT_STEMS.get(tag)
        match = re.fullmatch(rf"raw_data/{stem}_([a-z_]+)_([0-9]+)\.txt", file)
        if not stem or not match or match[1] not in COMMENT_REFS:
            raise ValueError("註釋名稱或來源路徑不符")
        ref_match = re.fullmatch(rf"{COMMENT_REFS[match[1]]}([0-9]+:[0-9]+(?:–[0-9]+)?)", ref)
        if not ref_match:
            raise ValueError("註釋所標經節格式或書卷不符")
        if not ref_match[1].startswith(f"{match[2]}:"):
            cross_ref = f"{COMMENT_BOOKS[match[1]]} {ref_match[1]}"
            if tag not in {"KC", "BH"} or not re.search(rf"\b{re.escape(cross_ref)}\b", quote):
                raise ValueError("跨章引註的摘句未明列該經節")
        if tag != "GT" and attribution:
            raise ValueError("多出的註釋署名")
    source_lines = lines(root / file)
    if line > len(source_lines) or quote not in source_lines[line-1]:
        raise ValueError(f"摘句與 {file}:{line} 不符")
    if source == "GT" or source.startswith("GT "):
        author = AUTHOR.search(source_lines[line-1])
        if author and not author[1] and line < len(source_lines):
            expected_author = source_lines[line].strip()
        else:
            expected_author = author[1] if author else ""
        if source.removeprefix("GT").strip() != expected_author:
            raise ValueError(f"GT 段末署名與 {file}:{line} 不符")


def main():
    root = next(path for path in HERE.parents if (path / "raw_scripture").is_dir())
    reference_ids = {}
    used_ids = set()
    for name in EARLIER:
        for id, _, item in entries(HERE / f"{name}.md"):
            reference_ids.setdefault(id, set()).add(item)
    samples = json.loads((HERE.parent / "spec/samples.json").read_text(encoding="utf-8-sig"))
    for entry in samples["evidence"]:
        source = entry["source"]
        if entry.get("subsource"):
            source += " " + entry["subsource"]
        item = (entry["ref"], source, entry["file"], entry["line"], entry["quote"])
        reference_ids.setdefault(entry["id"], set()).add(item)

    total = 0
    failures = 0
    for name in PACKS:
        ids = set()
        count = 0
        errors = []
        try:
            for id, kind, item in entries(HERE / f"{name}.md"):
                count += 1
                try:
                    original_line(root, item)
                    if (item[1] != "和合本") != (kind == "註釋解讀"):
                        raise ValueError("證據類別與來源不符")
                    if id in ids:
                        raise ValueError("同一證據包重複編號")
                    if id in reference_ids and reference_ids[id] != {item}:
                        raise ValueError("同編號摘句或出處不一致")
                    ids.add(id)
                    reference_ids.setdefault(id, set()).add(item)
                except (OSError, ValueError) as error:
                    errors.append(f"{id}：{error}")
            if count == 0:
                errors.append("找不到證據")
        except (OSError, ValueError) as error:
            errors.append(str(error))
        total += count
        failures += len(errors)
        used_ids.update(ids)
        print(f"{name}.md：{count} 筆，{len(errors)} 錯誤")
        for error in errors:
            print(f"  {error}")

    print(f"合計 {total} 筆，{len(used_ids)} 個不同編號，{failures} 錯誤")
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(main())
