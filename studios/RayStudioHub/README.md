# RayStudioHub · 个人离线工坊总门户 & 全站体检中心

直接双击 `index.html`，即可通过 `file://` 使用八间工坊索引、任务别名与多关键词搜索、收藏与最近使用、领域筛选与动态画布；配合仓库根目录的 `node scripts/serve-local.js`（`127.0.0.1:4173`）或移动端原生壳，可在同源环境下解锁跨工坊进度汇总与全站档案备份恢复。不需要安装依赖、构建或网络；系统字体、经典脚本与本地样式全部随项目加载。

## 工坊入口

| 工坊 | 领域 | 相对入口 | 门户快捷键 |
| --- | --- | --- | --- |
| MathAtelier | 考研数学 | `../MathAtelier/index.html` | `1` |
| ProsodyStudio | 英语口语 | `../ProsodyStudio/index.html` | `2` |
| SciFigLab | 科研作图 | `../SciFigLab/index.html` | `3` |
| AlgoTheater | 算法建模 | `../AlgoTheater/index.html` | `4` |
| FocusSanctuary | 沉浸专注 | `../FocusSanctuary/index.html` | `5` |
| StatLab | 数理统计 | `../StatLab/index.html` | `6` |
| SignalForge | 信号与频谱 | `../SignalForge/index.html` | `7` |
| PaperCraft | 学术写作 | `../PaperCraft/index.html` | `8` |

保持九个项目在同一个父目录中。门户支持 `/` 聚焦搜索（含多词与任务别名匹配）、`T` 切换明暗画廊主题（记忆至 `localStorage`）、`?` 打开快捷键抽屉、`Esc` 关闭弹窗或清空已聚焦的搜索框；支持收藏与最近使用快捷入口（不改变 `1–8` 原始快捷键绑定），并在英雄区底部汇总各工坊本地进度（支持 `pageshow` / `storage` 自动刷新与手动刷新）。

全站体检区提供：
- **全站档案 JSON 导出与预检恢复**：覆盖 4 座含本地记录工坊与门户偏好共 8 个键（`v4` schema 并兼容 `v3` 导入）；导入先校验体积、版本与条目格式，再预览确认写入，避免损坏数据半写入；同时提供 JSON 文本预览与复制兜底。
- **今日学习摘要（Markdown）**：汇总当前可读取的专注、口语复习、数学刷题与论文草稿进度（无记录时明确标示「不可用」，不伪造为 0），可一键复制或下载 `.md` 粘贴至 PaperCraft 继续整理。

## 全站体检

需要本机 Node.js（建议 22 或更新版本），在 RayStudioHub 目录运行：

```powershell
node scripts/auditAll.js
```

脚本以自身所在目录定位父目录，不依赖终端当前目录；依次使用 Node 内置模块检查全部九个项目：

1. 对 `src/`、`scripts/`、`tests/` 下递归发现的所有 `.js` 执行 `node --check`。
2. 检查 `index.html` 和 `styles.css`，拒绝外部 HTTP URL、module 脚本和 `@import`；核对 HTML 的本地 `src` / `href`、`srcset` 以及 CSS `url()` 文件引用。片段链接、查询参数、编码路径按本地引用解析。
3. 执行 `tests/*.test.js`，显式展开文件路径以兼容 Windows，通过 TAP 汇总统计。测试为空、失败、跳过、取消、待办、超时或缺失统计均不算 100% 通过。

所有项目全部通过才退出 `0`，否则退出 `1` 并输出具体错误。每个子命令有 120 秒超时。项目测试按项目原有逻辑执行；体检器本身只读取文件。网页不会执行 Node、读取项目文件系统或自动显示体检通过状态。请以终端报告为准。`node scripts/auditAll.js --links-only` 提供八个工坊入口的 JSON 检查结果，用于门户测试，避免测试直接检查相邻目录。

## 验证门户

```powershell
Get-ChildItem src,scripts,tests -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
node --test tests/*.test.js
```

测试覆盖经典脚本加载顺序、八个相对入口、多词与别名筛选逻辑、mock DOM + Canvas 挂载、搜索与重置、收藏与最近使用、键盘交互、HiDPI、减少动态效果、动画清理、备份预检/恢复/学习摘要与体检资源校验。没有安装任何测试依赖。mock 测试不替代真实浏览器视觉验证。

## 文件结构

- `index.html` / `styles.css`：简体中文暖亚麻画廊、响应式布局与原生弹窗。
- `src/catalog.js`：不可变目录数据与纯函数 `RayStudioHub.catalog.filterStudios(query, tag)`。
- `src/backup.js`：跨工坊受支持存储键清单、预检校验、安全导入导出与 Markdown 学习摘要生成。
- `src/emblems.js`：八类独立程序化画布；`mount(canvas, studio)` 返回 `destroy()`。色带是视觉示意，不声称执行 CIEDE2000 计算。
- `src/hub.js`：`DOMContentLoaded` 自动挂载；`mount(document)` 可用于测试，重复挂载复用实例，`destroy()` 清理事件与动画。
- `scripts/auditAll.js`：全站 CLI 体检。
- `tests/hub.test.js`：Node 内置测试套件。

所有 `src/` 脚本均可直接加载到 `globalThis.RayStudioHub`，并提供 CommonJS 导出；不使用 ES module、CDN 或外部字体。画布按设备像素比绘制（最高 3 倍），页面隐藏时停止帧循环，遵循 `prefers-reduced-motion`。剪贴板权限不可用时会选中命令或文本并提示手动复制。
