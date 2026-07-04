import { Notice, Plugin } from "obsidian";
import { ApiServer } from "./services/apiService";
import { RenderService } from "./services/renderService";
import { RenderApiSettingTab } from "./views/RenderApiSettingTab";
import { t, detectLanguage } from "./i18n";
import type { RenderApiSettings } from "./types";
import { DEFAULT_SETTINGS } from "./types";

/** Injected at build time by esbuild — the bundled mcp-server.js source code. */
declare const MCP_SERVER_CODE: string;

export default class RenderApiPlugin extends Plugin {
  settings!: RenderApiSettings;
  apiServer: ApiServer | null = null;

  // Keep a component reference for MarkdownRenderer
  readonly _component = this;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.debugLog("[Render API] Plugin loaded, settings:", this.settings);

    // Write mcp-server.js to disk so MCP stdio works for marketplace users
    // Only needed in stdio mode (SSE mode embeds MCP directly in apiService)
    if (this.settings.mcpTransport === "stdio") {
      await this.writeMcpServerFile();
    }

    this.addCommand({
      id: "start-server",
      name: t("cmd.startServer", this.settings.language),
      callback: () => void this.startApiServer(),
    });

    this.addCommand({
      id: "stop-server",
      name: t("cmd.stopServer", this.settings.language),
      callback: () => void this.stopApiServer(),
    });

    this.addCommand({
      id: "open-settings",
      name: t("cmd.openSettings", this.settings.language),
      callback: () => {
        const setting = (this.app as unknown as Record<string, unknown>).setting as Record<string, unknown>;
        (setting.open as () => void)();
        (setting.openTabById as (id: string) => void)("render-api");
      },
    });

    this.addSettingTab(new RenderApiSettingTab(this.app, this));
    this.debugLog("[Render API] Setting tab registered");

    if (this.settings.enableServerOnStart) {
      this.debugLog("[Render API] enableServerOnStart=true, waiting for layout ready...");
      this.app.workspace.onLayoutReady(() => {
        this.debugLog("[Render API] Layout ready, starting server...");
        void this.startApiServer();
      });
    } else {
      this.debugLog("[Render API] enableServerOnStart=false, server will not start automatically");
    }
  }

  onunload(): void {
    void this.stopApiServer();
    this.debugLog("[Render API] Plugin unloaded");
  }

  async loadSettings(): Promise<void> {
    const loaded: unknown = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    // Auto-detect language from Obsidian if user hasn't explicitly changed it
    if (this.settings.language === DEFAULT_SETTINGS.language) {
      this.settings.language = detectLanguage();
    }
  }

  /** Write the embedded MCP server script to the plugin directory on first load. */
  private async writeMcpServerFile(): Promise<void> {
    try {
      const pluginDir = `${this.app.vault.configDir}/plugins/render-api`;
      const adapter = this.app.vault.adapter;
      // Ensure directory exists
      if (!(await adapter.exists(pluginDir))) {
        await adapter.mkdir(pluginDir);
      }
      const targetPath = `${pluginDir}/mcp-server.js`;
      const existing = await adapter.exists(targetPath);
      if (existing) {
        // Check if existing file matches embedded code — skip write if unchanged
        const current = await adapter.read(targetPath);
        if (current === MCP_SERVER_CODE) return;
      }
      await adapter.write(targetPath, MCP_SERVER_CODE);
      this.debugLog("[Render API] mcp-server.js written to", targetPath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.debugLog("[Render API] Failed to write mcp-server.js:", msg);
    }
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  async startApiServer(): Promise<void> {
    if (this.apiServer?.isRunning) {
      this.debugLog("[Render API] Server already running at", this.apiServer.address);
      new Notice(`Render API 已在 ${this.apiServer.address} 运行`);
      return;
    }

    this.debugLog("[Render API] Creating ApiServer instance...");
    try {
      this.apiServer = new ApiServer(this);
      this.debugLog("[Render API] Calling apiServer.start() on port", this.settings.serverPort);
      await this.apiServer.start(this.settings.serverPort);
      this.debugLog("[Render API] Server started successfully at", this.apiServer.address);
      new Notice(`Render API 服务已启动 → ${this.apiServer.address}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.debugLog("[Render API] Failed to start server:", err);
      if (msg.includes("in use")) {
        new Notice(t("server.portUnavailable", this.settings.language).replace("{port}", String(this.settings.serverPort)));
      } else {
        new Notice(t("server.startError", this.settings.language).replace("{error}", msg));
      }
      this.apiServer = null;
    }
  }

  async stopApiServer(): Promise<void> {
    if (!this.apiServer?.isRunning) return;
    await this.apiServer.stop();
    new Notice("Render API 服务已停止");
    this.apiServer = null;
  }

  getRenderService(): RenderService {
    return new RenderService(this.app, this._component, this.settings.debugLogEnabled, this.settings.debugLogFile);
  }

  debugLog(message: string, details?: unknown): void {
    if (!this.settings?.debugLogEnabled) return;
    if (details === undefined) {
      console.debug(message);
    } else {
      console.debug(message, details);
    }
  }
}
