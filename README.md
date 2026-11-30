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
python3 tools/extract_levels.py
python3 tools/build_levels.py
python3 tools/apply_patch.py
gradle :app:assembleDebug
```

## 声明

前端资源版权归哔哩哔哩及原作者所有，本仓库仅做离线封装与本地增强，请勿用于商业用途。