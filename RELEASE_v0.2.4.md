## v0.2.4

### 代码审核修复
- `src/i18n.ts` — `globalThis.activeDocument` 弹出窗口兼容
- `src/services/apiService.ts` — 空catch注释、`window.setTimeout`、移除多余断言
- `src/views/RenderApiSettingTab.ts` — `vault.configDir` 适配自定义配置目录

### Bug 修复
- **Stdio 自动检测** — `checkPort()` 加入 API Key 头，开启认证后正常检测
- **Stdio 退出时序** — pending 请求跟踪，异步响应完成后再退出

### CI 质量
- ESLint 0 errors, Unit Tests 72/72, CI 全流程通过
- REST + URL MCP + Stdio MCP + 图片内联 全部回归测试通过
