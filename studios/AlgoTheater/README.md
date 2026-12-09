# AlgoTheater v2.0 · 算法与智能优化交互剧场

纯本地、零依赖、双击 [index.html](index.html) 即可离线运行的算法与启发式优化交互剧场（页首「← 工坊总门户」可返回 RayStudioHub）。

## 四个交互工坊

1. **权重地形寻路**（[pathfinding.js](src/algo/pathfinding.js)、[pathLab.js](src/labs/pathLab.js)）
   - 支持 A\*（曼哈顿/欧氏）、Dijkstra、贪心最佳优先与 BFS；可绘墙体与代价 4 的泥地、拖动起终点、生成迷宫，并支持**四算法同图一键横向对比**。
2. **模拟退火 & 遗传算法解 TSP**（[tsp.js](src/algo/tsp.js)、[tspLab.js](src/labs/tspLab.js)）
   - 点击画布增删城市或使用随机/环形/簇状预设，支持模拟退火、遗传算法以及 **SA vs GA 同图双线同步竞速**。
3. **双算法同屏视听竞速**（[sorting.js](src/algo/sorting.js)、[sortLab.js](src/labs/sortLab.js)）
   - 快排、归并、堆排、希尔、插排任意两两同屏对比，带比较/写入计数与可选 Web Audio 五声音阶声效。
4. **动态规划状态转移透视镜**（[dp.js](src/algo/dp.js)、[dpLab.js](src/labs/dpLab.js)）
   - 单步与**上一步回退**透视 0-1 背包、编辑距离与 LCS 状态表、依赖箭头及最优解回溯，内置多组快速预设。

## 快捷键

- `1`–`4`：切换工坊
- `Space`：播放 / 暂停演算
- `R`：重置当前工坊

## 运行测试

```powershell
node --test tests/*.test.js
```
