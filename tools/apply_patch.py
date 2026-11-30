#!/usr/bin/env python3
"""把玩法改动写回打包产物。幂等；任一定点命中数不符即失败退出。"""
import hashlib
import json
import re
import sys

ASSETS = "/workspace/repo/app/src/main/assets/toy/draw-and-grow/assets/"
INDEX = ASSETS + "index-sG8EBRjO.js"
BATTLE = ASSETS + "BattleField-C85YHpMp.js"
BASELINE = "/workspace/repo/data/baseline.json"
LEVELS = "/workspace/repo/data/levels.json"
REPORT = "/workspace/repo/data/patch-report.json"

ENTRY = re.compile(r"\{id:(\d+),[^{}]*\}")

# 倍速：1× → 2× → 3× → 1× 循环
SPEED_PATCHES = [
    ("k.value=k.value===1?2:1,j?.setSpeed(k.value)",
     "k.value=k.value===1?2:k.value===2?3:1,j?.setSpeed(k.value)", 1),
    ("`当前 ${k.value} 倍速，切换到 ${k.value===1?2:1} 倍速`",
     "`当前 ${k.value} 倍速，切换到 ${k.value===1?2:k.value===2?3:1} 倍速`", 1),
    ("`切换到 ${k.value===1?2:1} 倍速`",
     "`切换到 ${k.value===1?2:k.value===2?3:1} 倍速`", 1),
    ('"aria-pressed":k.value===2', '"aria-pressed":k.value!==1', 1),
]


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def find_array(text, key):
    start = text.index(key) + len(key)
    if text[start] != "[":
        raise SystemExit(f"{key} 后面不是数组，结构已变化")
    depth = 0
    for i in range(start, len(text)):
        ch = text[i]
        if ch == "[":
            depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0:
                return start, i + 1
    raise SystemExit("数组没有闭合，结构已变化")


def render(entry):
    parts = [f"id:{entry['id']}", f"theme:`{entry['theme']}`",
             f"visual:`{entry['visual']}`", f"behavior:`{entry['behavior']}`",
             "rows:[" + ",".join(str(v) for v in entry["rows"]) + "]",
             f"flags:{entry['flags']}", f"waves:{entry['waves']}",
             "enemies:[" + ",".join(f"`{v}`" for v in entry["enemies"]) + "]",
             f"mode:`{entry['mode']}`"]
    if entry.get("tutorial"):
        parts.append(f"tutorial:`{entry['tutorial']}`")
    parts.append(f"strength:{entry['strength']}")
    return "{" + ",".join(parts) + "}"


def patch_levels(report):
    text = open(INDEX, encoding="utf-8").read()
    start, end = find_array(text, "levels:")
    array_text = text[start:end]
    existing = {int(m.group(1)): m.group(0) for m in ENTRY.finditer(array_text)}

    wanted = json.load(open(LEVELS, encoding="utf-8"))
    ids = [entry["id"] for entry in wanted]
    if ids != sorted(set(ids)):
        raise SystemExit("levels.json 的 id 重复或未排序")

    chunks = [existing.get(entry["id"]) or render(entry) for entry in wanted]
    new_array = "[" + ",".join(chunks) + "]"

    if array_text == new_array:
        report["levels"] = {"changed": False, "count": len(existing)}
        return
    text = text[:start] + new_array + text[end:]
    open(INDEX, "w", encoding="utf-8").write(text)
    report["levels"] = {
        "changed": True,
        "before": len(existing),
        "after": len(wanted),
        "added": sorted(set(ids) - set(existing)),
        "sha256_after": sha256(INDEX),
    }


# 拖拽阈值：8px 偏大，手指抖动会误判为拖拽
DRAG_PATCHES = [
    ("Math.hypot(t.x-t.startX,t.y-t.startY)<8", "Math.hypot(t.x-t.startX,t.y-t.startY)<5", 1),
]

# 失败结算加快捷重开：在返回备战桌之前插入一个重开按钮
RETRY_OLD = 'c(`button`,{onClick:r[5]||=e=>g(`leave`)},`返回备战桌`)'
RETRY_NEW = ('c(`button`,{onClick:e=>{g(`retry`),g(`leave`)}},`重开一局`),'
             'c(`button`,{onClick:r[5]||=e=>g(`leave`)},`返回备战桌`)')


def patch_handfeel(report):
    text = open(BATTLE, encoding="utf-8").read()
    applied = {}
    for old, new, expected in DRAG_PATCHES:
        if new in text:
            applied["drag"] = "already"
            continue
        found = text.count(old)
        if found != expected:
            raise SystemExit(f"拖拽补丁命中 {found} 处，期望 {expected}")
        text = text.replace(old, new)
        applied["drag"] = found
    if "重开一局" in text:
        applied["retry"] = "already"
    else:
        found = text.count(RETRY_OLD)
        if found != 1:
            raise SystemExit(f"重开按钮命中 {found} 处，期望 1")
        text = text.replace(RETRY_OLD, RETRY_NEW)
        applied["retry"] = found
    open(BATTLE, "w", encoding="utf-8").write(text)
    report["handfeel"] = applied


def patch_speed(report):
    text = open(BATTLE, encoding="utf-8").read()
    applied = {}
    for old, new, expected in SPEED_PATCHES:
        if new in text:
            applied[new[:24]] = "already"
            continue
        found = text.count(old)
        if found != expected:
            raise SystemExit(f"倍速补丁命中 {found} 处，期望 {expected} 处：{old[:40]}")
        text = text.replace(old, new)
        applied[new[:24]] = found
    open(BATTLE, "w", encoding="utf-8").write(text)
    report["speed"] = applied


HTML = ASSETS + "../index.html"
SCRIPT_TAGS = [
    '<script src="offline/ai-boost.js"></script>',
    '<script src="offline/presets.js"></script>',
]


def patch_html(report):
    text = open(HTML, encoding="utf-8").read()
    marker = "<title>"
    pos = text.find(marker)
    if pos < 0:
        raise SystemExit("index.html 结构变化，找不到插入点")
    added = []
    for tag in SCRIPT_TAGS:
        if tag in text:
            continue
        text = text[:pos] + tag + "\n" + text[pos:]
        pos = text.find(marker)
        added.append(tag)
    if added:
        open(HTML, "w", encoding="utf-8").write(text)
    report["scripts"] = added or "already"


def main():
    baseline = json.load(open(BASELINE, encoding="utf-8"))
    report = {"baseline_sha256": baseline["sha256"]}
    patch_levels(report)
    patch_speed(report)
    patch_handfeel(report)
    patch_html(report)
    json.dump(report, open(REPORT, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()