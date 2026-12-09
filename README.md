# RayStudioHub

RayStudioHub 是一套零依赖、可离线使用的个人交互工坊：8 座工坊与一个总门户，配套 Android 原生 WebView 壳和纯血鸿蒙 NEXT ArkTS 壳。网页无需安装依赖；原生应用把九个项目映射到同一个本地虚拟源，直接复用工坊间的相对跳转与全站档案功能。

| 工坊 | 领域 | 入口 |
| --- | --- | --- |
| MathAtelier | 考研数学 | [进入](studios/MathAtelier/index.html) |
| ProsodyStudio | 英语口语 | [进入](studios/ProsodyStudio/index.html) |
| SciFigLab | 科研作图 | [进入](studios/SciFigLab/index.html) |
| AlgoTheater | 算法建模 | [进入](studios/AlgoTheater/index.html) |
| FocusSanctuary | 沉浸专注 | [进入](studios/FocusSanctuary/index.html) |
| StatLab | 数理统计 | [进入](studios/StatLab/index.html) |
| SignalForge | 信号与频谱 | [进入](studios/SignalForge/index.html) |
| PaperCraft | 学术写作 | [进入](studios/PaperCraft/index.html) |

## 桌面离线打开

下载仓库 ZIP 并解压，或克隆 `https://github.com/LvGouJ/RayStudioHub.git`。用现代浏览器直接打开 `studios/RayStudioHub/index.html`，保持 `studios/` 内九个目录的相邻关系即可。无需服务器、npm、CDN 或网络。各工坊的用法见其目录中的 README。

桌面 `file://` 的 localStorage 隔离规则取决于浏览器，跨工坊进度汇总与全站备份建议在移动端同源壳中使用。移动端统一加载 `https://raystudiohub.local/RayStudioHub/index.html`；这个地址由原生壳读取安装包资源响应，不是远程站点。九个页面共享同一个 localStorage 域，工坊之间仍使用原有 `../<Studio>/index.html` 链接。

## 仓库布局

```text
RayStudioHub/
├── studios/                 # 九个独立离线 Web 项目与各自测试
│   ├── MathAtelier/
│   ├── ProsodyStudio/
│   ├── SciFigLab/
│   ├── AlgoTheater/
│   ├── FocusSanctuary/
│   ├── StatLab/
│   ├── SignalForge/
│   ├── PaperCraft/
│   └── RayStudioHub/         # 总门户、全站审计器
├── scripts/build-mobile-bundle.js
├── apps/
│   ├── android/             # Kotlin、Gradle 8.7、API 26+
│   └── harmonyos/           # ArkTS、Stage、HarmonyOS NEXT API 12+
├── tests/mobile-shell.test.js
├── .github/workflows/ci-and-android-apk.yml
├── .gitignore
├── LICENSE
└── SECURITY.md
```

## 获取与编译 Android APK

在 [GitHub Actions](https://github.com/LvGouJ/RayStudioHub/actions/workflows/ci-and-android-apk.yml) 选择成功运行的 **Verify and build Android APK**，在 Artifacts 下载 **RayStudioHub-android-debug**，解压后安装 `app-debug.apk`。下载 Actions 附件通常需要登录 GitHub。推送 `main`、PR 或手动 Run workflow 都会触发流程；先完成九项目审计与结构测试，再构建 APK。

调试 APK 使用构建机的调试签名，适合自用验证；不同构建的签名可能不同，更新失败时先导出档案再卸载安装。正式分发请自行配置稳定的发布签名。

本机准备 Node.js 22+、JDK 17、Gradle 8.7、Android SDK Platform 34 与 Build Tools 34.0.0，设置 `ANDROID_HOME`，在仓库根目录执行：

```sh
node scripts/build-mobile-bundle.js --target android
cd apps/android
gradle --no-daemon assembleDebug
```

输出为 `apps/android/app/build/outputs/apk/debug/app-debug.apk`。不依赖 Gradle wrapper JAR。完整步骤见 [Android 构建指南](apps/android/BUILD_ANDROID.md)。

## 纯血鸿蒙 NEXT 签名打包

1. 安装支持 HarmonyOS NEXT API 12+ 的 DevEco Studio 与 HarmonyOS SDK（不是 Android 兼容工程）。
2. 在仓库根目录运行 `node scripts/build-mobile-bundle.js --target harmonyos`。
3. 用 DevEco Studio 打开 `apps/harmonyos`，完成 Sync。项目为 ArkTS Stage 模型，最低 SDK 为 `5.0.0(12)`，较新 IDE 如提示缺少目标 SDK，请安装对应 SDK 或通过 IDE 选择已安装的目标版本，保留最低 API 12。
4. 在 File → Project Structure → Signing Configs 登录开发者账号，连接开启开发者模式的 NEXT 真机，选择自动签名并应用到 default 产品。
5. 先 Run 验证页面，再用 Build → Build Hap(s)/APP(s) → Build Hap(s) 打包。在 `entry/build/default/outputs/default/` 获取已签名 `.hap`。界面名称可能随 DevEco 版本变化，详细说明见 [鸿蒙构建指南](apps/harmonyos/BUILD_HARMONYOS.md)。

签名材料、账号凭据与本机 SDK 路径不得提交；DevEco 写入的 signingConfigs 含个人信息，提交前恢复为空数组。鸿蒙壳支持系统文件选择器导入 JSON；当前版本对网页导出下载给出提示，保存文件请使用桌面端。Android 支持 JSON、Markdown、PNG 等通过系统“创建文档”保存，单次上限 24 MiB。

## 资源同步与验证

同步脚本只使用 Node 内置 `fs` / `path`，镜像各项目的 `index.html`、`styles.css`、`favicon.svg` 和 `src/`；排除测试、脚本、隐藏文件及 README。生成的 `web/` 目录已忽略，每次构建前重新同步即可。

```sh
node scripts/build-mobile-bundle.js --target all
node scripts/build-mobile-bundle.js --target all --check
node studios/RayStudioHub/scripts/auditAll.js
node --test tests/*.test.js
```

`--target` 可选 `all`（默认）、`android`、`harmonyos`。`--check` 只读比较源文件与已有 bundle，缺失、过期或多余文件均退出非零。结构测试临时生成资源并在结束后清理；如果运行前已有 bundle，则保留它们。

## 隐私、权限与许可证

应用运行时零网络请求，Android 与鸿蒙清单均不申请网络权限，不收集遥测。进度与偏好只保存在本地；导入/导出通过系统文件选择器由用户选择文件，无需广泛存储权限。清除数据或卸载前请备份。构建阶段首次下载工具与依赖需要网络，安装完成后可离线运行。详见 [安全政策](SECURITY.md)。

代码以 [MIT License](LICENSE) 开源，Copyright (c) 2026 LvGouJ。
