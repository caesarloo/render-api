import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";
import tseslint from "typescript-eslint";

export default defineConfig([
  // 构建产物、工具脚本与配置本身不是插件源码，不参与 lint
  globalIgnores([
    "node_modules",
    "dist",
    "coverage",
    "esbuild.config.mjs",
    "jest.config.js",
    "eslint.config.mjs"
  ]),

  ...obsidianmd.configs.recommended,

  {
    files: ["src/**/*.ts"],
    languageOptions: {
      parserOptions: {
        // tsconfig.json 故意排除了 src/__tests__（生产构建不带测试），
        // 类型化规则需要另给一份只用于 lint 的 tsconfig 才能解析测试文件。
        project: ["./tsconfig.json", "./tsconfig.eslint.json"],
        tsconfigRootDir: import.meta.dirname
      }
    }
  },

  // 仓库自定义（不是放宽审核规则）：
  // - prefer-create-el 保持 error（recommended 默认 warn）；
  // - 社区审核要求尽量不输出 console，debug/warn/error 例外（插件有调试开关兜着）。
  {
    files: ["src/**/*.ts"],
    plugins: { obsidianmd },
    rules: {
      "obsidianmd/prefer-create-el": "error"
    }
  },
  {
    files: ["**/*.{ts,js,mjs}"],
    rules: {
      "no-console": ["warn", { allow: ["debug", "warn", "error"] }]
    }
  },

  {
    files: ["**/*.ts"],
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "warn"
    }
  },

  // 测试文件用 jest mock，类型严格规则对测试无意义（Obsidian 审核也不看测试）；
  // recommended 的类型规则块不按测试路径排除 recommended-type-checked，这里显式兜底。
  {
    files: ["src/__tests__/**"],
    rules: {
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-base-to-string": "off",
      "@typescript-eslint/restrict-template-expressions": "off",
      // 测试里 mock DOM：直接 createElement/innerHTML、方法引用都是常态
      "@typescript-eslint/unbound-method": "off",
      "@microsoft/sdl/no-inner-html": "off",
      "no-unsanitized/property": "off",
      "obsidianmd/prefer-create-el": "off"
    }
  }
]);
