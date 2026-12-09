# 安全与隐私

RayStudioHub 运行时零网络请求。九个离线 Web 项目随应用打包，Android 与纯血鸿蒙 NEXT 均不申请网络权限；虚拟 HTTPS 域名 `raystudiohub.local` 只由应用内部拦截并映射到安装包资源，不连接服务器。主帧外链被阻止，资源路径经过白名单与路径穿越检查。

工坊进度、偏好与全站档案仅保存在设备本地。移动端工坊共享同一个虚拟源的 localStorage；卸载、清除应用数据会删除这些记录。Android 关闭系统自动备份。桌面 file:// 的存储隔离由浏览器决定，跨页面汇总请使用移动端同源环境。

导入由用户通过系统文件选择器授权读取，导出由用户选择保存位置。导出的 JSON、Markdown 或图片可能包含个人内容，请自行保管。没有账号、遥测、广告 SDK 或云同步；构建工具下载 SDK 和依赖所需的网络与应用运行时相互独立。

请通过 [GitHub 私密漏洞报告](https://github.com/LvGouJ/RayStudioHub/security/advisories/new) 反馈安全问题，附版本、系统版本、复现步骤及影响，去除档案中的个人信息。如果私密报告尚未开启，可在 [Issues](https://github.com/LvGouJ/RayStudioHub/issues) 请求启用私密通道，不要公开漏洞利用细节或敏感文件。维护范围为仓库当前主分支与 3.x 原生壳。
