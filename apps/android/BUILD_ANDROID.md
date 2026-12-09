# 编译 Android

在仓库根目录同步资源，然后使用 Gradle 8.7 与 JDK 17 编译；无需下载或提交 `gradle-wrapper.jar`。

## 工具准备

- Node.js 22 或更新版本。
- JDK 17，`JAVA_HOME` 指向该 JDK。
- Gradle 8.7，可由系统包或官方分发包安装；确认 `gradle --version` 使用 JDK 17。
- Android SDK Command-line Tools。设置 `ANDROID_HOME` 并接受 SDK 许可，安装 `platforms;android-34` 和 `build-tools;34.0.0`。Android Studio 用户也可在 SDK Manager 安装。

```sh
sdkmanager --licenses
sdkmanager "platforms;android-34" "build-tools;34.0.0"
node scripts/build-mobile-bundle.js --target android
cd apps/android
gradle --no-daemon assembleDebug
```

APK 位于 `app/build/outputs/apk/debug/app-debug.apk`（相对于 Android 工程）。也可用 Android Studio 打开 `apps/android`，选择 Gradle JDK 17、Gradle 8.7 后构建。SDK 路径写入的 `local.properties` 已忽略，请勿提交。

## 自动编译

仓库的 GitHub Actions 使用 Ubuntu、Node 22、Temurin 17、`gradle/actions/setup-gradle@v4` 安装 Gradle 8.7，直接执行 `gradle --no-daemon assembleDebug`。成功后下载 `RayStudioHub-android-debug` 附件并解压安装。

## 壳的行为与验收

使用平台 WebView 与唯一直接依赖 `androidx.activity:activity:1.9.3`。HTTPS 虚拟域只映射到 assets，不申请 INTERNET 或存储权限，不打开外链。所有工坊共享 localStorage，导入走 ACTION_OPEN_DOCUMENT，导出桥捕获 blob/data 链接并通过 ACTION_CREATE_DOCUMENT 保存，上限 24 MiB。

安装后开启飞行模式，依次检查：总门户进入八个工坊并返回；系统返回键；刘海/状态栏/底部导航与软键盘；生成进度后门户汇总；导出全站 JSON、重新导入；导出 Markdown 和 PNG；取消文件选择后再次导入/导出；重启后进度保留。手机系统 WebView 版本会影响 Canvas、音频与浏览器功能，须以真机验收为准。

调试签名仅用于调试，不是稳定发布签名。正式发布请自行配置签名并安全保存密钥，禁止上传密钥到公开仓库。
