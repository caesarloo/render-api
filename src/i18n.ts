type Lang = "zh" | "en";

const strings: Record<string, Record<Lang, string>> = {
  "plugin.name": { zh: "Render API", en: "Render API" },
  "setting.serverPort": { zh: "服务器端口", en: "Server Port" },
  "setting.serverPort.desc": { zh: "REST API 服务监听端口", en: "REST API server listen port" },
  "setting.enableServerOnStart": { zh: "启动时开启服务", en: "Start Server on Launch" },
  "setting.enableServerOnStart.desc": { zh: "Obsidian 启动时自动启动 API 服务", en: "Auto-start the API server when Obsidian launches" },
  "setting.apiKey": { zh: "API 密钥", en: "API Key" },
  "setting.apiKey.desc": { zh: "留空则无需认证。设置后请求需带 X-API-Key 头", en: "Leave empty for no auth. When set, requests need X-API-Key header" },
  "setting.apiKey.generate": { zh: "生成", en: "Generate" },
  "setting.apiKey.generate.desc": { zh: "生成 64 位随机十六进制密钥并自动填入", en: "Generate a random 64-character hex key and fill it in" },
  "setting.apiKey.autoGenerate": { zh: "自动生成密钥", en: "Auto Generate Key" },
  "setting.language": { zh: "界面语言", en: "Language" },
  "setting.language.desc": { zh: "插件界面语言（默认跟随 Obsidian 系统语言）", en: "Plugin UI language (defaults to Obsidian system language)" },
  "group.server": { zh: "服务器", en: "Server" },
  "group.rendering": { zh: "渲染", en: "Rendering" },
  "group.debug": { zh: "调试", en: "Debug" },
  "setting.inlineImages": { zh: "图片内联", en: "Inline Images" },
  "setting.inlineImages.desc": { zh: "将图片转换为 base64 data URI 嵌入 HTML。关闭可加快响应、减少体积", en: "Convert images to base64 data URIs in rendered HTML. Disable for faster responses without image data." },
  "setting.debugLogEnabled": { zh: "调试日志", en: "Debug Logging" },
  "setting.debugLogEnabled.desc": { zh: "在 Obsidian 开发者控制台（Ctrl+Shift+I）输出详细调试日志", en: "Enable verbose debug logs in Obsidian Developer Console (Ctrl+Shift+I) to troubleshoot rendering issues." },
  "setting.debugLogFile": { zh: "调试日志文件", en: "Debug Log File" },
  "setting.debugLogFile.desc": { zh: "Vault 相对路径，调试日志会写入该 .md 文件（留空仅输出到控制台）", en: "Vault-relative path for debug log .md output (empty = console only)." },
  "setting.enableSettingsEndpoint": { zh: "启用远程配置 MCP 工具", en: "Enable /settings Remote Config" },
  "setting.enableSettingsEndpoint.desc": { zh: "允许通过 POST /settings 远程修改插件配置（默认关闭，建议仅调试时开启）", en: "Allow remote configuration via POST /settings (off by default, recommended for debug only)" },
  "setting.enableMcpReloadPlugin": { zh: "启用重载插件 MCP 工具", en: "Enable reload_plugin MCP Tool" },
  "setting.enableMcpReloadPlugin.desc": { zh: "通过 MCP 暴露 reload_plugin 工具（禁用并重新启用插件以加载代码变更）。默认关闭以保安全。", en: "Expose the reload_plugin tool via MCP (disables & re-enables the plugin, picking up code changes). Disabled by default for safety." },
  "setting.serverStatus": { zh: "服务器状态", en: "Server Status" },
  "setting.mcpTransport": { zh: "MCP 传输模式", en: "MCP Transport" },
  "setting.mcpTransport.desc": { zh: "stdio：独立子进程（默认，向后兼容）；URL：内嵌到 HTTP 服务（无需额外进程，配置更简单）", en: "stdio: standalone subprocess (default, backward compatible). URL: embedded in HTTP server (no extra process, simpler config)" },
  "setting.configuration": { zh: "配置", en: "Configuration" },
  "setting.mcpServer": { zh: "MCP 服务器", en: "MCP Server" },
  "setting.availableTools": { zh: "可用工具", en: "Available Tools" },
  "setting.configFor": { zh: "配置生成目标", en: "Configuration for" },
  "setting.configFor.desc": { zh: "选择 AI 工具以显示对应的 MCP 配置", en: "Select an AI tool to show its MCP configuration" },
  "setting.runningEnv": { zh: "运行环境", en: "Running Environment" },
  "setting.runningEnv.desc": { zh: "Hermes/Claude 运行在 Windows 原生环境还是 WSL", en: "Where Hermes/Claude runs: Windows native or WSL" },
  "setting.wslGatewayIp": { zh: "WSL 网关 IP", en: "WSL Gateway IP" },
  "setting.wslGatewayIp.desc": { zh: "在 WSL 中运行 `ip route | grep default` 获取网关 IP，或点击检测", en: "Run `ip route | grep default` in WSL to find your gateway IP, or click Detect" },
  "env.windows": { zh: "Windows", en: "Windows" },
  "env.wsl": { zh: "WSL", en: "WSL" },
  "agent.hermes": { zh: "Hermes Agent", en: "Hermes Agent" },
  "agent.claude": { zh: "Claude Desktop", en: "Claude Desktop" },
  "server.running": { zh: "运行中", en: "Running" },
  "server.stopped": { zh: "已停止", en: "Stopped" },
  "server.start": { zh: "启动服务", en: "Start Server" },
  "server.stop": { zh: "停止服务", en: "Stop Server" },
  "server.runningOn": { zh: "运行在 {addr}", en: "Running on {addr}" },
  "server.portUnavailable": { zh: "端口 {port} 被占用，请更换端口", en: "Port {port} is in use, please change port" },
  "server.startError": { zh: "启动服务器失败：{error}", en: "Failed to start server: {error}" },
  "cmd.startServer": { zh: "启动 Render API 服务", en: "Start Render API Server" },
  "cmd.stopServer": { zh: "停止 Render API 服务", en: "Stop Render API Server" },
  "cmd.openSettings": { zh: "打开 Render API 设置", en: "Open Render API Settings" },
  "render.dataviewDisabled": { zh: "Dataview 插件未启用或未安装", en: "Dataview plugin not enabled or not installed" },
  "render.queryError": { zh: "查询执行失败：{error}", en: "Query execution failed: {error}" },
  "render.fileNotFound": { zh: "文件未找到：{path}", en: "File not found: {path}" },
  "render.renderError": { zh: "渲染失败：{error}", en: "Render failed: {error}" },
  "tool.health": { zh: "检查服务器运行状态", en: "Check server status" },
  "tool.render_markdown": { zh: "渲染 Markdown 内容", en: "Render markdown content" },
  "tool.render_file": { zh: "按路径渲染 Vault 内文件", en: "Render a vault file by path" },
  "tool.dataview_query": { zh: "执行 Dataview DQL 查询", en: "Execute Dataview DQL queries" },
  "tool.dataviewjs": { zh: "执行 DataviewJS 代码", en: "Execute DataviewJS code" },
  "tool.reload_plugin": { zh: "重载插件", en: "reload_plugin" },
  "tool.settings": { zh: "远程配置，端口/语言/日志/开关等", en: "settings — port/language/log/toggles" },
  "mcp.configHermes": { zh: "Hermes Agent 配置", en: "Configuration for Hermes Agent" },
  "mcp.configClaude": { zh: "Claude Desktop 配置", en: "Configuration for Claude Desktop" },
  "mcp.hermesDesc.wsl": { zh: "Streamable HTTP（WSL：需使用 --noproxy * 绕过代理）— 添加到 ~/.hermes/config.yaml", en: "Streamable HTTP (WSL: use --noproxy * to bypass proxy) — Add to ~/.hermes/config.yaml" },
  "mcp.hermesDesc.windows": { zh: "Streamable HTTP — 添加到 ~/.hermes/config.yaml", en: "Streamable HTTP — Add to ~/.hermes/config.yaml" },
  "mcp.claudeDesc.wsl": { zh: "Streamable HTTP（WSL：设置 no_proxy 环境变量或使用 --noproxy）— 添加到 claude_desktop_config.json", en: "Streamable HTTP (WSL: set no_proxy env or use --noproxy) — Add to claude_desktop_config.json" },
  "mcp.claudeDesc.windows": { zh: "Streamable HTTP — 添加到 claude_desktop_config.json", en: "Streamable HTTP — Add to claude_desktop_config.json" },
  "mcp.hermesStdioDesc": { zh: "添加到 ~/.hermes/config.yaml", en: "Add to ~/.hermes/config.yaml" },
  "mcp.claudeStdioDesc": { zh: "添加到 claude_desktop_config.json", en: "Add to claude_desktop_config.json" },
  "mcp.detectFailed": { zh: "无法自动检测 WSL 网关 IP。请在 WSL 中运行 `ip route | grep default` 手动查找。", en: "Could not detect WSL gateway IP. Run `ip route | grep default` in WSL." },
  "mcp.detect": { zh: "检测", en: "Detect" },
  "copy": { zh: "复制", en: "Copy" },
  "copied": { zh: "已复制", en: "Copied!" },
};

export function t(key: string, lang: Lang = "zh"): string {
  return strings[key]?.[lang] ?? key;
}

export function detectLanguage(): Lang {
  try {
    const doc = (window as { activeDocument?: Document })?.activeDocument;
    if (!doc) return "en";
    const docLang = doc.documentElement.lang?.toLowerCase() ?? "";
    if (docLang.startsWith("zh")) return "zh";
    // Check moment locale as fallback
    const momentLang = typeof window !== "undefined" ? ((window as unknown as Record<string, unknown>).moment as { locale?: () => string })?.locale?.() : undefined;
    if (momentLang?.startsWith("zh")) return "zh";
    return "en";
  } catch {
    return "zh";
  }
}
