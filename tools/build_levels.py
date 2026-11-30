#!/usr/bin/env python3
"""生成完整关卡表：保留原 10 关，追加 20 关战役与 1 个无尽模式。"""
import json

ORIGINAL = "/workspace/repo/data/levels.original.json"
OUTPUT = "/workspace/repo/data/levels.json"

ALL_ENEMIES = ["normal", "flag", "cone", "pole", "bucket"]
MID_ENEMIES = ["normal", "flag", "cone", "pole"]
EARLY_ENEMIES = ["normal", "flag", "cone"]

# id, 主题, 造型提示, 行为提示, 行, 旗数, 波数, 敌人池, 模式, 强度
CAMPAIGN = [
    (11, "迷雾沼泽", "湿地水草、沼泽生物", "减速与持续伤害", [0, 1, 2, 3, 4], 1, 15, EARLY_ENEMIES, "normal", 3.2),
    (12, "铁壁前线", "铁甲、盾牌或钢盔造型", "高血量与承伤", [0, 1, 2, 3, 4], 1, 15, MID_ENEMIES, "normal", 3.4),
    (13, "滚球狂欢", "圆形或球类造型", "滚动攻击", [0, 1, 2, 3, 4], 2, 20, MID_ENEMIES, "bowling", 3.5),
    (14, "熔岩裂谷", "熔岩与火焰造型", "范围灼烧", [0, 1, 2, 3, 4], 2, 20, ALL_ENEMIES, "normal", 3.7),
    (15, "夜行节奏", "夜行动物或月光造型", "潜伏与突袭", [0, 1, 2, 3, 4], 2, 25, ALL_ENEMIES, "normal", 3.9),
    (16, "屋顶突击", "屋顶砖瓦与投掷造型", "抛射攻击", [0, 1, 2, 3, 4], 2, 25, ALL_ENEMIES, "normal", 4.1),
    (17, "传送带风暴", "机械与传送带造型", "快节奏连续投放", [0, 1, 2, 3, 4], 3, 30, ALL_ENEMIES, "conveyor", 4.3),
    (18, "沙漠商队", "沙丘与骆驼造型", "远程与穿透", [0, 1, 2, 3, 4], 3, 30, ALL_ENEMIES, "normal", 4.5),
    (19, "幽灵花园", "半透明幽灵造型", "穿甲与无视护甲", [0, 1, 2, 3, 4], 3, 35, ALL_ENEMIES, "normal", 4.7),
    (20, "机械工坊", "齿轮与机械造型", "多段连击", [0, 1, 2, 3, 4], 3, 35, ALL_ENEMIES, "normal", 4.9),
    (21, "潮汐回廊", "海浪与水花造型", "推挤与位移", [0, 1, 2, 3, 4], 4, 40, ALL_ENEMIES, "normal", 5.1),
    (22, "双子突袭", "成对或分裂造型", "双目标攻击", [0, 1, 2, 3, 4], 4, 40, ALL_ENEMIES, "normal", 5.3),
    (23, "冰雪围城", "冰雪造型", "冻结与减速", [0, 1, 2, 3, 4], 4, 45, ALL_ENEMIES, "bowling", 5.5),
    (24, "钢铁洪流", "重装甲造型", "高护甲与冲撞", [0, 1, 2, 3, 4], 4, 45, ALL_ENEMIES, "normal", 5.7),
    (25, "暗夜追猎", "夜视与追踪造型", "锁定与追击", [0, 1, 2, 3, 4], 5, 50, ALL_ENEMIES, "normal", 5.9),
    (26, "蜂群来袭", "群集昆虫造型", "分裂与群攻", [0, 1, 2, 3, 4], 5, 50, ALL_ENEMIES, "conveyor", 6.1),
    (27, "熔火核心", "核心与爆裂造型", "大范围爆炸", [0, 1, 2, 3, 4], 5, 55, ALL_ENEMIES, "normal", 6.3),
    (28, "时空裂缝", "扭曲与裂隙造型", "时间与速度操控", [0, 1, 2, 3, 4], 5, 55, ALL_ENEMIES, "normal", 6.5),
    (29, "终局前夜", "精炼的战斗造型", "综合攻防", [0, 1, 2, 3, 4], 6, 60, ALL_ENEMIES, "normal", 6.7),
    (30, "彩纸庆典", "纸屑与彩带造型", "庆典式齐射", [0, 1, 2, 3, 4], 6, 60, ALL_ENEMIES, "normal", 7.0),
    # 无尽：波次上限大幅拉高，用同一套逻辑跑长局
    (31, "无尽回廊", "循环往复的回廊造型", "适应任何战斗节奏", [0, 1, 2, 3, 4], 20, 200, ALL_ENEMIES, "normal", 7.2),
]


def build_entry(row):
    return {
        "id": row[0], "theme": row[1], "visual": row[2], "behavior": row[3],
        "rows": row[4], "flags": row[5], "waves": row[6],
        "enemies": row[7], "mode": row[8], "strength": row[9],
    }


def main():
    original = json.load(open(ORIGINAL, encoding="utf-8"))
    levels = list(original)
    for row in CAMPAIGN:
        levels.append(build_entry(row))
    json.dump(levels, open(OUTPUT, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"关卡总数 {len(levels)}，范围 {levels[0]['id']}–{levels[-1]['id']}")


if __name__ == "__main__":
    main()