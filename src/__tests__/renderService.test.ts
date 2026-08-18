/**
 * Comprehensive unit tests for RenderService.
 *
 * Covers all code paths: rendering, wiki embeds, image inlining,
 * attachment folder resolution, debug logging, and error handling.
 */

import { RenderService } from '../services/renderService';

// ---- Full mock of obsidian module ----
jest.mock('obsidian', () => ({
  MarkdownRenderer: { render: jest.fn() },
  Component: class MockComponent {},
  TFile: class MockTFile { path = ''; extension = 'png' },
  Plugin: class MockPlugin {},
  PluginSettingTab: class MockPluginSettingTab {
    constructor(public app: any, public plugin: any) {}
  },
  Setting: class MockSetting {
    settingEl = document.createElement('div');
    constructor(public containerEl: HTMLElement) {}
    setName(n: string) { return this; }
    setDesc(d: string) { return this; }
    setHeading() { return this; }
    addButton(cb: (b: any) => void) { return this; }
    addToggle(cb: (t: any) => void) { return this; }
    addText(cb: (t: any) => void) { return this; }
  },
  Notice: class MockNotice {
    constructor(public message: string) {}
  },
  addIcon: jest.fn(),
}), { virtual: true });

import { MarkdownRenderer } from 'obsidian';
import type { App, Component } from 'obsidian';

const mockRender = MarkdownRenderer.render as jest.Mock;

/** Create a minimal mock App with the Obsidian vault API shape. */
function createMockApp(dvApi: unknown = null, vaultBasePath = '/mock/vault'): App {
  const adapter = {
    basePath: vaultBasePath,
    exists: jest.fn(),
    read: jest.fn(),
    write: jest.fn(),
    readBinary: jest.fn(),
  };
  return {
    vault: {
      getAbstractFileByPath: jest.fn(),
      read: jest.fn().mockResolvedValue(''),
      adapter,
      getConfig: jest.fn().mockReturnValue(null),
      readBinary: jest.fn(),
      configDir: '.obsidian', // eslint-disable-line obsidianmd/hardcoded-config-path
    } as unknown as App['vault'],
    workspace: {
      getActiveViewOfType: jest.fn(),
    } as unknown as App['workspace'],
    plugins: {
      plugins: dvApi ? { dataview: { api: dvApi } } : {},
    },
  } as unknown as App;
}

const mockComponent = {} as Component;

// ================================================================
// RenderService Tests
// ================================================================

describe('RenderService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Also reset mock implementations so tests don't leak state
    mockRender.mockReset();
    mockRender.mockImplementation(
      (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
        // Default: set innerHTML from text content
        el.innerHTML = `<p>${_content}</p>`;
      },
    );
  });

  // ---- render() basics ----

  describe('render() basics', () => {
    it('returns error when no content provided', async () => {
      const service = new RenderService(createMockApp(), mockComponent);
      const result = await service.render({});
      expect(result.success).toBe(false);
      expect(result.error).toContain('No content');
    });

    it('renders raw markdown content as html', async () => {
      const app = createMockApp();
      mockRender.mockImplementation(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.innerHTML = '<p>Hello <strong>world</strong></p>';
        },
      );
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ content: 'Hello **world**', format: 'html' });
      expect(result.success).toBe(true);
      expect(result.html).toBe('<p>Hello <strong>world</strong></p>');
      expect(result.mimeType).toBe('text/html');
    });

    it('renders content as text', async () => {
      const app = createMockApp();
      mockRender.mockImplementation(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.textContent = 'Hello world plain text';
          el.innerHTML = '<p>Hello world plain text</p>';
        },
      );
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ content: 'Hello **world**', format: 'text' });
      expect(result.success).toBe(true);
      expect(result.text).toContain('Hello world plain text');
      expect(result.mimeType).toBe('text/plain');
    });

    it('renders content as json', async () => {
      const app = createMockApp();
      // Override default mock to set different text and html
      mockRender.mockImplementationOnce(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.innerHTML = '<p>html text</p>';
        },
      );
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ content: 'test', format: 'json' });
      expect(result.success).toBe(true);
      expect(result.data).toEqual({ html: '<p>html text</p>', text: 'html text' });
      expect(result.mimeType).toBe('application/json');
    });

    it('handles render failure gracefully', async () => {
      const app = createMockApp();
      mockRender.mockImplementation(() => { throw new Error('Render crashed'); });
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ content: 'oops', format: 'html' });
      expect(result.success).toBe(false);
      expect(result.error).toContain('Render crashed');
    });

    it('uses sourcePath when provided', async () => {
      const app = createMockApp();
      let capturedSourcePath = '';
      mockRender.mockImplementation(
        (_app: App, _content: string, _el: HTMLElement, srcPath: string, _component: Component) => {
          capturedSourcePath = srcPath;
        },
      );
      const service = new RenderService(app, mockComponent);
      await service.render({ content: '# hi', sourcePath: 'subdir/note.md' });
      expect(capturedSourcePath).toBe('subdir/note.md');
    });
  });

  // ---- Dataview tests ----

  describe('dataview rendering', () => {
    it('returns error when dataview not available for query', async () => {
      const service = new RenderService(createMockApp(), mockComponent);
      const result = await service.render({ query: 'TABLE file.name' });
      expect(result.success).toBe(false);
      expect(result.error).toContain('Dataview plugin not enabled');
    });

    it('returns error when dataview not available for JS', async () => {
      const service = new RenderService(createMockApp(), mockComponent);
      const result = await service.render({ code: 'dv.pages()' });
      expect(result.success).toBe(false);
      expect(result.error).toContain('not enabled');
    });

    it('executes dataview DQL query successfully as json', async () => {
      const mockDvApi = {
        query: jest.fn().mockResolvedValue({
          successful: true,
          value: { headers: ['Name'], values: [['test']] },
          type: 'table',
        }),
        execute: jest.fn(),
      };
      const service = new RenderService(createMockApp(mockDvApi), mockComponent);
      const result = await service.render({ query: 'TABLE file.name FROM ""', format: 'json' });
      expect(result.success).toBe(true);
      expect(result.data).toEqual({ headers: ['Name'], values: [['test']] });
    });

    it('returns dataview DQL result as text', async () => {
      const mockDvApi = {
        query: jest.fn().mockResolvedValue({
          successful: true,
          value: { headers: ['Name'], values: [['hello'], ['world']] },
          type: 'table',
        }),
        execute: jest.fn(),
      };
      const service = new RenderService(createMockApp(mockDvApi), mockComponent);
      const result = await service.render({ query: 'TABLE ...', format: 'text' });
      expect(result.success).toBe(true);
      expect(result.text).toContain('Name');
      expect(result.text).toContain('hello');
      expect(result.text).toContain('world');
    });

    it('handles failed dataview DQL query', async () => {
      const mockDvApi = {
        query: jest.fn().mockResolvedValue({ successful: false, value: 'Syntax error', type: 'error' }),
        execute: jest.fn(),
      };
      const service = new RenderService(createMockApp(mockDvApi), mockComponent);
      const result = await service.render({ query: 'INVALID' });
      expect(result.success).toBe(false);
      expect(result.error).toContain('Query execution failed');
    });

    it('escapes XSS in dataview HTML output', async () => {
      const mockDvApi = {
        query: jest.fn().mockResolvedValue({
          successful: true,
          value: { headers: ['Col'], values: [['<script>alert("xss")</script>']] },
          type: 'table',
        }),
        execute: jest.fn(),
      };
      const service = new RenderService(createMockApp(mockDvApi), mockComponent);
      const result = await service.render({ query: 'TABLE ...', format: 'html' });
      expect(result.success).toBe(true);
      expect(result.html).not.toContain('<script>');
      expect(result.html).toContain('&lt;script&gt;');
    });
  });

  // ---- File rendering ----

  describe('file rendering', () => {
    it('renders file content when file exists', async () => {
      const { TFile } = require('obsidian'); // eslint-disable-line @typescript-eslint/no-require-imports
      const mockFile = new TFile();
      mockFile.path = 'test.md';
      const app = createMockApp();
      (app.vault.getAbstractFileByPath as jest.Mock).mockReturnValue(mockFile);
      (app.vault.read as jest.Mock).mockResolvedValue('# Hello\n\nTest.');
      mockRender.mockImplementation(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.innerHTML = '<h1>Hello</h1><p>Test.</p>';
        },
      );
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ filePath: 'test.md', format: 'html' });
      expect(result.success).toBe(true);
      expect(result.html).toContain('Hello');
    });

    it('returns file-not-found for non-existent file', async () => {
      const app = createMockApp();
      (app.vault.getAbstractFileByPath as jest.Mock).mockReturnValue(null);
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ filePath: 'nonexistent.md' });
      expect(result.success).toBe(false);
      expect(result.error).toContain('File not found');
    });

    it('forwards inlineImages parameter to renderMarkdown', async () => {
      const { TFile } = require('obsidian'); // eslint-disable-line @typescript-eslint/no-require-imports
      const mockFile = new TFile();
      mockFile.path = 'doc.md';
      const app = createMockApp();
      (app.vault.getAbstractFileByPath as jest.Mock).mockReturnValue(mockFile);
      (app.vault.read as jest.Mock).mockResolvedValue('# Doc');
      mockRender.mockImplementation(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.innerHTML = '<p>Doc</p>';
        },
      );
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ filePath: 'doc.md', format: 'text', inlineImages: true });
      expect(result.success).toBe(true);
    });
  });

  // ---- Wiki embed preprocessing ----

  describe('preprocessWikiEmbeds', () => {
    it('converts image wiki embeds to app:// URLs', async () => {
      const app = createMockApp();
      ((app.vault as any).getConfig as jest.Mock).mockReturnValue(null);
      const service = new RenderService(app, mockComponent);

      // Access private method via bracket notation
      const result = (service as any).preprocessWikiEmbeds(
        'Hello ![[image.png]] world',
        'note.md',
      );
      expect(result).toContain('file:///');
      expect(result).toContain('image.png');
      expect(result).not.toContain('![');
    });

    it('skips non-image wiki embeds (notes, pdfs)', async () => {
      const app = createMockApp();
      const service = new RenderService(app, mockComponent);
      const result = (service as any).preprocessWikiEmbeds(
        'Link to ![[other note]] and ![[document.pdf]]',
        'note.md',
      );
      // Non-image embeds should pass through unchanged
      expect(result).toContain('![[other note]]');
      expect(result).toContain('![[document.pdf]]');
    });

    it('preserves alt text from pipe syntax', async () => {
      const app = createMockApp();
      const service = new RenderService(app, mockComponent);
      const result = (service as any).preprocessWikiEmbeds(
        '![[photo.png|My Photo]]',
        'note.md',
      );
      expect(result).toContain('alt="My Photo"');
    });

    it('preserves dimension hint as width attribute', async () => {
      const app = createMockApp();
      const service = new RenderService(app, mockComponent);
      const result = (service as any).preprocessWikiEmbeds(
        '![[photo.png|400]]',
        'note.md',
      );
      expect(result).toContain('width="400"');
    });

    it('preserves width+height from dimension hint', async () => {
      const app = createMockApp();
      const service = new RenderService(app, mockComponent);
      const result = (service as any).preprocessWikiEmbeds(
        '![[photo.png|800x600]]',
        'note.md',
      );
      expect(result).toContain('width="800"');
      expect(result).toContain('height="600"');
    });
  });

  // ---- Attachment folder resolution (resolveEmbedPath) ----

  describe('resolveEmbedPath', () => {
    it('places bare filename in same folder when attachmentFolderPath is null', () => {
      const app = createMockApp();
      ((app.vault as any).getConfig as jest.Mock).mockReturnValue(null);
      const service = new RenderService(app, mockComponent);
      const result = (service as any).resolveEmbedPath('dir/note.md', 'image.png');
      expect(result).toBe('dir/image.png');
    });

    it('resolves ./Attachments relative to source directory', () => {
      const app = createMockApp();
      ((app.vault as any).getConfig as jest.Mock).mockReturnValue('./Attachments');
      const service = new RenderService(app, mockComponent);
      const result = (service as any).resolveEmbedPath('dir/note.md', 'image.png');
      expect(result).toBe('dir/Attachments/image.png');
    });

    it('resolves bare "Attachments" as vault-root-relative', () => {
      const app = createMockApp();
      ((app.vault as any).getConfig as jest.Mock).mockReturnValue('Attachments');
      const service = new RenderService(app, mockComponent);
      const result = (service as any).resolveEmbedPath('dir/note.md', 'image.png');
      expect(result).toBe('Attachments/image.png');
    });

    it('resolves ../media relative path going up', () => {
      const app = createMockApp();
      ((app.vault as any).getConfig as jest.Mock).mockReturnValue('../media');
      const service = new RenderService(app, mockComponent);
      const result = (service as any).resolveEmbedPath('a/b/note.md', 'image.png');
      expect(result).toBe('a/media/image.png');
    });

    it('resolves vault-root ("/") as same folder', () => {
      const app = createMockApp();
      ((app.vault as any).getConfig as jest.Mock).mockReturnValue('/');
      const service = new RenderService(app, mockComponent);
      const result = (service as any).resolveEmbedPath('dir/note.md', 'image.png');
      expect(result).toBe('dir/image.png');
    });

    it('reads attachmentFolderPath from vault config', () => {
      const app = createMockApp();
      ((app.vault as any).getConfig as jest.Mock).mockReturnValue('./Attachments');
      const service = new RenderService(app, mockComponent);
      // Verify getConfig was called during construction
      expect((app.vault as any).getConfig).toHaveBeenCalledWith('attachmentFolderPath');
    });

    it('falls back to same folder when getConfig is not available', () => {
      const app = createMockApp();
      // Remove getConfig to simulate older Obsidian API
      (app.vault as any).getConfig = undefined;
      const service = new RenderService(app, mockComponent);
      const result = (service as any).resolveEmbedPath('dir/note.md', 'image.png');
      expect(result).toBe('dir/image.png');
    });
  });

  // ---- inlineImages / appUrlsToFilePaths via render() ----

  describe('image processing in render()', () => {
    it('inlineImages=true does not crash when no images', async () => {
      const app = createMockApp();
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ content: 'No images', format: 'html', inlineImages: true });
      expect(result.success).toBe(true);
      // Since default mock puts content in <p>, just verify no crash
      expect(result.html).toBeTruthy();
    });

    it('inlineImages=false does not crash when no images', async () => {
      const app = createMockApp();
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ content: 'No images', format: 'text', inlineImages: false });
      expect(result.success).toBe(true);
      expect(result.text).toBeTruthy();
    });

    it('returns text successfully even with app:// URLs in rendered HTML (graceful degradation)', async () => {
      const app = createMockApp();
      // Override mock to produce HTML with app:// URLs (simulating Obsidian's rendered output)
      mockRender.mockImplementationOnce(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.innerHTML = '<img src="app://obsidian.md/dir/image.png"><p>Important text content</p>';
        },
      );
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ content: 'test', format: 'text', inlineImages: false });
      // Text content should be returned even if images can't be processed
      expect(result.success).toBe(true);
      expect(result.text).toContain('Important text content');
    });
  });

  // ---- Debug log file ----

  describe('debug log file', () => {
    it('does not throw when debugLogFile is empty string', async () => {
      const app = createMockApp();
      mockRender.mockImplementation(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.innerHTML = '<p>ok</p>';
        },
      );
      // Empty debugLogFile = no file logging
      const service = new RenderService(app, mockComponent, true, '');
      const result = await service.render({ content: 'test', format: 'html' });
      expect(result.success).toBe(true);
    });

    it('writes debug logs to file when path is configured', async () => {
      const app = createMockApp();
      mockRender.mockImplementation(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.innerHTML = '<p>ok</p>';
        },
      );
      // Mock adapter.read to simulate non-existent file
      (app.vault.adapter.read as jest.Mock).mockRejectedValue(new Error('not found'));
      (app.vault.adapter.write as jest.Mock).mockResolvedValue(undefined);

      const service = new RenderService(app, mockComponent, true, 'debug/test.md');
      const result = await service.render({ content: 'test', format: 'html' });
      expect(result.success).toBe(true);

      // Verify file was written
      expect(app.vault.adapter.write).toHaveBeenCalledWith(
        'debug/test.md',
        expect.stringContaining('Render API Debug Log'),
      );
    });

    it('does not crash when file write fails', async () => {
      const app = createMockApp();
      mockRender.mockImplementation(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.innerHTML = '<p>ok</p>';
        },
      );
      // Simulate write failure
      (app.vault.adapter.write as jest.Mock).mockRejectedValue(new Error('disk full'));

      const service = new RenderService(app, mockComponent, true, 'debug/test.md');
      const result = await service.render({ content: 'test', format: 'html' });
      // Even if file write fails, render should still succeed
      expect(result.success).toBe(true);
    });
  });

  // ---- Error handling edge cases ----

  describe('error handling', () => {
    it('handles MarkdownRenderer failure at step 2', async () => {
      const app = createMockApp();
      mockRender.mockImplementation(() => { throw new Error('MarkdownRenderer crashed'); });
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ content: '# test', format: 'html' });
      expect(result.success).toBe(false);
      expect(result.error).toContain('Markdown render failed');
    });

    it('returns text even when image processing fails (graceful degradation)', async () => {
      const app = createMockApp();
      mockRender.mockImplementation(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.textContent = 'Important content';
          el.innerHTML = '<img src="app://obsidian.md/image.png"><p>Important content</p>';
        },
      );
      // Don't mock adapter to simulate vault failure
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ content: 'test', format: 'text', inlineImages: false });
      // Text content should still be returned even if images fail
      expect(result.success).toBe(true);
      expect(result.text).toContain('Important content');
    });
  });

  // ---- Background window / paused animation frames ----

  describe('waitForPostProcessors under background window', () => {
    it('completes quickly when animation frames are firing (foreground)', async () => {
      const service = new RenderService(createMockApp(), mockComponent);
      const start = Date.now();
      await (service as any).waitForPostProcessors();
      expect(Date.now() - start).toBeLessThan(500);
    });

    it('does not hang when requestAnimationFrame never fires (minimized/occluded window)', async () => {
      const service = new RenderService(createMockApp(), mockComponent);
      // Simulate paused frame production: callback is never invoked.
      // Note: must exclude requestAnimationFrame from fake timers, otherwise
      // jest's fake rAF fires the callback and bypasses the paused-frames path.
      jest.useFakeTimers({ doNotFake: ['requestAnimationFrame'] });
      const rafSpy = jest
        .spyOn(window, 'requestAnimationFrame')
        .mockImplementation(() => 0);
      try {
        const p = (service as any).waitForPostProcessors();
        // 50 + 250 + 50 + 250 = 600ms of timers; fallback must settle the promise
        await jest.advanceTimersByTimeAsync(700);
        await expect(p).resolves.toBeUndefined();
      } finally {
        jest.useRealTimers();
        rafSpy.mockRestore();
      }
    });

    it('appends a foreground hint when Tasks blocks are empty under a paused window', async () => {
      const app = createMockApp();
      mockRender.mockImplementation(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.innerHTML = '<h2>看板</h2><div class="block-language-tasks"></div>';
        },
      );
      jest.useFakeTimers({ doNotFake: ['requestAnimationFrame'] });
      const rafSpy = jest
        .spyOn(window, 'requestAnimationFrame')
        .mockImplementation(() => 0);
      try {
        const service = new RenderService(app, mockComponent);
        const p = service.render({ content: 'test', format: 'text' });
        await jest.advanceTimersByTimeAsync(700);
        const result = await p;
        expect(result.success).toBe(true);
        // 提示在独立 warning 字段，正文保持纯净
        expect(result.warning).toContain('激活 Obsidian');
        expect(result.text).not.toContain('激活 Obsidian');
      } finally {
        jest.useRealTimers();
        rafSpy.mockRestore();
      }
    });

    it('does not append a hint when frames fire normally (foreground)', async () => {
      const app = createMockApp();
      mockRender.mockImplementation(
        (_app: App, _content: string, el: HTMLElement, _path: string, _component: Component) => {
          el.innerHTML = '<h2>看板</h2><div class="block-language-tasks"></div>';
        },
      );
      const service = new RenderService(app, mockComponent);
      const result = await service.render({ content: 'test', format: 'text' });
      expect(result.success).toBe(true);
      expect(result.text).not.toContain('激活 Obsidian');
    });
  });
});

// ================================================================
// TOOL_METAS tests
// ================================================================

import { TOOL_METAS } from '../services/mcpProtocol';

describe('TOOL_METAS', () => {
  it('exactly 6 tools defined', () => {
    expect(TOOL_METAS).toHaveLength(6);
  });

  it('includes reload_plugin tool', () => {
    const names = TOOL_METAS.map((t) => t.name);
    expect(names).toContain('reload_plugin');
  });

  it('each tool has name, description, and inputSchema', () => {
    for (const tool of TOOL_METAS) {
      expect(tool.name).toBeTruthy();
      expect(tool.description).toBeTruthy();
      expect(tool.inputSchema.type).toBe('object');
    }
  });

  it('reload_plugin has no required params', () => {
    const reload = TOOL_METAS.find((t) => t.name === 'reload_plugin')!;
    expect(reload.inputSchema.required).toBeUndefined();
  });

  it('render_file requires filePath', () => {
    const tool = TOOL_METAS.find((t) => t.name === 'render_file')!;
    expect(tool.inputSchema.required).toContain('filePath');
  });

  it('render_markdown requires content', () => {
    const tool = TOOL_METAS.find((t) => t.name === 'render_markdown')!;
    expect(tool.inputSchema.required).toContain('content');
  });

  it('health tool has no required params', () => {
    const health = TOOL_METAS.find((t) => t.name === 'health')!;
    expect(health.inputSchema.required).toBeUndefined();
  });
});

// ================================================================
// i18n tests
// ================================================================

import { t, detectLanguage } from '../i18n';

describe('i18n', () => {
  it('returns key when translation not found', () => {
    expect(t('nonexistent.key', 'zh')).toBe('nonexistent.key');
  });

  it('returns Chinese translation for zh', () => {
    expect(t('setting.serverPort', 'zh')).toBe('服务器端口');
  });

  it('returns English translation for en', () => {
    expect(t('setting.serverPort', 'en')).toBe('Server Port');
  });

  it('returns Chinese by default', () => {
    expect(t('plugin.name')).toBe('Render API');
  });
});

describe('detectLanguage', () => {
  it('returns zh when document lang starts with zh', () => {
    Object.defineProperty(document.documentElement, 'lang', { value: 'zh-CN', configurable: true });
    expect(detectLanguage()).toBe('zh');
  });

  it('returns en when document lang is en', () => {
    Object.defineProperty(document.documentElement, 'lang', { value: 'en', configurable: true });
    expect(detectLanguage()).toBe('en');
  });
});
