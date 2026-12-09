# PaperCraft · 学术写作降味与润色工坊

直接双击 `index.html`，即可通过 `file://` 使用全部四舱。无需安装、构建或网络。页眉链接指向同级 RayStudioHub 门户。

第 1 舱编辑共用正文、选择三篇科研示例并逐条审读；第 2 舱查看当前正文的句长和密度；第 3 舱精简、复核、微调、复制或导出；第 4 舱管理个人字面替换规则。数字键 1–4 切舱，编辑字段内保留原生输入。

## 文本规则

保护器保留公式、LaTeX 引用、数字文献、行内代码及常见单位/百分比/p 值。保护段优先于扫描和替换；自定义替换不能跨保护段执行。Markdown/LaTeX 采用轻量正则识别，未闭合或嵌套复杂命令需人工检查。占位符会避开原文现有标记。

扫描器提供模板、防御铺垫和机械修饰三类线索。安全改写仅精简明确冗余引导；否定命题、统计显著性、必要范围由作者判断。自定义规则按内置规则之后的添加顺序执行。

句长含标点、不含空白，以中英文句末符号和换行分句；标准差使用总体公式。TTR 以中文单字、英文单词和数值为单位。自然度指数公式在第 2 舱公开，仅供局部风格参考，不等同商用 AIGC 查重率，也不能判断作者身份。Diff 使用句/行 LCS，超百万网格降级为整段删除和新增，避免长文内存失控。

## 存储与隐私

文稿不上传。个人规则存储键为 `papercraft-rules-v1`，手动保存草稿使用 `papercraft-drafts-v1`；草稿保存原文与输出，读回后用于对照。file 页面存储权限取决于浏览器，失败时会提示，可使用 Markdown 导出。剪贴板不可用时会选中正文供手动复制。

## 开发与验证

所有脚本采用经典 defer、IIFE 与 CommonJS 双导出。依赖顺序为 protector → scanner → metrics → rewriter → canvasUtils → 四舱 → app。`PaperCraft.mount(document)` 返回实例，`destroy()` 移除监听与观察器、释放动态卡片。

```powershell
node --test tests/*.test.js
Get-ChildItem src,tests -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
```

测试包含文本往返保护、规则定位、指标边界、LCS、离线静态审计，以及 VM Mock DOM/Canvas 中的四舱交互。Mock 测试不替代真实浏览器的视觉审阅。
