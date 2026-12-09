# RayStudioHub

RayStudioHub 是一套**零运行时依赖、纯离线可用**的个人交互工坊套件：包含 8 座独立交互工坊与 1 个总门户，配套 Android 原生 WebView 壳和纯血鸿蒙 NEXT ArkTS 壳。所有计算、绘图、音频合成与记录均在本地完成，不请求外部网络、不使用 CDN 或外部字体。

## 三种上手方式

### 方式一：解压即用（无需安装任何工具）

1. 从 [Releases](https://github.com/LvGouJ/RayStudioHub/releases) 下载 `RayStudioHub-offline.zip` 并解压，或克隆本仓库：
   ```sh
   git clone https://github.com/LvGouJ/RayStudioHub.git
   ```
2. 直接双击打开根目录的 `index.html`（或直接打开 `studios/RayStudioHub/index.html`），即可在现代浏览器中离线使用全部 9 个页面。

> 注意：在 `file://` 模式下，不同浏览器会按页面隔离 `localStorage`，因此总门户不一定能直接汇总其他工坊的记录；跨工坊汇总与全站档案备份建议使用**方式二**或**移动端原生壳**。

### 方式二：本机同源模式（推荐日常桌面使用）

本机安装 Node.js 22+ 后，在仓库根目录执行：

```sh
node scripts/serve-local.js
# 或 npm start
```

然后在浏览器访问 `http://127.0.0.1:4173`。全部 9 个页面会在同一源下运行，自动启用：
- 总门户首页实时汇总专注、口语卡片、数学刷题与写作草稿进度；
- 收藏夹与「继续上次工作」快捷栏；
- 跨工坊全站档案 JSON 预检备份与一键生成学习摘要 Markdown。

> **重要提示：** 从 `file://` 切换到 `127.0.0.1:4173`（或移动端原生壳）时，浏览器不会自动迁移旧存储；切换前请先在原页面导出备份或文本后再导入。

### 方式三：移动端原生离线壳（Android / HarmonyOS NEXT）

原生壳将全部 9 个页面映射到内部虚拟域 `https://raystudiohub.local`（不请求互联网、不声明网络权限），天然同源共享本地进度。可从 [GitHub Actions](https://github.com/LvGouJ/RayStudioHub/actions/workflows/ci-and-android-apk.yml) 或 Releases 获取构建产物，或按下方指南自行编译。

## 各平台能力对比

| 能力 | 桌面 `file://` | 桌面同源 `127.0.0.1` | Android 原生壳 | 纯血鸿蒙 NEXT 壳 |
| --- | --- | --- | --- | --- |
| 离线运行全部 9 个页面 | 支持 | 支持 | 支持 | 支持 |
| 跨工坊首页进度汇总 | 视浏览器隔离规则 | 完整支持 | 完整支持 | 完整支持 |
| JSON 档案恢复导入 | 仅当前页生效 | 完整支持 | 系统文件选择器 | 系统文件选择器 |
| JSON 档案导出保存 | 浏览器下载 / 文本复制 | 浏览器下载 / 文本复制 | 系统保存弹窗（≤ 24 MiB） | 弹窗预览与文本复制 |
| 工坊 Markdown / PNG 导出 | 支持 | 支持 | 系统保存弹窗（≤ 24 MiB） | 暂不支持网页下载 |

## 工坊一览

| 工坊 | 领域 | 核心功能 | 本地记录 | 入口 |
| --- | --- | --- | --- | --- |
| MathAtelier | 考研数学 | 矩阵、微积分、微分方程与刷题演练馆 | 刷题进度 | [进入](studios/MathAtelier/index.html) |
| ProsodyStudio | 英语口语 | 元音共振峰、最小对立词、连读盲练与复习卡片 | 卡片与自定义句库 | [进入](studios/ProsodyStudio/index.html) |
| SciFigLab | 科研作图 | 安全调色修复、四视角色盲同屏与排版校样 | — | [进入](studios/SciFigLab/index.html) |
| AlgoTheater | 算法建模 | 四算法寻路对比、TSP 双策略竞速与 DP 回退 | — | [进入](studios/AlgoTheater/index.html) |
| FocusSanctuary | 沉浸专注 | 禅模式、每日目标、7 天柱状图与 Obsidian 导出 | 专注记录与任务 | [进入](studios/FocusSanctuary/index.html) |
| StatLab | 数理统计 | 概率分布、CLT、假设检验功效与 OLS 诊断 | — | [进入](studios/StatLab/index.html) |
| SignalForge | 信号与频谱 | 傅里叶本轮画笔、FFT 窗函数与数字滤波器 | — | [进入](studios/SignalForge/index.html) |
| PaperCraft | 学术写作 | AI 痕迹扫描、句式节奏与双栏 Diff 精简 | 精修草稿与个人词库 | [进入](studios/PaperCraft/index.html) |

## 仓库布局

```text
RayStudioHub/
├── index.html                  # 根目录离线启动引导页
├── package.json                # 零依赖脚本入口（start / test / bundle / dist:offline）
├── studios/                    # 九个独立离线 Web 项目与各自测试
│   ├── MathAtelier/
│   ├── ProsodyStudio/
│   ├── SciFigLab/
│   ├── AlgoTheater/
│   ├── FocusSanctuary/
│   ├── StatLab/
│   ├── SignalForge/
│   ├── PaperCraft/
│   └── RayStudioHub/           # 总门户、跨工坊备份、全站审计器
├── scripts/
│   ├── serve-local.js          # 零依赖本机同源服务（127.0.0.1:4173）
│   ├── build-mobile-bundle.js  # 双端运行时资源镜像同步与校验
│   └── package-offline-zip.js  # 离线发布 ZIP 与 SHA-256 打包
├── apps/
│   ├── android/                # Kotlin、Gradle 8.7、API 26+
│   └── harmonyos/              # ArkTS、Stage、HarmonyOS NEXT API 12+
├── tests/                      # 移动壳契约、本地服务与仓库规范测试
├── .github/workflows/
│   ├── ci-and-android-apk.yml  # 全量审计、测试与 Android Debug 构建
│   └── release.yml             # 标签发布离线包与 APK
├── CONTRIBUTING.md
├── LICENSE
└── SECURITY.md
```

## 获取与编译 Android APK

在 [GitHub Actions](https://github.com/LvGouJ/RayStudioHub/actions/workflows/ci-and-android-apk.yml) 选择成功运行的 **Verify and build Android APK**，在 Artifacts 下载 **RayStudioHub-android-debug**，解压后安装 `app-debug.apk`（下载 Actions 附件需要登录 GitHub）。

调试 APK 使用构建机的调试签名，适合自用验证；不同构建的签名可能不同，覆盖安装失败时请先导出全站档案再卸载重装。正式分发请自行配置稳定发布签名。

本机编译需准备 Node.js 22+、JDK 17、Gradle 8.7、Android SDK Platform 34 与 Build Tools 34.0.0，设置 `ANDROID_HOME` 后执行：

```sh
node scripts/build-mobile-bundle.js --target android
cd apps/android
gradle --no-daemon assembleDebug
```

输出为 `apps/android/app/build/outputs/apk/debug/app-debug.apk`。完整步骤见 [Android 构建指南](apps/android/BUILD_ANDROID.md)。

## 纯血鸿蒙 NEXT 签名打包

1. 安装支持 HarmonyOS NEXT API 12+ 的 DevEco Studio 与 HarmonyOS SDK（不是 Android 兼容工程）。
2. 在仓库根目录运行 `node scripts/build-mobile-bundle.js --target harmonyos`。
3. 用 DevEco Studio 打开 `apps/harmonyos` 完成 Sync（最低 SDK 为 `5.0.0(12)`）。
4. 在 File → Project Structure → Signing Configs 登录开发者账号并配置自动签名后编译运行。详细说明见 [鸿蒙构建指南](apps/harmonyos/BUILD_HARMONYOS.md)。

签名材料、账号凭据与本机 SDK 路径不得提交；DevEco 写入的 `signingConfigs` 提交前须恢复为空数组。

## 资源同步、打包与全站验证

```sh
# 同步双端原生壳资源并核对一致性
node scripts/build-mobile-bundle.js --target all
node scripts/build-mobile-bundle.js --target all --check

# 全站 9 项目语法 + 离线资源 + 测试审计
node studios/RayStudioHub/scripts/auditAll.js

# 仓库级双端壳、本机服务与发布规范测试
node --test tests/*.test.js

# 生成离线分发包及 SHA-256 校验文件（输出至 dist/）
node scripts/package-offline-zip.js --zip
```

## 隐私、权限与许可证

应用运行时零网络请求，Android 与鸿蒙清单均不申请网络权限，不收集遥测。进度与偏好仅保存在设备本地；导入与导出由用户通过系统文件选择器主动授权，无需广泛存储权限。清除应用数据或卸载前请先备份。详见 [安全政策](SECURITY.md) 与 [贡献指南](CONTRIBUTING.md)。

代码以 [MIT License](LICENSE) 开源，Copyright (c) 2026 LvGouJ。
