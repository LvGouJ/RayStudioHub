# MathAtelier v3.0 · 数理交互画室

纯本地、零依赖、双击 [index.html](index.html) 即可离线运行的交互式数学可视化实验室（页首「← 工坊总门户」可返回 RayStudioHub，右上角支持一键导出当前画布高清 PNG）。

## 六个数学实验室

1. **线性代数 · 矩阵变换与 SVD**（[linalg.js](src/math/linalg.js)、[linalgLab.js](src/labs/linalgLab.js)）
   - 直接拖动基向量 $\hat{i}, \hat{j}$ 或调滑块，演示 $I \to A$ 动画、单位正方形面积与朝向、特征谱与 SVD 奇异向量分解。
2. **微积分 · 泰勒展开与二维梯度场**（[calculus.js](src/math/calculus.js)、[calculusLab.js](src/labs/calculusLab.js)）
   - 对比 6 类基本函数的任意中心泰勒逼近与收敛半径；在 4 种梯度地形上点击投下普通 GD 与动量 GD 粒子对比轨迹。
3. **概率统计 · 中心极限定理与贝叶斯更新**（[probability.js](src/math/probability.js)、[probabilityLab.js](src/labs/probabilityLab.js)）
   - 支持手绘自定义离散分布累加均值直方图验证 CLT；在 $[0, 1]$ 上实时观测 $\text{Beta}(\alpha,\beta)$ 先验、似然与 95% 可信区间更新。
4. **傅里叶分析 · 经典波形与手绘本轮重建**（[fourier.js](src/math/fourier.js)、[fourierLab.js](src/labs/fourierLab.js)）
   - 演示方波/锯齿波/三角波吉布斯现象，及任意手绘闭合曲线的弧长重采样与复 DFT 本轮重建。
5. **微分方程 · 相平面与分岔室**（[ode.js](src/math/ode.js)、[odeLab.js](src/labs/odeLab.js)）
   - 点击画布投放 RK4 粒子、开关零流线，直接在 $(\operatorname{tr} A, \det A)$ 分岔图拖拽穿越节点/鞍点/焦点/中心边界，或探索阻尼单摆、Van der Pol 极限环与 Lotka-Volterra 模型。
6. **直觉快测 · 考研五科挑战室**（[quiz.js](src/math/quiz.js)、[quizLab.js](src/labs/quizLab.js)）
   - 看图秒判行列式、泰勒次数/收敛半径、抽样分布缩放、傅里叶谐波与相平面平衡类型，即时显示连击统计与公式解析。

## 快捷键

- `1`–`6`：切换六个实验室
- `Space`：播放 / 暂停（快测室中切换下一题）
- `R`：重置当前实验室

## 运行测试

```powershell
node --test tests/*.test.js
```
