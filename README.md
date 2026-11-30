# pvz自由版 · 离线版 Android App

把 B 站 Toy《pvz自由版 · 让想象发芽》的网页游戏打包成可离线运行的 Android 应用。

## 这个 App 做了什么

原游戏是挂在 `www.bilibili.com/toy/draw-and-grow/` 下的网页应用，未登录用户只能看到「先登录再来体验」。本仓库把整套前端资源（JS 分包、CSS、WASM、资源清单）镜像到 `app/src/main/assets/toy/draw-and-grow/`，用 WebView 直接加载本地资源，因此：

- 不需要 B 站账号，不需要登录校验
- 断网也能进入游戏、画画、玩关卡
- 原有页面里 `window.self === window.top` 的强制跳转脚本已移除

## 关于 AI 生成

这个 Toy 的「AI 把涂鸦变成精灵图」是**浏览器直连大模型**实现的（代码里 `Gw()` 直接抛 `Toy 版通过浏览器直连模型`），不依赖 B 站后端。所以：

- 离线可玩部分：画板、关卡、战斗逻辑、存档（localStorage / IndexedDB）
- 需要联网部分：生成精灵图时，需要你自己在游戏设置里填一个模型 API Key（支持 MiniMax、火山方舟、阿里百炼、百度千帆、腾讯 TokenHub 等 OpenAI 兼容接口）

## 相比网页版的增强

| 能力 | 说明 |
| --- | --- |
| 强制横屏 | `sensorLandscape`，进入即横屏，不用手动旋转 |
| 沉浸全屏 | 隐藏状态栏与导航栏，刘海区域可用 |
| 屏幕常亮 | 玩游戏时不会自动锁屏 |
| 音频自动播放 | 关闭了 WebView 的手势限制，BGM 与音效可直接播 |
| 资源拦截 | `WebViewAssetLoader` 把 `https://appassets.androidplatform.net/` 映射到 `assets/`，ES Module 与 WASM 都能正常加载 |
| 外链外跳 | 模型文档、帮助链接用系统浏览器打开，不破坏游戏页面 |
| 启动页 + 进度条 | 加载时有提示，不再白屏 |
| 失败重试 | 主文档加载失败时给出重试按钮 |
| 渲染进程自恢复 | WebView 渲染进程被系统回收后自动重建 |
| 返回键防误触 | 二级返回需再按一次确认退出 |
| 长按防误触 | 关闭长按选择与长按菜单 |
| 状态恢复 | Activity 被系统回收后恢复 WebView 状态，进度不丢 |

## 云端构建

`.github/workflows/android.yml` 会在每次推送到 `main` 时自动：

1. 安装 JDK 17 与 Gradle 8.7
2. 执行 `gradle :app:assembleDebug`
3. 上传 `PvzFreeOffline-<构建号>.apk` 到 Actions Artifacts
4. 同时发布到 Releases

## 本地构建

```bash
gradle :app:assembleDebug
```

产物路径：`app/build/outputs/apk/debug/app-debug.apk`

## 声明

前端资源版权归哔哩哔哩及原作者所有，本仓库仅做离线封装，请勿用于商业用途。
