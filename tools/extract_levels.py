#!/usr/bin/env python3
"""从打包产物抽取原始关卡与敌人数值，作为改造基线参考。"""
import json
import re
import sys

BUNDLE = "/workspace/repo/app/src/main/assets/toy/draw-and-grow/assets/index-sG8EBRjO.js"

LEVEL = re.compile(
    r"\{id:(\d+),theme:`([^`]+)`,visual:`([^`]+)`,behavior:`([^`]+)`,"
    r"rows:\[([^\]]*)\],flags:(\d+),waves:(\d+),"
    r"enemies:\[([^\]]*)\],mode:`([a-z]+)`"
    r"(?:,tutorial:`([a-z]+)`)?,strength:([\d.]+)\}"
)

ENEMY = re.compile(
    r"(\w+):\{name:`([^`]+)`,hp:(\d+),armor:(\d+),speed:([\d.]+),note:`([^`]+)`\}"
)


def items(raw):
    return [v.strip().strip("`") for v in raw.split(",") if v.strip()]


def main():
    text = open(BUNDLE, encoding="utf-8").read()

    levels = []
    for m in LEVEL.finditer(text):
        entry = {
            "id": int(m.group(1)),
            "theme": m.group(2),
            "visual": m.group(3),
            "behavior": m.group(4),
            "rows": [int(v) for v in items(m.group(5))],
            "flags": int(m.group(6)),
            "waves": int(m.group(7)),
            "enemies": items(m.group(8)),
            "mode": m.group(9),
            "strength": float(m.group(11)),
        }
        if m.group(10):
            entry["tutorial"] = m.group(10)
        levels.append(entry)

    enemies = {}
    block = text[text.find("enemies:{"):text.find("levels:[")]
    for m in ENEMY.finditer(block):
        enemies[m.group(1)] = {
            "name": m.group(2),
            "hp": int(m.group(3)),
            "armor": int(m.group(4)),
            "speed": float(m.group(5)),
            "note": m.group(6),
        }

    print(f"关卡 {len(levels)} 个，敌人 {len(enemies)} 种", file=sys.stderr)
    json.dump(levels, open("/workspace/repo/data/levels.original.json", "w", encoding="utf-8"),
              ensure_ascii=False, indent=2)
    json.dump(enemies, open("/workspace/repo/data/enemies.original.json", "w", encoding="utf-8"),
              ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()