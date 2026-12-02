"""Parse each hand-authored UTF-8 card, preserving YAML scalar types."""

import json
import sys
from pathlib import Path

import yaml


class CardLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        keys = set()
        for key_node, _ in node.value:
            key = self.construct_object(key_node, deep=deep)
            if not isinstance(key, str) or key in keys:
                raise ValueError(f"第 {key_node.start_mark.line + 1} 行：欄名重複或不是文字")
            keys.add(key)
        return super().construct_mapping(node, deep=deep)


def read_cards(directory):
    for file in sorted(directory.glob("*.yaml")):
        if file.name.startswith("_"):
            continue
        try:
            card = yaml.load(file.read_text(encoding="utf-8-sig"), Loader=CardLoader)
            yield [file.name, card]
        except (ValueError, yaml.YAMLError) as error:
            raise ValueError(f"{file.name}：{error}") from error


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    print(json.dumps(list(read_cards(Path(sys.argv[1]))), ensure_ascii=False, allow_nan=False))
