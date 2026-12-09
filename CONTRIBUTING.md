# 贡献指南（Contributing）

感谢关注 RayStudioHub！在提交 Issue 或 Pull Request 前，请先阅读以下项目原则与本地验证步骤。

## 核心架构原则

1. **运行时零依赖、纯离线**：所有 Web 工坊禁止引入任何 npm 运行时依赖、CDN 资源、外部字体、`http://` / `https://` 外链、ES module（`<script type="module">`）或 CSS `@import`。
2. **经典脚本与 CommonJS 双导出**：`studios/*/src/**/*.js` 使用 IIFE 挂载到全局命名空间并附带 `module.exports`，确保浏览器直接双击 `file://` 打开和 Node.js 测试都能直接运行。
3. **双端壳安全边界不变**：不放宽 Android/HarmonyOS 虚拟域（`https://raystudiohub.local`）的白名单校验，不声明网络或广泛存储权限，不将测试目录或个人路径打入运行时产物。

## 开发与验证步骤

需要 **Node.js 22 或更新版本**（无需执行 `npm install`）：

```sh
# 1. 启动本机同源服务验证交互（默认 127.0.0.1:4173）
node scripts/serve-local.js

# 2. 运行全站 9 项目语法、离线资源与单元测试审计
node studios/RayStudioHub/scripts/auditAll.js

# 3. 同步并校验双端移动包资源一致
node scripts/build-mobile-bundle.js --target all
node scripts/build-mobile-bundle.js --target all --check

# 4. 运行仓库级测试套件
node --test tests/*.test.js
```

## 提交规范

- 中文文件请使用 **UTF-8（无 BOM）** 编码保存。
- 不要提交 `apps/android/app/src/main/assets/web/`、`apps/harmonyos/entry/src/main/resources/rawfile/web/`、`dist/`、`local.properties` 或签名证书等生成物/私密配置。
- 提交前确认以上审计与测试均 100% 通过（0 失败、0 跳过）。
