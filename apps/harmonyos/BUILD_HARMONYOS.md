# 编译纯血鸿蒙 NEXT

本工程是 HarmonyOS NEXT API 12+ 的 ArkTS Stage 原生壳，使用 ArkWeb、AbilityKit、CoreFileKit 与 ArkUI，不是 APK 转换或 Android 兼容工程。

## 同步并打开工程

在仓库根目录执行：

```sh
node scripts/build-mobile-bundle.js --target harmonyos
node scripts/build-mobile-bundle.js --target harmonyos --check
```

打开 DevEco Studio → Open → 选择 `apps/harmonyos`，等待 Sync。请安装 HarmonyOS SDK `5.0.0(12)` 或在 IDE 中选择已安装的更高目标 SDK，保留 compatibleSdkVersion 最低 API 12。工程的 Hvigor modelVersion 为 5.0.0，使用 IDE 配套的 Hvigor/ohpm，无第三方运行时包。

项目配置可参考华为官方的 [Hvigor 配置](https://developer.huawei.com/consumer/en/doc/harmonyos-guides-V5/ide-hvigor-set-options-V5/)；Web 导入使用官方 [文件选择器方案](https://developer.huawei.com/consumer/en/doc/HarmonyOS-Guides/web-file-upload/)。

## 自动签名与真机

1. 准备华为开发者账号及 NEXT 手机/平板，开启设备开发者模式与 USB 调试，连接并在设备确认授权。
2. File → Project Structure → Signing Configs，选择自动签名（Automatically generate signature），登录账号并选定设备。IDE 会生成证书、Profile 与本机签名配置。
3. 将签名应用到 default 产品，Sync 后选择 entry 和目标真机，点击 Run。证书与 Profile 绑定账号、应用及设备，未签名 HAP 不能直接作为真机安装包分发。
4. Build → Build Hap(s)/APP(s) → Build Hap(s)，在 `entry/build/default/outputs/default/` 找到签名 `.hap`（通常为 `entry-default-signed.hap`）。菜单与产物名以所用 IDE 版本为准。

签名变更前备份本机配置；不要提交 IDE 生成的签名路径、证书、Profile、密码或设备信息。根 build-profile.json5 的公开版本保持 `signingConfigs: []`，不在仓库内放私钥。正式分发应按华为应用签名与发布流程另行配置。

## 离线实现与验收

虚拟首页为 `https://raystudiohub.local/RayStudioHub/index.html`，`onInterceptRequest` 从 ResourceManager 的 `web/<Studio>/...` rawfile 返回原始字节和 UTF-8 MIME；动态 rawfile 路径与 `$rawfile` 静态资源引用使用同一个资源目录。跳转仅允许本虚拟域与运行时白名单路径，九个工坊共享 localStorage。未声明网络权限。

文件导入通过 `DocumentViewPicker` 选择本地 JSON，取消会回传空列表。当前鸿蒙壳对下载触发给出提示，尚未实现原生保存 blob/data 文件；需要导出时请使用桌面端。系统默认安全区保留在 Web 外，返回键优先后退网页，首页返回交给系统退出。

真机打开飞行模式，逐一验证八个工坊、跨工坊返回、进度摘要、JSON 导入与取消、重启持久化、系统安全区及下载提示。根目录 Node 结构测试不替代 DevEco 编译与真机功能验证。
