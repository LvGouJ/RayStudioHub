## 变更说明

<!-- 简述本次改动的目的与涉及范围 -->

## 核对清单

- [ ] 保持运行时零依赖、纯离线（无外部 URL / CDN / ES module / `@import`）
- [ ] 已运行 `node studios/RayStudioHub/scripts/auditAll.js` 且 9/9 通过
- [ ] 已运行 `node scripts/build-mobile-bundle.js --target all` 与 `--check` 通过
- [ ] 已运行 `node --test tests/*.test.js` 全部通过
- [ ] 未包含本机路径、签名密钥或构建产物目录
