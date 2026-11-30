#!/usr/bin/env python3
"""生成内置预设卡片。

结构依据打包产物中 HE() 的默认卡片骨架：
  id / name / interpretation / attack / element / image / createdAt /
  schema_version / rules_version / traits / mechanics / skill_description /
  stats / animation / story

关键点：
- attack 只用不需要技能沙箱的取值（sun / melee / wall / support / trap / channel）
- custom 需要 ability.version===2 + 沙箱 spec，预设刻意避开
- animation.selection_pending 必须为 false，否则 Ru() 会把它当成草稿过滤掉
- story 必须非空，否则会被自动生成
"""
import json

OUTPUT = "/workspace/repo/data/presets.json"
MECHANICS = "/workspace/repo/data/mechanics.json"

# 配色与造型：image 用内联 SVG，避免引入二进制素材
COLORS = {
    "leaf": "#7CB342",
    "ice": "#4FC3F7",
    "fire": "#FF7043",
    "poison": "#9C6BC8",
}


def svg(kind: str, color: str) -> str:
    """生成透明背景的简约造型，尺寸 128x128。"""
    if kind == "sun":
        body = (
            f'<circle cx="64" cy="64" r="30" fill="{color}"/>'
            f'<circle cx="64" cy="64" r="18" fill="#FFF59D"/>'
            f'<g stroke="{color}" stroke-width="5" stroke-linecap="round">'
            '<path d="M64 18v14M64 96v14M18 64h14M96 64h14"/>'
            '<path d="M32 32l10 10M86 86l10 10M96 32l-10 10M42 86l-10 10"/>'
            "</g>"
        )
    elif kind == "wall":
        body = (
            f'<rect x="26" y="34" width="76" height="60" rx="10" fill="{color}"/>'
            '<rect x="38" y="46" width="52" height="16" rx="6" fill="#FFFFFF" fill-opacity="0.35"/>'
            '<circle cx="50" cy="76" r="5" fill="#2E3B22"/>'
            '<circle cx="78" cy="76" r="5" fill="#2E3B22"/>'
        )
    elif kind == "support":
        body = (
            f'<path d="M64 24c14 18 26 26 26 40a26 26 0 0 1-52 0c0-14 12-22 26-40z" fill="{color}"/>'
            '<circle cx="64" cy="66" r="12" fill="#FFFFFF" fill-opacity="0.75"/>'
        )
    elif kind == "trap":
        body = (
            f'<ellipse cx="64" cy="84" rx="40" ry="16" fill="{color}" fill-opacity="0.55"/>'
            '<path d="M34 84l14-24 12 18 12-26 14 32z" fill="#5D4037"/>'
        )
    elif kind == "melee":
        body = (
            f'<path d="M64 22l34 22v34L64 106 30 78V44z" fill="{color}"/>'
            '<path d="M64 40l18 12v20L64 88 46 72V52z" fill="#FFFFFF" fill-opacity="0.4"/>'
        )
    else:  # projectile
        body = (
            f'<circle cx="58" cy="70" r="26" fill="{color}"/>'
            '<path d="M58 44c-8-12-4-22 4-26 2 10 8 14 14 16z" fill="#66BB6A"/>'
            '<circle cx="50" cy="64" r="5" fill="#2E3B22"/>'
            '<circle cx="68" cy="64" r="5" fill="#2E3B22"/>'
        )
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" '
        'viewBox="0 0 128 128">' + body + "</svg>"
    )


def data_uri(kind: str, color: str) -> str:
    svg_text = svg(kind, color)
    # 用 URL 编码而非 base64，体积更小且无需额外依赖
    encoded = (
        svg_text.replace("%", "%25")
        .replace("#", "%23")
        .replace("<", "%3C")
        .replace(">", "%3E")
        .replace('"', "%22")
        .replace(" ", "%20")
        .replace("\n", "")
    )
    return "data:image/svg+xml," + encoded


BASE_STATS = {
    "hp": 300,
    "damage": 20,
    "targets": 1,
    "burst": 1,
    "range": 9,
    "attack_interval": 1.4,
    "sun_cost": 100,
    "plant_cooldown": 7.5,
    "dot_dps": 0,
    "dot_duration": 0,
    "slow_factor": 1,
    "slow_duration": 0,
    "evade_cooldown": 0,
    "single_use": False,
    "global_attack": False,
}

# 预设定义：id, 名字, 攻击类型, 元素, 造型, 机制列表, 特征, 故事
PRESETS = [
    ("preset-sprout", "青芽射手", "projectile", "leaf", "projectile",
     ["pierce", "first_strike"], ["直线射击", "穿透三连"],
     "花园里最先醒来的小芽，总爱把第一缕阳光当作发令枪。"),
    ("preset-ember", "火核焰心", "projectile", "fire", "projectile",
     ["burn", "splash", "combustion"], ["灼烧溅射", "燃毒爆鸣"],
     "被雷火点过一次之后，它再也没凉下来。"),
    ("preset-frost", "霜晶守卫", "projectile", "ice", "projectile",
     ["slow", "freeze", "shatter"], ["冰缓冻结", "破冰碎裂"],
     "它打喷嚏的时候，整条草坪都会结一层薄霜。"),
    ("preset-bulwark", "铁壳壁垒", "wall", "leaf", "wall",
     ["thorns", "regen", "guardian"], ["高生命", "反伤与代伤"],
     "外壳硬得能当板凳坐，脾气却软得很。"),
    ("preset-sunwell", "日光工坊", "sun", "leaf", "sun",
     ["sun_on_hit", "haste"], ["稳定产阳光", "加速光环"],
     "把每一次日出都攒成一小罐阳光，分给路过的同伴。"),
    ("preset-viper", "毒藤猎手", "projectile", "poison", "projectile",
     ["poison", "contagion", "execute"], ["中毒传播", "斩杀"],
     "藤蔓里藏着不肯说明来源的汁液，敌人闻着就腿软。"),
    ("preset-tempo", "节拍乐手", "support", "leaf", "support",
     ["tempo", "mend_on_hit", "shield"], ["推进节奏", "援护护盾"],
     "它一敲叶子，旁边的植物就忍不住想加快半拍。"),
    ("preset-trapper", "伏地陷阱", "trap", "poison", "trap",
     ["detonate", "volatile", "death_burst"], ["定时引爆", "遗骸爆炸"],
     "埋在土里的时候最安静，冒头的时候最热闹。"),
]


def build_card(row, index):
    pid, name, attack, element, shape, mechanics, traits, story = row
    stats = dict(BASE_STATS)
    if attack == "sun":
        stats.update({"hp": 300, "sun_amount": 25, "sun_interval": 24,
                      "sun_cost": 50, "damage": 0})
    elif attack == "wall":
        stats.update({"hp": 4000, "damage": 0, "plant_cooldown": 30})
    elif attack == "support":
        stats.update({"hp": 320, "damage": 0, "plant_cooldown": 20})
    elif attack == "trap":
        stats.update({"hp": 260, "damage": 30, "single_use": True,
                      "plant_cooldown": 50})
    elif attack == "melee":
        stats.update({"hp": 900, "damage": 26, "attack_interval": 1.2,
                      "range": 1.2})
    return {
        "id": pid,
        "name": name,
        "interpretation": story,
        "attack": attack,
        "element": element,
        "image": data_uri(shape, COLORS.get(element, "#7CB342")),
        "createdAt": 1700000000000 + index,
        "schema_version": 1,
        "rules_version": "preset-1",
        "traits": traits,
        "mechanics": mechanics,
        "skill_description": "；".join(traits) + "。",
        "stats": stats,
        "animation": {
            "floating": False,
            "tint": "#ffffff",
            "selection_pending": False,
        },
        "story": story,
    }


def main():
    known = {m["id"] for m in json.load(open(MECHANICS, encoding="utf-8"))}
    cards = []
    for index, row in enumerate(PRESETS):
        unknown = [m for m in row[5] if m not in known]
        if unknown:
            raise SystemExit(f"{row[0]} 使用了不存在的机制：{unknown}")
        cards.append(build_card(row, index))
    json.dump(cards, open(OUTPUT, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"生成 {len(cards)} 张预设卡片，机制全部有效")
    for card in cards:
        print(" ", card["id"], card["name"], card["attack"], card["mechanics"])


if __name__ == "__main__":
    main()