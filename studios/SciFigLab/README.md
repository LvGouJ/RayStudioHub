# SciFigLab v2.5 · 科研配色与出版级图表诊断工坊

纯本地、零依赖、纸面校样风格的交互式科研作图诊断与配色工具。直接双击 [index.html](index.html) 即可离线使用（页首「← 工坊总门户」可返回 RayStudioHub）。

## 四个工坊

1. **期刊版面与字号标尺**（[layoutLab.js](src/labs/layoutLab.js)）
   - 内置 Nature、Science、IEEE Transactions、美赛 MCM/ICM、国赛 CUMCM 与答辩 PPT 物理尺寸、最小字号与线宽标尺，支持一键导出校样 PNG 与投稿防坑速查。
   - 实时计算毫米/英寸/导出像素尺寸并生成 Matplotlib `rcParams`、Typst `#figure` 与 LaTeX 代码片段。
2. **色盲安全与 CIEDE2000 配色审计**（[paletteLab.js](src/labs/paletteLab.js)）
   - 内置 Okabe-Ito、Paul Tol Bright/Muted、Nature NPG、Science AAAS、Viridis、Cividis、RdBu 与 Jet 反面教材。
   - 基于 Sharma (2005) **CIEDE2000** 与 Viénot/Machado 色盲矩阵，实时计算红/绿/蓝色盲和黑白打印下的最差色对 $\Delta E_{00}$ 及白底 WCAG 对比度，并支持**一键安全调色修复**与导出 Matplotlib / Seaborn / Typst / CSS 代码。
3. **科研图表避坑体检台**（[auditLab.js](src/labs/auditLab.js)）
   - 4 组交互式对照实验：截断 Y 轴 vs 零基线、炸药柱状图（同均值/同标准差的单峰 vs 双峰）vs 散点箱线图、Jet 2D 标量场伪边界 vs Cividis 单调亮度、双 Y 轴缩放错觉 vs 分面小倍数图。
4. **本地论文图分屏校样室**（[inspectorLab.js](src/labs/inspectorLab.js)）
   - 支持本地拖入 PNG/JPG/SVG 论文插图（或使用内置示例图），在**分屏滑块直拖**与 **2×2 四视角同屏**（原图 / 红色盲 / 绿色盲 / 黑白）间切换，带 40% 低分辨率缩印可读性预览、主色自动体检与一键导出校样 PNG。

## 快捷键

- `1`–`4`：切换工坊
- `Space`：切换当前工坊视图 / 模板预设（聚焦按钮或输入框时不抢占）
- `R`：重置当前工坊

## 运行测试

```powershell
node --test tests/*.test.js
```
