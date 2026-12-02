"""Fetch pinned research datasets and record their byte hashes."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import file_digest
import json
from pathlib import Path
from shutil import copyfileobj
from urllib.request import Request, urlopen

OUTPUT = Path(__file__).resolve().parents[1] / "collect/reference/data"


def fetch(item):
    filename, record = item
    file = OUTPUT / filename
    temporary = file.with_suffix(file.suffix + ".part")
    if not file.exists():
        request = Request(record["url"], headers={"User-Agent": "joshua-land-division/1.0"})
        with urlopen(request, timeout=90) as response, temporary.open("wb") as out:
            copyfileobj(response, out)
    payload = file if file.exists() else temporary
    with payload.open("rb") as stream:
        digest = file_digest(stream, "sha256").hexdigest()
    if digest != record["sha256"] or payload.stat().st_size != record["bytes"]:
        raise ValueError(f"SHA-256 mismatch: {filename}")
    if not file.exists():
        temporary.replace(file)
    print(filename, file.stat().st_size, digest, flush=True)


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    records = json.loads((OUTPUT.parent / "manifest.json").read_text(encoding="utf-8"))
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(fetch, records.items()))
