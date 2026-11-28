import {
  App,
  Component,
  MarkdownRenderer,
  TFile,
} from "obsidian";

import type { RenderResult, RenderRequest } from "src/types";

// MIME type map for image file extensions
const MIME_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  bmp: "image/bmp",
  ico: "image/x-icon",
  tiff: "image/tiff",
  tif: "image/tiff",
  avif: "image/avif",
};

/**
 * Minimal interface for the dataview plugin's exposed API.
 */
interface DataviewAPI {
  query(query: string): Promise<{ successful: boolean; value: unknown; type: string }>;
  execute(code: string, ...args: unknown[]): Promise<unknown>;
  [key: string]: unknown;
}

/**
 * Service responsible for rendering markdown / dataview content.
 *
 * Strategies:
 * 1. Dataview DQL — uses the dataview plugin's eval pipeline
 * 2. DataviewJS — executes arbitrary dv.* code via dataview's API
 * 3. General markdown — uses Obsidian's MarkdownRenderer, waits for
 *    post-processor (dataview, tasks, etc.) completion via microtask
 */
export class RenderService {
  constructor(
    private readonly app: App,
    private readonly component: Component,
    private readonly debugLogEnabled: boolean = false,
    private readonly debugLogFile: string = "",
  ) {
    // Read the Obsidian attachment folder configuration at construction time.
    // This value changes rarely (only when the user edits settings), so caching
    // once per RenderService instance is fine.
    this._attachmentFolder = this.readAttachmentFolderConfig();
  }

  /** Cached Obsidian attachment folder path config (e.g. "Attachments", "./Attachments", null for "same folder"). */
  private readonly _attachmentFolder: string | null;

  /** True when animation frames were paused during the last render (minimized/occluded window). */
  private framesPaused = false;

  /**
   * Read Obsidian's `attachmentFolderPath` vault config.
   * Returns null when unset/empty (meaning "same folder as the note").
   */
  private readAttachmentFolderConfig(): string | null {
    try {
      const vault = this.app.vault as unknown as Record<string, unknown>;
      const getConfig = vault.getConfig as ((key: string) => unknown) | undefined;
      if (typeof getConfig !== "function") return null;
      const raw = getConfig("attachmentFolderPath");
      if (raw == null) return null;
      const folder = String(raw).trim();
      return folder === "" || folder === "/" ? null : folder;
    } catch {
      return null;
    }
  }

  /**
   * Resolve a bare embed filename (no directory component) to the correct
   * vault path, taking Obsidian's `attachmentFolderPath` config into account.
   *
   * - `null`/"" → same folder as the source note
   * - `"./xxx"` → subfolder relative to the source note's directory
   * - `"../xxx"` → relative path going up from the source note's directory
   * - `"Attachments"` → vault-root-relative folder
   */
  private resolveEmbedPath(sourcePath: string, embedPath: string): string {
    const dir = sourcePath.includes("/")
      ? sourcePath.replace(/\/[^/]+$/, "")
      : "";

    if (this._attachmentFolder == null) {
      // Same folder as the source note
      return dir ? `${dir}/${embedPath}` : embedPath;
    }

    const config = this._attachmentFolder;

    // Relative to source directory:  "./Attachments" or "./sub/Attachments"
    if (config.startsWith("./")) {
      const suffix = config.slice(2);
      const base = dir ? `${dir}/` : "";
      return suffix ? `${base}${suffix}/${embedPath}` : `${base}${embedPath}`;
    }

    // Relative going up:  "../media" or "../../shared/media"
    if (config.startsWith("../")) {
      let folder = dir;
      let remaining = config;
      while (remaining.startsWith("../")) {
        const lastSlash = folder.lastIndexOf("/");
        folder = lastSlash >= 0 ? folder.slice(0, lastSlash) : "";
        remaining = remaining.slice(3);
      }
      const base = folder ? `${folder}/` : "";
      return remaining ? `${base}${remaining}/${embedPath}` : `${base}${embedPath}`;
    }

    // Vault-root-relative – config is a bare name like "Attachments"
    // or a full vault-relative path like "shared/media"
    const prefix = config.replace(/^\//, "");
    return `${prefix}/${embedPath}`;
  }

  /** Log buffer for .md file output (accumulates during a render call). */
  private readonly _logBuffer: string[] = [];

  /** Log only when debugLogEnabled is true. */
  private log(...args: unknown[]): void {
    if (this.debugLogEnabled) {
      console.debug("[Render API]", ...args);
      this._logBuffer.push(`[LOG] ${args.map(String).join(" ")}`);
    }
  }

  private logWarn(...args: unknown[]): void {
    if (this.debugLogEnabled) {
      console.warn("[Render API]", ...args);
      this._logBuffer.push(`[WARN] ${args.map(String).join(" ")}`);
    }
  }

  private logError(...args: unknown[]): void {
    if (this.debugLogEnabled) {
      console.error("[Render API]", ...args);
      this._logBuffer.push(`[ERR]  ${args.map(String).join(" ")}`);
    }
  }

  /**
   * Append the accumulated log buffer to the configured .md debug log file.
   * Called after each render() completes.
   */
  private async flushDebugLogToFile(): Promise<void> {
    if (!this.debugLogFile || this._logBuffer.length === 0) return;
    const lines = this._logBuffer.splice(0); // drain
    try {
      const adapter = this.app.vault.adapter;
      // Read existing content to append
      let existing = "";
      try {
        existing = await adapter.read(this.debugLogFile);
      } catch {
        // File doesn't exist yet — that's fine
      }
      const now = new Date();
      // Format as local time (CST/UTC+8): "2026-07-04 06:50:06"
      const pad = (n: number) => String(n).padStart(2, "0");
      const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      const heading = existing ? `\n\n---\n## ${timestamp}\n` : `# Render API Debug Log\n\n## ${timestamp}\n`;
      const body = lines.map((l) => `- ${l}`).join("\n");
      await adapter.write(this.debugLogFile, existing + heading + body + "\n");
    } catch (err) {
      // Silently ignore file write errors — debugging aid shouldn't break rendering
      const msg = err instanceof Error ? err.message : String(err);
      console.warn("[Render API] Failed to write debug log file:", msg);
    }
  }

  /**
   * Render a request. Tries dataview first if applicable, falls back to
   * generic markdown rendering.
   */
  async render(req: RenderRequest): Promise<RenderResult> {
    try {
      if (req.query) {
        return await this.renderDataviewQuery(req.query, req.format);
      }
      if (req.code) {
        return await this.renderDataviewJS(req.code, req.format);
      }
      if (req.filePath) {
        this.log("render() filePath branch: filePath=", JSON.stringify(req.filePath), "format=", req.format, "inlineImages=", req.inlineImages);
        const file = this.app.vault.getAbstractFileByPath(req.filePath);
        if (!file || !(file instanceof TFile)) {
          this.logWarn("render() filePath branch: FILE NOT FOUND:", req.filePath);
          return { success: false, error: `File not found: ${req.filePath}` };
        }
        this.log("render() filePath branch: file FOUND, reading content...");
        const content = await this.app.vault.read(file);
        this.log("render() filePath branch: content read, length=", content.length, "calling renderMarkdown");
        return await this.renderMarkdown(content, req.filePath, req.format, req.inlineImages);
      }
      if (req.content) {
        // Use explicit sourcePath if provided, otherwise empty (no path context)
        const sourcePath = req.sourcePath ?? "";
        return await this.renderMarkdown(req.content, sourcePath, req.format, req.inlineImages);
      }
      return { success: false, error: "No content, query, filePath, or code provided" };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { success: false, error: `Render failed: ${msg}` };
    } finally {
      await this.flushDebugLogToFile();
    }
  }

  // ---- Dataview DQL ----

  private async renderDataviewQuery(
    query: string,
    format?: "html" | "text" | "json",
  ): Promise<RenderResult> {
    const dvApi = this.getDataviewAPI();
    if (!dvApi) {
      return { success: false, error: "Dataview plugin not enabled or not installed" };
    }

    try {
      const result = await dvApi.query(query);
      if (!result.successful) {
        return { success: false, error: `Query execution failed: ${String(result.value)}` };
      }

      if (format === "json") {
        return { success: true, data: result.value as Record<string, unknown>, mimeType: "application/json" };
      }

      const text = this.dataviewResultToText(result.value);
      const html = `<pre>${this.escapeHtml(text)}</pre>`;

      return {
        success: true,
        text,
        html,
        data: result.value as Record<string, unknown>,
        mimeType: format === "text" ? "text/plain" : "text/html",
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { success: false, error: `Query execution failed: ${msg}` };
    }
  }

  // ---- DataviewJS ----

  private async renderDataviewJS(
    code: string,
    format?: "html" | "text" | "json",
  ): Promise<RenderResult> {
    const dvApi = this.getDataviewAPI();
    if (!dvApi) {
      return { success: false, error: "Dataview plugin not enabled or not installed" };
    }

    try {
      // Render dataviewJS code as a markdown code block so it goes through
      // Obsidian's full post-processor pipeline (same as opening a real note)
      const wrapped = "```dataviewjs\n" + code + "\n```";
      return await this.renderMarkdown(wrapped, "", format);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { success: false, error: `JS execution failed: ${msg}` };
    }
  }

  // ---- Generic markdown (with post-processor support) ----

  private async renderMarkdown(
    content: string,
    sourcePath: string,
    format?: "html" | "text" | "json",
    inlineImages?: boolean,
  ): Promise<RenderResult> {
    const doc = activeDocument;
    // Obsidian's createDiv() appends to the receiver, so no separate appendChild.
    const el = doc.body.createDiv({ cls: "render-api-render-container" });

    try {
      // Step 1: Preprocess wiki-style embeds to app:// <img> tags
      this.log("renderMarkdown step 1: preprocessWikiEmbeds, sourcePath=", JSON.stringify(sourcePath), "content.length=", content.length);
      let preprocessed: string;
      try {
        preprocessed = this.preprocessWikiEmbeds(content, sourcePath);
      } catch (err1) {
        const msg1 = err1 instanceof Error ? err1.message : String(err1);
        this.logError("renderMarkdown FAILED at step 1 (preprocessWikiEmbeds):", msg1);
        return { success: false, error: `Preprocess failed: ${msg1}` };
      }

      // Step 2: MarkdownRenderer.render()
      this.log("renderMarkdown step 2: MarkdownRenderer.render, sourcePath=", JSON.stringify(sourcePath), "this.component=", typeof this.component, "this.app=", typeof this.app);
      try {
        await MarkdownRenderer.render(this.app, preprocessed, el, sourcePath, this.component);
      } catch (err2) {
        const msg2 = err2 instanceof Error ? err2.message : String(err2);
        this.logError("renderMarkdown FAILED at step 2 (MarkdownRenderer.render):", msg2, "sourcePath type:", typeof sourcePath, "sourcePath:", JSON.stringify(sourcePath));
        return { success: false, error: `Markdown render failed: ${msg2}` };
      }

      // Step 3: Wait for post-processors
      this.log("renderMarkdown step 3: waitForPostProcessors");
      try {
        await this.waitForPostProcessors();
      } catch (err3) {
        const msg3 = err3 instanceof Error ? err3.message : String(err3);
        this.logError("renderMarkdown FAILED at step 3 (waitForPostProcessors):", msg3);
        return { success: false, error: `Post-processor wait failed: ${msg3}` };
      }

      let html = el.innerHTML;
      const text = el.textContent ?? "";

      // Background-window warning: when frames were paused (window minimized
      // or occluded) and some content (e.g. Tasks query blocks) stayed empty,
      // set a separate meta note (kept out of the rendered content) so the
      // caller knows to bring Obsidian to the foreground for a full render.
      let warning = "";
      if (this.framesPaused) {
        const emptyTasksBlocks = Array.from(el.querySelectorAll(".block-language-tasks"))
          .filter((n) => !(n.textContent ?? "").trim());
        if (emptyTasksBlocks.length > 0) {
          warning =
            "⚠️ Obsidian 窗口在后台/最小化，部分内容可能未完整渲染（查询块未完全展开）。请激活 Obsidian 窗口后重新调用以获得完整结果。\n" +
            "Obsidian is minimized/in the background — some content may not be fully rendered. Activate the window and retry for complete results.";
        }
      }

      // Step 4: Image processing
      this.log("renderMarkdown step 4: image processing, inlineImages=", inlineImages);
      if (inlineImages === true) {
        try {
          html = await this.inlineImages(html);
        } catch (err4) {
          const msg4 = err4 instanceof Error ? err4.message : String(err4);
          this.logError("renderMarkdown step 4a (inlineImages) failed, returning HTML as-is:", msg4);
          // Don't block the request — text content is still valid
        }
      } else {
        try {
          const result = this.appUrlsToFilePaths(html);
          // If appUrlsToFilePaths failed (output still has app:// URLs),
          // fallback to inlineImages to avoid broken images in the output
          if (/app:\/\//.test(result)) {
            this.logWarn("renderMarkdown step 4b: appUrlsToFilePaths left unresolved app:// URLs, falling back to inlineImages");
            try {
              html = await this.inlineImages(html);
            } catch (errFallback) {
              const msgFb = errFallback instanceof Error ? errFallback.message : String(errFallback);
              this.logError("renderMarkdown step 4b: inlineImages fallback also failed:", msgFb);
              // Both failed — return HTML as-is with original result (text content still valid)
              html = result;
            }
          } else {
            html = result;
          }
        } catch (err4b) {
          const msg4b = err4b instanceof Error ? err4b.message : String(err4b);
          const stack4b = err4b instanceof Error ? err4b.stack : "";
          this.logWarn("renderMarkdown step 4b: appUrlsToFilePaths threw, falling back to inlineImages:", msg4b, stack4b);
          try {
            html = await this.inlineImages(html);
          } catch (err4c) {
            const msg4c = err4c instanceof Error ? err4c.message : String(err4c);
            const stack4c = err4c instanceof Error ? err4c.stack : "";
            this.logError("renderMarkdown step 4c: inlineImages fallback also failed:", msg4c, stack4c);
            // Both failed — return HTML as-is (text content still valid, images will be broken)
          }
        }
      }

      if (format === "json") {
        return { success: true, data: { html, text }, mimeType: "application/json", ...(warning ? { warning } : {}) };
      }
      if (format === "text") {
        return { success: true, text, mimeType: "text/plain", ...(warning ? { warning } : {}) };
      }
      return { success: true, html, text, mimeType: "text/html", ...(warning ? { warning } : {}) };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { success: false, error: `Markdown render failed: ${msg}` };
    } finally {
      el.remove();
    }
  }

  /**
   * Preprocess Obsidian wiki-style image embeds (![[...]]) to `<img>` tags
   * with app:// URLs (Obsidian internal protocol).
   *
   * The app:// URL is later converted to a base64 data URI by inlineImages(),
   * which runs after MarkdownRenderer completes.  This avoids passing raw
   * base64 data through the markdown render pipeline, which can cause
   * Obsidian's internal path resolver to choke on data: URIs.
   */
  private preprocessWikiEmbeds(
    content: string,
    sourcePath: string,
  ): string {
    const IMAGE_EXTS = new Set([
      "png", "jpg", "jpeg", "gif", "webp", "svg",
      "bmp", "ico", "tiff", "tif", "avif",
    ]);

    const regex = /!\[\[([^\]]+)\]\]/g;
    const vaultBasePath: string = (this.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "";

    return content.replace(regex, (_match, inner: string) => {
      const parts = inner.split("|");
      const embedPath = parts[0].trim();
      const altOrSize = parts[1]?.trim() ?? "";

      const ext = embedPath.split(".").pop()?.toLowerCase();
      if (!ext || !IMAGE_EXTS.has(ext)) return _match;

      const isDimension = /^\d+[xX]\d+$/.test(altOrSize) || /^\d+$/.test(altOrSize);
      const alt = altOrSize && !isDimension ? altOrSize : "image";

      // Resolve relative embed paths — honour Obsidian's attachmentFolderPath config
      let resolvedPath = embedPath;
      if (sourcePath && !embedPath.startsWith("/") && !embedPath.includes("/")) {
        resolvedPath = this.resolveEmbedPath(sourcePath, embedPath);
      }

      // Build absolute file:// URL so Obsidian can load the image immediately
      const absPath = vaultBasePath
        ? vaultBasePath.replace(/\\/g, "/").replace(/\/+$/, "") + "/" + resolvedPath
        : resolvedPath;
      const encodedPath = absPath.split("/").map(encodeURIComponent).join("/");
      const src = "file:///" + encodedPath;

      let img = `<img src="${src}" alt="${alt}">`;

      // Preserve dimension hint as width attribute
      const dimMatch = altOrSize.match(/^(\d+)(?:[xX](\d+))?$/);
      if (dimMatch) {
        img = `<img src="${src}" alt="${alt}" width="${dimMatch[1]}">`;
        if (dimMatch[2]) {
          img = `<img src="${src}" alt="${alt}" width="${dimMatch[1]}" height="${dimMatch[2]}">`;
        }
      }

      return img;
    });
  }

  /**
   * Scan HTML for <img> tags with app:// URLs (Obsidian internal protocol),
   * read the referenced binary files via the vault API, and replace with
   * base64 data URIs so the HTML is self-contained.
   *
   * Handles both formats:
   *   app://obsidian.md/path/to/file.png       (vault-relative path)
   *   app://obsidian.md/C:/path/to/file.png    (Windows absolute path)
   */
  private async inlineImages(html: string): Promise<string> {
    // Match all <img> tags with app:// src
    const imgRegex = /<img[^>]+src="(app:\/\/[^"]+)"[^>]*>/gi;
    const appUrls: string[] = [];
    let match: RegExpExecArray | null;
    while ((match = imgRegex.exec(html)) !== null) {
      appUrls.push(match[1]);
    }

    if (appUrls.length === 0) {
      this.log("inlineImages: no app:// URLs found in HTML, returning unchanged");
      return html;
    }
    this.log("inlineImages: found", appUrls.length, "app:// URLs:", appUrls);

    // Deduplicate by URL to avoid redundant reads
    const uniqueUrls = [...new Set(appUrls)];

    // Get vault base path for Windows absolute path → vault-relative conversion
    const vaultBasePath: string = (this.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "";
    this.log("inlineImages: vaultBasePath=", vaultBasePath);

    // Process all images concurrently
    const urlToDataUri = new Map<string, string>();
    const skippedFiles: string[] = [];
    await Promise.all(uniqueUrls.map(async (appUrl) => {
      try {
        const parsed = new URL(appUrl);
        // Guard: pathname could be undefined in Electron's app:// protocol handling
        if (!parsed.pathname) {
          this.logWarn("inlineImages: parsed URL pathname is empty/undefined for:", appUrl);
          skippedFiles.push(appUrl);
          return;
        }
        // URL pathname starts with / — remove it to get the actual path
        let filePath = decodeURIComponent(parsed.pathname).replace(/^[/\\]/, "");
        this.log("inlineImages: parsed URL:", appUrl, "→ filePath:", filePath);

        // If it's a Windows absolute path (e.g. C:/path/...), strip vault base path
        if (/^[A-Za-z]:[/\\]/.test(filePath) && vaultBasePath) {
          const normalizedBase = vaultBasePath.replace(/\\/g, "/").replace(/\/+$/, "");
          const normalizedPath = filePath.replace(/\\/g, "/");
          if (normalizedPath.startsWith(normalizedBase + "/")) {
            filePath = normalizedPath.slice(normalizedBase.length + 1);
            this.log("inlineImages: stripped vault base, filePath now:", filePath);
          } else {
            this.logWarn("inlineImages: file outside vault, skipping:", filePath, "vaultBasePath:", vaultBasePath);
            skippedFiles.push(filePath);
            return; // file outside vault — can't read via vault API
          }
        }

        // Guard against unresolved absolute paths
        if (/^[A-Za-z]:[/\\]/.test(filePath) || filePath.startsWith("/")) {
          this.logWarn("inlineImages: unresolved absolute path, skipping:", filePath);
          skippedFiles.push(filePath);
          return;
        }

        const file = this.app.vault.getAbstractFileByPath(filePath);
        if (!file || !(file instanceof TFile)) {
          this.logWarn("inlineImages: file not found in vault, skipping:", filePath);
          skippedFiles.push(filePath);
          return;
        }

        const arrayBuffer = await this.app.vault.readBinary(file);
        const base64 = this.arrayBufferToBase64(arrayBuffer);
        const mimeType = this.getMimeType(file.extension);
        urlToDataUri.set(appUrl, `data:${mimeType};base64,${base64}`);
        this.log("inlineImages: successfully inlined:", filePath, "(", base64.length, "chars )");
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logWarn("inlineImages: error processing", appUrl, ":", msg);
        skippedFiles.push(appUrl);
      }
    }));

    if (urlToDataUri.size === 0) {
      this.logWarn("inlineImages: FAILED to inline any images — returning HTML with", appUrls.length, "unresolved app:// URLs. Skipped:", skippedFiles);
      return html;
    }

    this.log("inlineImages: successfully inlined", urlToDataUri.size, "of", uniqueUrls.length, "images");

    // Apply all replacements
    let result = html;
    for (const [original, dataUri] of urlToDataUri) {
      result = result.split(original).join(dataUri);
    }
    return result;
  }

  /**
   * Replace app://obsidian.md URLs in HTML with absolute filesystem paths.
   * Used when inlineImages is false, so tools can still load images from disk.
   */
  private appUrlsToFilePaths(html: string): string {
    const imgRegex = /<img[^>]+src="(app:\/\/[^"]+)"[^>]*>/gi;
    const matches: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = imgRegex.exec(html)) !== null) {
      matches.push(m[1]);
    }
    if (matches.length === 0) {
      this.log("appUrlsToFilePaths: no app:// URLs found, returning unchanged");
      return html;
    }
    this.log("appUrlsToFilePaths: found", matches.length, "app:// URLs");

    const vaultBasePath: string = (this.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "";
    if (!vaultBasePath) {
      this.logWarn("appUrlsToFilePaths: vaultBasePath is empty — cannot convert app:// URLs to filesystem paths. Returning HTML with", matches.length, "unresolved app:// URLs. The browser will fail to load these images.");
      return html;
    }
    this.log("appUrlsToFilePaths: vaultBasePath=", vaultBasePath);

    const urlToPath = new Map<string, string>();
    for (const appUrl of [...new Set(matches)]) {
      try {
        const parsed = new URL(appUrl);
        // Guard: pathname could be undefined in Electron's app:// protocol handling
        if (!parsed.pathname) {
          this.logWarn("appUrlsToFilePaths: parsed URL pathname is empty/undefined for:", appUrl);
          continue;
        }
        let filePath = decodeURIComponent(parsed.pathname).replace(/^[/\\]/, "");
        this.log("appUrlsToFilePaths: parsed URL:", appUrl, "→ filePath:", filePath);

        // Windows absolute path → strip vault base
        if (/^[A-Za-z]:[/\\]/.test(filePath) && vaultBasePath) {
          const normalizedBase = vaultBasePath.replace(/\\/g, "/").replace(/\/+$/, "");
          const normalizedPath = filePath.replace(/\\/g, "/");
          if (normalizedPath.startsWith(normalizedBase + "/")) {
            filePath = normalizedPath.slice(normalizedBase.length + 1);
            this.log("appUrlsToFilePaths: stripped vault base, filePath now:", filePath);
          } else {
            this.logWarn("appUrlsToFilePaths: file outside vault, skipping:", filePath);
            continue; // outside vault, can't resolve
          }
        }

        // Skip unresolved absolute / drive paths
        if (/^[A-Za-z]:[/\\]/.test(filePath) || filePath.startsWith("/")) {
          this.logWarn("appUrlsToFilePaths: unresolved absolute path, skipping:", filePath);
          continue;
        }

        const absPath = vaultBasePath.replace(/\\/g, "/").replace(/\/+$/, "") + "/" + filePath;
        urlToPath.set(appUrl, absPath);
        this.log("appUrlsToFilePaths: mapped", appUrl, "→", absPath);
      } catch {
        // skip malformed URLs
      }
    }

    if (urlToPath.size === 0) {
      this.logWarn("appUrlsToFilePaths: FAILED to resolve any app:// URLs — returning HTML with", matches.length, "unresolved URLs");
      return html;
    }

    this.log("appUrlsToFilePaths: resolved", urlToPath.size, "of", matches.length, "URLs");
    let result = html;
    for (const [original, absPath] of urlToPath) {
      result = result.split(`"${original}"`).join(`"${absPath}"`);
    }
    return result;
  }

  /** Convert ArrayBuffer to base64 string. */
  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  /** Get MIME type from file extension. */
  private getMimeType(ext: string): string {
    return MIME_TYPES[ext.toLowerCase()] ?? "application/octet-stream";
  }

  // ---- Helpers ----

  private getDataviewAPI(): DataviewAPI | null {
    const plugins = (this.app as unknown as Record<string, unknown>).plugins as Record<string, unknown> | undefined;
    const pluginRegistry = plugins?.plugins as Record<string, unknown> | undefined;
    const dvPlugin = pluginRegistry?.["dataview"] as Record<string, unknown> | undefined;
    return (dvPlugin?.api as DataviewAPI) ?? null;
  }

  /**
   * Wait for Obsidian post-processors (dataview, tasks, etc.) to finish
   * applying to the just-rendered DOM.
   *
   * Each round races requestAnimationFrame against a fixed timeout.
   * Obsidian runs inside Electron; when the window is minimized or fully
   * occluded, Chromium pauses frame production and requestAnimationFrame
   * callbacks never fire — a plain rAF await would hang the render forever
   * and the HTTP client would time out. Racing rAF against a short timer
   * keeps foreground behaviour unchanged (rAF wins within ~16ms) while
   * letting background renders complete.
   */
  private async waitForPostProcessors(): Promise<void> {
    await new Promise((r) => window.setTimeout(r, 50));
    await this.nextRenderFrameOrTimeout();
    await new Promise((r) => window.setTimeout(r, 50));
    await this.nextRenderFrameOrTimeout();
  }

  /**
   * Resolve on the next animation frame, or after a fallback timeout when
   * frames are paused (minimized/occluded window). Never rejects.
   */
  private nextRenderFrameOrTimeout(): Promise<void> {
    return new Promise((resolve) => {
      const FALLBACK_MS = 250;
      let settled = false;
      let timer = 0;
      const finish = (): void => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };
      timer = window.setTimeout(() => {
        // Frame was not produced in time — the window is minimized/occluded
        // and Chromium paused rendering. Mark it so callers can warn.
        this.framesPaused = true;
        finish();
      }, FALLBACK_MS);
      try {
        window.requestAnimationFrame(finish);
      } catch {
        this.framesPaused = true;
        finish();
      }
    });
  }

  private dataviewResultToText(result: unknown): string {
    if (!result) return "";
    const r = result as Record<string, unknown>;
    if (Array.isArray(r.values)) {
      const headers = (r.headers as string[]) ?? [];
      const rows = r.values as unknown[][];
      const lines = [headers.join("\t")];
      for (const row of rows) {
        lines.push(row.map((v) => String(v ?? "")).join("\t"));
      }
      return lines.join("\n");
    }
    return JSON.stringify(result, null, 2);
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
}
