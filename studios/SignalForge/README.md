# SignalForge · 傅里叶与数字信号交互工坊

直接用浏览器打开 `index.html`，即可通过 `file://` 使用全部实验。无需安装、联网、构建或启动服务器。试听需点击按钮，由浏览器启动 Web Audio。

四个实验舱分别展示复数傅里叶本轮、FFT 与窗函数、RBJ 二阶滤波器，以及采样混叠与 sinc 重建。页面支持桌面与移动设备；本轮画布可用鼠标或触摸绘制闭合轮廓。

快捷键：`1`–`4` 切换实验，`Space` 暂停或继续本轮动画，`R` 重置当前实验。输入控件与可编辑内容保留默认按键行为；按钮与链接保留 Space 默认行为。标签栏另支持左右方向键与 Home / End。切换实验会停止试听，页面隐藏会暂停动画调度。

## 数值约定

- FFT 使用未归一化正变换、除以 N 的逆变换；数组原地修改，长度必须相同且为 2 的幂。`magnitudeDb` 返回包含 DC 与 Nyquist 的单边幅度；默认按 N 归一化，中间频点乘 2，下限 −120 dB。
- `computeEpicycles` 将闭合轮廓按弧长等距重采样为 256 点，去均值后计算复数 FFT。`prepareContour` 暴露同样的采样过程，供重建核对。频率可正可负，系数按幅值排序。
- 四种窗均采用对称定义，分母为 N−1；N=1 返回单位窗。频谱绘制除以相干增益，使不同窗的峰值可比较。非整频点仍存在栅栏效应。
- 合成噪声采用有种子的伪随机序列和 Box–Muller 高斯变换，`noise` 为标准差。界面 SNR 根据双音理论均方功率换算；有限样本的实际信噪比略有差异。
- 滤波器系数按 a₀ 归一化。带通采用中心频率单位峰值形式。`frequencyResponse` 返回 `{freq, db, phaseRad}` 数组，默认对数轴；第四个参数 `'linear'` 包含 DC 和 Nyquist。相位连续展开；精确零点处的相位无唯一物理定义。
- `sampleSine` 返回 `{ samples, reference }`；`sincReconstruct` 返回与求值时刻对应的数值数组。sinc 理论要求无限样本，界面使用显示范围两侧各 3 秒样本近似，仍有有限截断误差。奈奎斯特临界等号对某些初相位会退化，通常应严格过采样。
- Canvas DPR 上限为 3；没有 ResizeObserver 时使用窗口 resize 事件。`SignalForge.app.destroy()` 释放全部实验监听器、动画帧、观察器和音频资源。

## 验证

需要 Node.js 18 或更新版本，仅使用 Node 内置模块。PowerShell 下运行：

```powershell
Get-ChildItem src,tests -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
node --test tests/*.test.js
```

`tests/dsp.test.js` 验证离线资源约束和数值性质；`tests/smoke.test.js` 在 `node:vm` 中加载真实 HTML 的经典脚本序列，通过 Mock DOM / Canvas 验证完整挂载、交互、降级与销毁。Mock 测试不等同于真实浏览器像素渲染测试。

文件组织：`src/dsp/` 为独立数值模块，`src/ui/` 为画布与生命周期工具，`src/labs/` 为四个实验舱，`src/app.js` 负责挂载、导航与快捷键。全部 JS 使用 IIFE，导出到 `globalThis.SignalForge`，并兼容 CommonJS。无网络请求、外部字体或远程资源。
