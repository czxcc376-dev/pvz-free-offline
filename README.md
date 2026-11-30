# pvz自由版 · 离线版 Android App

把 B 站 Toy《pvz自由版 · 让想象发芽》的网页游戏打包成可离线运行的 Android 应用，并在其上做了玩法与 AI 生成两方面的增强。

## 这个 App 做了什么

原游戏挂在 `www.bilibili.com/toy/draw-and-grow/`，未登录只能看到「先登录再来体验」。本仓库把整套前端资源镜像到 `app/src/main/assets/toy/draw-and-grow/`，用 WebView 加载本地资源：

- 不需要 B 站账号，不需要登录校验
- 断网也能进入游戏、画画、玩关卡
- 原页面里 `window.self === window.top` 的强制跳转脚本已移除

## 玩法增强

| 项目 | 说明 |
| --- | --- |
| 关卡扩容 | 10 关 → 31 关，新增 20 关战役与 1 个 200 波无尽回廊 |
| 难度曲线 | 新增关卡按 waves / flags / strength 递增，敌人池逐步放开 |
| 三档倍速 | 原版 1×/2×，扩展为 1× → 2× → 3× 循环 |
| 关卡数据可编辑 | 全部关卡集中在 `data/levels.json`，改完跑脚本即可 |
| 拖拽手感 | 拖动判定阈值 8px → 5px，手指抖动不再误判为拖拽 |
| 失败快捷重开 | 结算页新增「重开一局」，不用退回备战桌再进 |

## 技能与预设角色

游戏里植物的本领是「机制组合」，共 60 项机制（状态、控制、伤害、弹道、支援、防御、经济、召唤、成长、反应十类），不是任意代码。内置 8 个预设角色，全部使用真实机制 id：

| 角色 | 类型 | 机制 |
| --- | --- | --- |
| 青芽射手 | 射击 | 贯穿、初见强袭 |
| 火核焰心 | 射击 | 灼烧、溅射、燃毒爆鸣 |
| 霜晶守卫 | 射击 | 冰缓、冰冻、破冰碎裂 |
| 铁壳壁垒 | 阻挡 | 荆棘反伤、自我修复、邻株代伤 |
| 日光工坊 | 产阳光 | 命中采光、加速光环 |
| 毒藤猎手 | 射击 | 中毒、疫毒传播、斩杀 |
| 节拍乐手 | 支援 | 节拍推进、命中援护、护盾 |
| 伏地陷阱 | 陷阱 | 定时引爆、爆裂遗骸、凋零爆发 |

预设卡片由 `tools/build_presets.py` 按游戏真实卡片结构生成（字段取自打包产物里的默认卡片骨架），造型是内联 SVG，不引入二进制素材。`offline/presets.js` 会在游戏建好 IndexedDB 后把缺失的预设写入 `cards` 存储，只补不覆盖，不动你自己的卡。

想重置预设：控制台执行 `OfflinePresets.clear()`。想手动重新注入：`OfflinePresets.inject()`。

**关于自定义技能**：`attack: custom` 这类需要 `ability.version === 2` 加沙箱 spec，由 AI 生成、经 quickjs 沙箱校验后才可用。预设刻意只用不需要沙箱的类型（`projectile / sun / melee / wall / support / trap / channel`），这样不配 API Key 也能直接开打。

关卡表通过 `tools/build_levels.py` 生成，`tools/apply_patch.py` 写回产物。原 10 关的源码文本原样保留，只追加新关，避免无谓改动。

## AI 生成增强

页面加载时会注入 `offline/ai-boost.js`，包装 `window.fetch`，对 OpenAI 兼容请求做四件事：

| 能力 | 说明 |
| --- | --- |
| 提示词增强 | 生图追加风格与负面约束，识图追加结构化输出要求 |
| 风格预设 | 像素风 / 手绘风 / 毛绒风 / 赛博风，配置在 `offline/ai-presets.json` |
| 自动重试 | 429、5xx 与网络错误按指数退避重试，可配次数与超时 |
| 结果缓存 | 命中 IndexedDB 缓存直接返回，同一张涂鸦不重复扣费 |
| Provider 降级 | 在 `fallback` 里配置备用 base_url 与 key，主通道失败自动切换 |

关掉这层增强只需删掉 `index.html` 里的那一行 `<script src="offline/ai-boost.js"></script>`，游戏回到原样。

调试入口：控制台可用 `OfflineAI.log()` 看请求记录，`OfflineAI.setStyle("pixel")` 换风格，`OfflineAI.clearCache()` 清缓存。

## 关于 AI 生成的前提

这个 Toy 的 AI 是**浏览器直连模型**（代码里 `Gw()` 直接抛「Toy 版通过浏览器直连模型」），不依赖 B 站后端。所以：

- 离线可玩：画板、关卡、战斗逻辑、本地存档
- 需要联网：生成精灵图时要在游戏设置里填自己的模型 API Key（支持 MiniMax、火山方舟、阿里百炼、百度千帆、腾讯 TokenHub 等 OpenAI 兼容接口）

## 容器层增强

| 能力 | 说明 |
| --- | --- |
| 强制横屏 | `sensorLandscape`，进入即横屏 |
| 沉浸全屏 | 隐藏状态栏与导航栏 |
| 屏幕常亮 | 游戏时不自动锁屏 |
| 音频自动播放 | 关闭 WebView 手势限制 |
| 资源拦截 | `WebViewAssetLoader` 把 `https://appassets.androidplatform.net/` 映射到 assets |
| 外链外跳 | 模型文档等链接用系统浏览器打开 |
| 启动页 + 进度条 | 加载有提示 |
| 失败重试 | 主文档加载失败给出重试按钮 |
| 渲染进程自恢复 | WebView 渲染进程被回收后自动重建 |
| 返回键防误触 | 二级返回确认退出 |

## 云端构建

`.github/workflows/android.yml` 在推送 `main` 时自动安装 JDK 17 与 Gradle 8.7，执行 `gradle :app:assembleDebug`，上传 Artifacts 并发布到 Releases。

## 本地构建

```bash
python3 tools/extract_levels.py      # 抽取原始关卡与敌人数值
python3 tools/build_levels.py        # 生成 31 关关卡表
python3 tools/build_presets.py       # 生成 8 张预设卡片
python3 tools/apply_patch.py         # 写回产物（幂等）
gradle :app:assembleDebug
```

`apply_patch.py` 每次执行都会输出 `data/patch-report.json`，记录每处补丁的命中数。命中数与预期不符会直接报错退出，不会产出坏包。

## 声明

前端资源版权归哔哩哔哩及原作者所有，本仓库仅做离线封装与本地增强，请勿用于商业用途。