import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type { SettingDefinitionItem } from "obsidian";
import type RenderApiPlugin from "../main";
import type { Lang, McpTransport } from "../types";
import { DEFAULT_SETTINGS } from "../types";
import { t } from "../i18n";
import * as os from "node:os";

export class RenderApiSettingTab extends PluginSettingTab {
  private selectedAgent: "hermes" | "claude" = "hermes";
  private selectedEnv: "windows" | "wsl" = "windows";
  private wslGatewayIp = "";

  /** Shorthand for t(key, lang). */
  private tt(key: string): string {
    return t(key, this.plugin.settings.language);
  }

  /** Append default value hint for a setting key when it differs from default. */
  private defHint(key: keyof typeof DEFAULT_SETTINGS): string {
    const lang = this.plugin.settings.language;
    const current = this.plugin.settings[key];
    const def = DEFAULT_SETTINGS[key];
    if (current === def) return "";
    const label = lang === "zh" ? " (默认: " : " (default: ";
    // Special case: language default is auto-detected from Obsidian
    if (key === "language") {
      const sysHint = lang === "zh" ? "跟随Obsidian" : "Follow Obsidian";
      return label + sysHint + ")";
    }
    const val = typeof def === "string" && !def ? `""` : String(def);
    return label + val + ")";
  }

  constructor(
    app: App,
    private readonly plugin: RenderApiPlugin,
  ) {
    super(app, plugin);
  }

  private addCodeBlock(container: HTMLElement, text: string, cls: string): void {
    const wrapper = container.createEl("div", { cls: "render-api-code-wrapper" });
    const pre = wrapper.createEl("pre", { cls });
    pre.createEl("code", { text });

    const copyBtn = wrapper.createEl("button", {
      cls: "render-api-copy-btn",
      text: this.tt("copy"),
    });
    copyBtn.addEventListener("click", () => {
      void (async () => {
        try {
          await navigator.clipboard.writeText(text);
          copyBtn.setText(this.tt("copied"));
          window.setTimeout(() => {
            copyBtn.setText(this.tt("copy"));
          }, 2000);
        } catch {
          const range = activeDocument.createRange();
          range.selectNodeContents(pre);
          const sel = window.getSelection();
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(range);
          }
          copyBtn.setText(this.tt("copied"));
          window.setTimeout(() => {
            copyBtn.setText(this.tt("copy"));
          }, 2000);
        }
      })();
    });
  }

  /** Auto-detect the WSL gateway IP from Windows network interfaces. */
  private detectWslGatewayIp(): string | null {
    try {
      const interfaces = os.networkInterfaces();
      for (const [name, addrs] of Object.entries(interfaces)) {
        if (!addrs) continue;
        if (name.toLowerCase().includes("wsl")) {
          for (const addr of addrs) {
            if (addr.family === "IPv4" && !addr.internal) {
              return addr.address;
            }
          }
        }
      }
      for (const [, addrs] of Object.entries(interfaces)) {
        if (!addrs) continue;
        for (const addr of addrs) {
          if (addr.family === "IPv4" && addr.address.startsWith("172.") && !addr.internal) {
            return addr.address;
          }
        }
      }
    } catch {
      // ignore
    }
    return null;
  }

  /** Return YAML header lines for API key, or empty array if no key set. */
  private apiKeyHeaderYaml(): string[] {
    const key = this.plugin.settings.apiKey;
    if (!key) return [];
    return ["    headers:", `      X-API-Key: ${key}`];
  }

  /** Return the headers object for Claude JSON config, or undefined if no key set. */
  private apiKeyHeaderClaude(): Record<string, string> | undefined {
    const key = this.plugin.settings.apiKey;
    if (!key) return undefined;
    return { "X-API-Key": key };
  }

  /** Build the settings UI into the given container element. */
  private renderSettings(containerEl: HTMLElement): void {
    containerEl.empty();

    // ═══════════════════════════════════════════
    //  语言
    // ═══════════════════════════════════════════
    new Setting(containerEl)
      .setName(this.tt("setting.language"))
      .setDesc(this.tt("setting.language.desc") + this.defHint("language"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("zh", "中文")
          .addOption("en", "English")
          .setValue(this.plugin.settings.language)
          .onChange(async (value: string) => {
            this.plugin.settings.language = value as Lang;
            await this.plugin.saveSettings();
            this.renderSettings(containerEl);
          }),
      );

    // ═══════════════════════════════════════════
    //  服务器
    // ═══════════════════════════════════════════
    new Setting(containerEl).setName(this.tt("group.server")).setHeading();

    const isRunning = this.plugin.apiServer?.isRunning ?? false;
    new Setting(containerEl)
      .setName("")
      .setDesc(isRunning
        ? this.tt("server.runningOn").replace("{addr}", this.plugin.apiServer!.address)
        : this.tt("server.stopped"))
      .addButton((btn) => {
        btn.setButtonText(isRunning ? this.tt("server.stop") : this.tt("server.start"));
        btn.setCta();
        btn.onClick(async () => {
          if (isRunning) {
            await this.plugin.stopApiServer();
          } else {
            await this.plugin.startApiServer();
          }
          this.renderSettings(containerEl);
        });
      });

    new Setting(containerEl)
      .setName(this.tt("setting.serverPort"))
      .setDesc(this.tt("setting.serverPort.desc") + this.defHint("serverPort"))
      .addText((text) =>
        text
          .setPlaceholder("27123")
          .setValue(String(this.plugin.settings.serverPort))
          .onChange(async (value) => {
            this.plugin.settings.serverPort = parseInt(value, 10) || 27123;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName(this.tt("setting.enableServerOnStart"))
      .setDesc(this.tt("setting.enableServerOnStart.desc") + this.defHint("enableServerOnStart"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableServerOnStart)
          .onChange(async (value) => {
            this.plugin.settings.enableServerOnStart = value;
            await this.plugin.saveSettings();
          }),
      );

    // ═══════════════════════════════════════════
    //  渲染
    // ═══════════════════════════════════════════
    new Setting(containerEl).setName(this.tt("group.rendering")).setHeading();

    new Setting(containerEl)
      .setName(this.tt("setting.inlineImages"))
      .setDesc(this.tt("setting.inlineImages.desc") + this.defHint("inlineImages"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.inlineImages)
          .onChange(async (value) => {
            this.plugin.settings.inlineImages = value;
            await this.plugin.saveSettings();
          }),
      );


    // ═══════════════════════════════════════════
    //  MCP
    // ═══════════════════════════════════════════
    new Setting(containerEl).setName(this.tt("setting.mcpServer")).setHeading();

    // API Key
    new Setting(containerEl)
      .setName(this.tt("setting.apiKey"))
      .setDesc(this.tt("setting.apiKey.desc"))
      .addText((text) =>
        text
          .setPlaceholder("")
          .setValue(this.plugin.settings.apiKey)
          .onChange(async (value) => {
            this.plugin.settings.apiKey = value;
            await this.plugin.saveSettings();
          }),
      )
      .addButton((btn) =>
        btn
          .setButtonText(this.tt("setting.apiKey.generate"))
          .setCta()
          .onClick(async () => {
            const bytes = new Uint8Array(32);
            crypto.getRandomValues(bytes);
            const key = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
            this.plugin.settings.apiKey = key;
            await this.plugin.saveSettings();
            this.renderSettings(containerEl);
          }),
      )
      .addButton((btn) =>
        btn
          .setButtonText(this.tt("setting.apiKey.clear"))
          .onClick(async () => {
            this.plugin.settings.apiKey = "";
            await this.plugin.saveSettings();
            this.renderSettings(containerEl);
          }),
      );

    // Transport mode
    new Setting(containerEl)
      .setName(this.tt("setting.mcpTransport"))
      .setDesc(this.tt("setting.mcpTransport.desc") + this.defHint("mcpTransport"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("stdio", "Stdio")
          .addOption("streamable-http", "URL")
          .setValue(this.plugin.settings.mcpTransport === "sse" ? "streamable-http" : this.plugin.settings.mcpTransport)
          .onChange(async (value: string) => {
            this.plugin.settings.mcpTransport = value as McpTransport;
            await this.plugin.saveSettings();
            const scrollContainer = containerEl.closest(".vertical-tab-content") || containerEl.parentElement;
            const savedScroll = scrollContainer?.scrollTop ?? 0;
            this.renderSettings(containerEl);
            window.requestAnimationFrame(() => {
              if (scrollContainer) scrollContainer.scrollTop = savedScroll;
            });
          }),
      );


    // ── MCP config code block ──
    const transport = this.plugin.settings.mcpTransport === "sse" ? "streamable-http" : this.plugin.settings.mcpTransport;
    const mcpConfigEl = containerEl.createEl("div", { cls: "render-api-mcp-config" });

    // Agent selector
    new Setting(mcpConfigEl)
      .setName(this.tt("setting.configFor"))
      .setDesc(this.tt("setting.configFor.desc"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("hermes", this.tt("agent.hermes"))
          .addOption("claude", this.tt("agent.claude"))
          .setValue(this.selectedAgent)
          .onChange((value: string) => {
            this.selectedAgent = value as "hermes" | "claude";
            const scrollContainer = containerEl.closest(".vertical-tab-content") || containerEl.parentElement;
            const savedScroll = scrollContainer?.scrollTop ?? 0;
            this.renderSettings(containerEl);
            window.requestAnimationFrame(() => {
              if (scrollContainer) scrollContainer.scrollTop = savedScroll;
            });
          }),
      );

    // Environment selector
    {
      new Setting(mcpConfigEl)
        .setName(this.tt("setting.runningEnv"))
        .setDesc(this.tt("setting.runningEnv.desc"))
        .addDropdown((dropdown) =>
          dropdown
            .addOption("windows", this.tt("env.windows"))
            .addOption("wsl", this.tt("env.wsl"))
            .setValue(this.selectedEnv)
            .onChange((value: string) => {
              this.selectedEnv = value as "windows" | "wsl";
              const scrollContainer = containerEl.closest(".vertical-tab-content") || containerEl.parentElement;
              const savedScroll = scrollContainer?.scrollTop ?? 0;
              this.renderSettings(containerEl);
              window.requestAnimationFrame(() => {
                if (scrollContainer) scrollContainer.scrollTop = savedScroll;
              });
            }),
        );

      if (this.selectedEnv === "wsl" && transport !== "stdio") {
        new Setting(mcpConfigEl)
          .setName(this.tt("setting.wslGatewayIp"))
          .setDesc(this.tt("setting.wslGatewayIp.desc"))
          .addText((text) =>
            text
              .setPlaceholder("172.17.64.1")
              .setValue(this.wslGatewayIp)
              .onChange((value) => {
                this.wslGatewayIp = value || "";
                const scrollContainer = containerEl.closest(".vertical-tab-content") || containerEl.parentElement;
                const savedScroll = scrollContainer?.scrollTop ?? 0;
                this.renderSettings(containerEl);
                window.requestAnimationFrame(() => {
                  if (scrollContainer) scrollContainer.scrollTop = savedScroll;
                });
              }),
          )
          .addButton((btn) =>
            btn.setButtonText(this.tt("mcp.detect"))
              .setCta()
              .onClick(() => {
                const ip = this.detectWslGatewayIp();
                if (ip) {
                  this.wslGatewayIp = ip;
                  const scrollContainer = containerEl.closest(".vertical-tab-content") || containerEl.parentElement;
                  const savedScroll = scrollContainer?.scrollTop ?? 0;
                  this.renderSettings(containerEl);
                  window.requestAnimationFrame(() => {
                    if (scrollContainer) scrollContainer.scrollTop = savedScroll;
                  });
                } else {
                  new Notice(this.tt("mcp.detectFailed"));
                }
              }),
          );
      }
    }

    // Config code blocks
    if (transport === "streamable-http") {
      const port = this.plugin.settings.serverPort;
      const host = this.selectedEnv === "wsl" ? (this.wslGatewayIp || "localhost") : "localhost";
      const url = `http://${host}:${port}/mcp`;

      if (this.selectedAgent === "hermes") {
        const yaml = [
          "mcp_servers:",
          "  render-api:",
          `    url: ${url}`,
          ...this.apiKeyHeaderYaml(),
          "    enabled: true",
        ].join("\n");
        new Setting(mcpConfigEl).setName(this.tt("mcp.configHermes")).setHeading();
        mcpConfigEl.createEl("p", {
          cls: "setting-item-description",
          text: this.selectedEnv === "wsl" ? this.tt("mcp.hermesDesc.wsl") : this.tt("mcp.hermesDesc.windows"),
        });
        this.addCodeBlock(mcpConfigEl, yaml, "language-yaml");
      } else {
        const claudeObj: Record<string, unknown> = { mcpServers: { "render-api": { url } } };
        const h = this.apiKeyHeaderClaude();
        if (h) {
          (claudeObj.mcpServers as Record<string, unknown>)["render-api"] = { url, headers: h };
        }
        const claudeJson = JSON.stringify(claudeObj, null, 2);
        new Setting(mcpConfigEl).setName(this.tt("mcp.configClaude")).setHeading();
        mcpConfigEl.createEl("p", {
          cls: "setting-item-description",
          text: this.selectedEnv === "wsl" ? this.tt("mcp.claudeDesc.wsl") : this.tt("mcp.claudeDesc.windows"),
        });
        this.addCodeBlock(mcpConfigEl, claudeJson, "language-json");
      }
    } else if (transport === "stdio") {
      const adapter = this.app.vault.adapter as { getBasePath?: () => string };
      const vaultBasePath = adapter.getBasePath?.() ?? "";
      const configDir = this.app.vault.configDir;
      const fullConfigPath = (vaultBasePath
        ? `${vaultBasePath}/${configDir}`
        : configDir).replace(/\\/g, "/");
      const port = this.plugin.settings.serverPort;

      let command: string;
      let serverPath: string;
      if (this.selectedEnv === "wsl") {
        command = "/mnt/c/Program Files/nodejs/node.exe";
        serverPath = fullConfigPath.replace(/^([A-Za-z]):\//, (_match: string, driveLetter: string) => `/mnt/${driveLetter.toLowerCase()}/`);
        serverPath = `${serverPath}/plugins/render-api/mcp-server.js`;
      } else {
        command = "node";
        serverPath = `${fullConfigPath}/plugins/render-api/mcp-server.js`;
      }

      if (this.selectedAgent === "hermes") {
        const key = this.plugin.settings.apiKey;
        const hermesYaml = [
          "mcp_servers:",
          "  render-api:",
          `    command: ${command}`,
          `    args:`,
          `      - ${serverPath}`,
          `      - --port`,
          `      - ${port}`,
          ...(key ? [`    env:`, `      RENDER_API_KEY: ${key}`] : []),
          "    enabled: true",
        ].join("\n");
        new Setting(mcpConfigEl).setName(this.tt("mcp.configHermes")).setHeading();
        mcpConfigEl.createEl("p", {
          cls: "setting-item-description",
          text: this.tt("mcp.hermesStdioDesc"),
        });
        this.addCodeBlock(mcpConfigEl, hermesYaml, "language-yaml");
      } else {
        const claudeJson = JSON.stringify(
          {
            mcpServers: {
              "render-api": {
                command,
                args: [serverPath, "--port", String(port)],
              },
            },
          },
          null,
          2,
        );
        new Setting(mcpConfigEl).setName(this.tt("mcp.configClaude")).setHeading();
        mcpConfigEl.createEl("p", {
          cls: "setting-item-description",
          text: this.tt("mcp.claudeStdioDesc"),
        });
        this.addCodeBlock(mcpConfigEl, claudeJson, "language-json");
      }
    }

    // ═══════════════════════════════════════════
    //  调试
    // ═══════════════════════════════════════════
    new Setting(containerEl).setName(this.tt("group.debug")).setHeading();

    new Setting(containerEl)
      .setName(this.tt("setting.debugLogEnabled"))
      .setDesc(this.tt("setting.debugLogEnabled.desc") + this.defHint("debugLogEnabled"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.debugLogEnabled)
          .onChange(async (value) => {
            this.plugin.settings.debugLogEnabled = value;
            await this.plugin.saveSettings();
          }),
      );

    if (this.plugin.settings.debugLogEnabled) {
      new Setting(containerEl)
        .setName(this.tt("setting.debugLogFile"))
        .setDesc(this.tt("setting.debugLogFile.desc") + this.defHint("debugLogFile"))
        .addText((text) =>
          text
            .setPlaceholder(`${this.plugin.app.vault.configDir}/plugins/render-api/debug.md`)
            .setValue(this.plugin.settings.debugLogFile)
            .onChange(async (value) => {
              this.plugin.settings.debugLogFile = value;
              await this.plugin.saveSettings();
            }),
        );
    }

    // reload_plugin toggle
    new Setting(containerEl)
      .setName(this.tt("setting.enableMcpReloadPlugin"))
      .setDesc(this.tt("setting.enableMcpReloadPlugin.desc") + this.defHint("enableMcpReloadPlugin"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableMcpReloadPlugin)
          .onChange(async (value) => {
            this.plugin.settings.enableMcpReloadPlugin = value;
            await this.plugin.saveSettings();
            const scrollContainer = containerEl.closest(".vertical-tab-content") || containerEl.parentElement;
            const savedScroll = scrollContainer?.scrollTop ?? 0;
            this.renderSettings(containerEl);
            window.requestAnimationFrame(() => {
              if (scrollContainer) scrollContainer.scrollTop = savedScroll;
            });
          }),
      );

    // Enable settings endpoint
    new Setting(containerEl)
      .setName(this.tt("setting.enableSettingsEndpoint"))
      .setDesc(this.tt("setting.enableSettingsEndpoint.desc") + this.defHint("enableSettingsEndpoint"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableSettingsEndpoint)
          .onChange(async (value) => {
            this.plugin.settings.enableSettingsEndpoint = value;
            await this.plugin.saveSettings();
            const scrollContainer = containerEl.closest(".vertical-tab-content") || containerEl.parentElement;
            const savedScroll = scrollContainer?.scrollTop ?? 0;
            this.renderSettings(containerEl);
            window.requestAnimationFrame(() => {
              if (scrollContainer) scrollContainer.scrollTop = savedScroll;
            });
          }),
      );

    // ═══════════════════════════════════════════
    //  可用工具
    // ═══════════════════════════════════════════
    new Setting(containerEl).setName(this.tt("setting.availableTools")).setHeading();
    const toolList = containerEl.createEl("ul");
    const tools: Array<{ name: string; descKey: string }> = [
      { name: "health", descKey: "tool.health" },
      { name: "render_markdown", descKey: "tool.render_markdown" },
      { name: "render_file", descKey: "tool.render_file" },
      { name: "dataview_query", descKey: "tool.dataview_query" },
      { name: "dataviewjs", descKey: "tool.dataviewjs" },
    ];
    if (this.plugin.settings.enableMcpReloadPlugin) {
      tools.push({ name: "reload_plugin", descKey: "tool.reload_plugin" });
    }
    if (this.plugin.settings.enableSettingsEndpoint) {
      tools.push({ name: "settings", descKey: "tool.settings" });
    }
    for (const tDef of tools) {
      const li = toolList.createEl("li");
      li.createEl("strong", { text: tDef.name });
      li.appendText(` — ${this.tt(tDef.descKey)}`);
    }
  }

  /** Backward compatibility with Obsidian <1.13.0 — called by the framework. */
  display(): void {
    this.renderSettings(this.containerEl);
  }

  /** @since Obsidian 1.13.0 — preferred over display(). */
  getSettingDefinitions(): SettingDefinitionItem[] {
    this.renderSettings(this.containerEl);
    return [];
  }
}
