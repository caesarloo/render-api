import type { Plugin } from "obsidian";
import type { ApiServer } from "./services/apiService";

export type McpTransport = "stdio" | "sse" | "streamable-http";
export type Lang = "zh" | "en";

export interface RenderApiSettings {
  serverPort: number;
  enableServerOnStart: boolean;
  apiKey: string; // empty = no auth
  language: "zh" | "en";
  mcpTransport: McpTransport; // "stdio" (default) or "sse"
  /** Whether to inline app:// images as base64 data URIs by default (default: false). Per-request inlineImages overrides this. */
  inlineImages: boolean;
  /** Enable verbose debug logging to Obsidian Developer Console (default: false). */
  debugLogEnabled: boolean;
  /** Vault-relative path for debug log output as .md file (empty = no file logging). e.g. ".obsidian/plugins/render-api/debug.md" */
  debugLogFile: string;
  /** Enable the reload_plugin MCP tool (default: false). When disabled, the tool is hidden from tools/list. */
  enableMcpReloadPlugin: boolean;
  /** Enable the POST /settings endpoint for remote configuration (default: true). */
  enableSettingsEndpoint: boolean;
}

export interface RenderResult {
  success: boolean;
  data?: string | Record<string, unknown>;
  html?: string;
  text?: string;
  error?: string;
  mimeType?: string;
  /**
   * Optional meta-note separate from the rendered content. Set when the
   * Obsidian window was in the background (minimized/occluded) and some
   * content (e.g. Tasks query blocks) could not be fully rendered —
   * informs the caller that activating the window and retrying yields
   * complete results.
   */
  warning?: string;
}

export interface RenderRequest {
  /** Raw markdown content to render */
  content?: string;
  /** Vault file path relative to vault root */
  filePath?: string;
  /** Source path for resolving relative links/images in content (vault-relative) */
  sourcePath?: string;
  /** Dataview DQL query (e.g. "TABLE ... FROM ...") */
  query?: string;
  /** DataviewJS code */
  code?: string;
  /** Output format: "html" (default) | "text" | "json" */
  format?: "html" | "text" | "json";
  /** Whether to inline app:// images as base64 data URIs (default: false, controlled by settings.inlineImages. Set true to inline, false to output filesystem paths for tools). */
  inlineImages?: boolean;
}

export interface RenderApiPlugin extends Plugin {
  settings: RenderApiSettings;
  apiServer: ApiServer | null;
  saveSettings(): Promise<void>;
  debugLog(message: string, details?: unknown): void;
  /** Used as a Component for MarkdownRenderer */
  _component: Plugin;
}

export const VIEW_TYPE_RENDER_API = "render-api-panel";

export const DEFAULT_SETTINGS: RenderApiSettings = {
  serverPort: 27123,
  enableServerOnStart: false,
  apiKey: "",
  language: "zh",
  mcpTransport: "stdio",
  /** Whether to inline app:// images as base64 data URIs globally. false = output filesystem paths (better for MCP tools). Per-request inlineImages overrides this. */
  inlineImages: false,
  debugLogEnabled: false,
  /** Vault-relative path for debug log output as .md file. Empty = disabled. */
  debugLogFile: "",
  /** Whether to show the reload_plugin MCP tool (disabled by default for safety). */
  enableMcpReloadPlugin: false,
  /** Enable remote configuration via POST /settings (disabled by default for safety). */
  enableSettingsEndpoint: false,
};
