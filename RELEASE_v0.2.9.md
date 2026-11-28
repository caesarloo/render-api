# Render API v0.2.9

[English](#english) | [中文](#chinese)

---

## English

**Release Date:** 2026-11-28

### Update

This release aligns the repository's lint setup with Obsidian's official ruleset and fixes the issues it surfaced; no API changes.

**1. Lint aligned with eslint-plugin-obsidianmd recommended**

`eslint.config.mjs` now builds on `obsidianmd.configs.recommended`, keeping the repo-specific `prefer-create-el: error` and `no-console` allowances, and the plugin is pinned to 0.6.0. Test files are exempt from type-strict rules, since mocks are not plugin code.

**2. MCP arguments no longer stringify objects**

All MCP tool arguments are converted through a typed helper that accepts only string/number/boolean. Passing an object (for example `{"content": {"text": "..."}}`) now yields an empty string instead of forwarding `[object Object]` into rendering.

**3. Dependency updates tracked automatically**

Added `.github/dependabot.yml` (weekly npm checks, at most 5 open PRs) so future rule and dependency changes surface as pull requests.

**4. Line endings normalized to LF**

All tracked text files now use LF, with `.gitattributes` (`* text=auto eol=lf`) keeping it that way.

### Release Assets

- `dist/main.js` - Plugin main program
- `dist/manifest.json` - Plugin manifest
- `dist/styles.css` - Plugin styles

---

## Chinese / 中文

**发布日期：** 2026-11-28

### 版本更新

本版把仓库的 lint 配置对齐到 Obsidian 官方规则集，并修掉它报出的问题；接口无变化。

**1. lint 配置对齐 eslint-plugin-obsidianmd 的 recommended**

`eslint.config.mjs` 改为以 `obsidianmd.configs.recommended` 为基座（保留本仓库的 `prefer-create-el: error` 与 `no-console` 例外），插件固定 0.6.0。测试文件不适用类型严格规则（mock 不是插件源码）。

**2. MCP 参数不再把对象转成字符串**

所有 MCP 工具参数都经一个类型化工具函数转换，只接受字符串/数字/布尔。传对象时（如 `{"content": {"text": "..."}}`）现在得到空字符串，不再把 `[object Object]` 转发进渲染。

**3. 依赖更新自动跟踪**

新增 `.github/dependabot.yml`（每周检查 npm 依赖，最多 5 个 PR），后续规则与依赖变化会以 PR 形式出现。

**4. 行尾统一为 LF**

所有跟踪的文本文件改为 LF，并用 `.gitattributes`（`* text=auto eol=lf`）固定。

### 发布附件

- `dist/main.js` - 插件主程序
- `dist/manifest.json` - 插件清单
- `dist/styles.css` - 插件样式
