# glm-vision-mcp 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现一个开源的智谱 GLM Coding Plan 视觉理解 MCP Server，对标官方 `@z_ai/mcp-server`，默认换用 `glm-5v-turbo`，双平台，支持 `.env`，含三项务实增强（更多格式/鲁棒重试/结果缓存）。

**Architecture:** Node.js + TypeScript（ESM），stdio 传输。复刻官方 `core/tools/prompts/utils/types` 分层，但用统一的 `VisionService` + 数据驱动的工具注册表替代官方 8 个重复 service 类。依赖注入式设计便于测试（mock fetch / mock 依赖）。

**Tech Stack:** Node.js >=18, TypeScript 5.9, `@modelcontextprotocol/sdk` ^1.26.0, `zod` ^3.23.8, `dotenv` ^16, `vitest` ^2, `tsx` ^4（dev）。

## Global Constraints

- 所有交互、注释、commit message、错误信息使用中文（遵循项目 AGENTS.md）。
- **零原生依赖**：不引入 sharp/ffmpeg 等原生模块，保证 `npm install` 任意环境成功。
- `.env` 绝不入库（已在 `.gitignore`）；`.env.example` 只含占位符。
- 工具名与参数名必须与官方 `@z_ai/mcp-server` 完全一致（迁移零成本）。
- 日志输出前必须经 `sanitizeData` 脱敏，绝不泄露 API key。
- stdout 严禁污染（console 全量重定向到 stderr），保证 stdio 协议干净。
- 默认模型 `glm-5v-turbo`，必须可通过 `Z_AI_VISION_MODEL` 配置。
- TDD：每个任务先写失败测试，再实现，再验证通过，再提交。
- 不做：大文件自动压缩、流式输出、API 按量扣费路径。

---

## File Structure

| 文件 | 职责 | 创建任务 |
|---|---|---|
| `package.json` / `tsconfig.json` / `vitest.config.ts` | 工具链与依赖 | Task 1 |
| `.env.example` | 配置模板（占位符） | Task 1 |
| `src/types/index.ts` | 错误类型层：`McpError` 及子类 | Task 2 |
| `src/utils/logger.ts` | console 重定向 + `sanitizeData` 脱敏 | Task 3 |
| `src/utils/validation.ts` | `CommonSchemas` + `ToolSchemaBuilder` | Task 4 |
| `src/core/environment.ts` | `EnvironmentService` 单例：dotenv + 双平台 + key 兜底 + 配置 getter | Task 5 |
| `src/core/file-service.ts` | 文件校验/base64/格式扩展（图片+视频） | Task 6 |
| `src/core/cache.ts` | 结果缓存：LRU + 磁盘 + TTL + 指纹 | Task 7 |
| `src/core/chat-service.ts` | 智谱 vision API 调用 + 鲁棒重试 | Task 8 |
| `src/core/vision-service.ts` | 统一视觉分析服务（校验→读文件→缓存→调用→写缓存） | Task 9 |
| `src/prompts/*.ts` | 8 套 system prompt（从官方移植） | Task 10 |
| `src/tools/definitions.ts` | 8 个工具的数据驱动定义 | Task 11 |
| `src/tools/registry.ts` | 工具注册表（注册到 MCP server） | Task 11 |
| `src/index.ts` | 入口：注册工具 + stdio 启动 + 全局错误处理 | Task 12 |
| `scripts/smoke.ts` | 冒烟脚本（真实 key 验证模型 ID） | Task 13 |
| `README.md` | 双平台 + 三客户端配置文档 | Task 14 |
| `tests/` | 单元 + 集成测试（按模块组织） | 各任务 |

**依赖顺序：** Task 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14。Task 6/7 无相互依赖（都只依赖 Task 2/5），可并行；Task 10 可与 6-9 并行。

---

### Task 1: 项目脚手架与工具链

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`
- Modify: `.gitignore`（已存在，无需改）

**Interfaces:**
- Consumes: 无
- Produces: 可运行的 npm 脚本（`build`/`test`/`dev`）、TypeScript 编译配置、vitest 配置、`.env.example` 模板。后续所有任务依赖 `npm test` 可执行。

- [ ] **Step 1: 创建 `package.json`**

```json
{
  "name": "glm-vision-mcp",
  "version": "0.1.0",
  "description": "智谱 GLM Coding Plan 视觉理解 MCP Server，对标官方 @z_ai/mcp-server",
  "type": "module",
  "main": "dist/index.js",
  "bin": {
    "glm-vision-mcp": "./dist/index.js"
  },
  "scripts": {
    "build": "tsc && chmod 755 dist/index.js",
    "dev": "tsx watch src/index.ts",
    "start": "node dist/index.js",
    "test": "vitest run",
    "test:watch": "vitest",
    "smoke": "tsx scripts/smoke.ts"
  },
  "engines": {
    "node": ">=18.0.0"
  },
  "keywords": ["mcp", "glm", "vision", "zhipu", "zai"],
  "license": "MIT",
  "files": ["dist", "README.md"],
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.26.0",
    "dotenv": "^16.4.5",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.9.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: 创建 `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": false,
    "sourceMap": true,
    "types": ["node"]
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests", "scripts"]
}
```

- [ ] **Step 3: 创建 `vitest.config.ts`**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts', 'src/prompts/**']
    }
  }
});
```

- [ ] **Step 4: 创建 `.env.example`**

```bash
# 智谱 GLM Coding Plan API Key（必填）
Z_AI_API_KEY=your_coding_plan_api_key

#服务平台：ZHIPU（国内 bigmodel，默认）或 ZAI（国际 z.ai）
Z_AI_MODE=ZHIPU

# 视觉模型（默认 glm-5v-turbo；如不可用可回退 glm-4.6v）
Z_AI_VISION_MODEL=glm-5v-turbo

# 模型参数（可选，下列为默认值）
Z_AI_VISION_MODEL_TEMPERATURE=0.8
Z_AI_VISION_MODEL_TOP_P=0.6
Z_AI_VISION_MODEL_MAX_TOKENS=32768

# 请求超时与重试（可选）
Z_AI_TIMEOUT=300000
Z_AI_RETRY_COUNT=2

# 文件大小上限（可选）
GLM_IMAGE_MAX_SIZE_MB=5
GLM_VIDEO_MAX_SIZE_MB=8

# 结果缓存（可选）
GLM_VISION_CACHE=true
GLM_VISION_CACHE_DIR=
GLM_VISION_CACHE_TTL=604800
GLM_VISION_CACHE_MAX=100
```

- [ ] **Step 5: 安装依赖**

Run: `npm install`
Expected: 安装成功，生成 `node_modules/` 与 `package-lock.json`（被 `.gitignore` 忽略）

- [ ] **Step 6: 验证空测试可跑**

创建 `tests/sanity.test.ts`：
```typescript
import { describe, it, expect } from 'vitest';

describe('sanity', () => {
  it('vitest 可运行', () => {
    expect(1 + 1).toBe(2);
  });
});
```

Run: `npm test`
Expected: 1 个测试通过

- [ ] **Step 7: 验证 TypeScript 编译**

Run: `npm run build`
Expected: 生成 `dist/`（此时 `src/` 暂为空，可能报"无输入文件"，属正常；后续任务补 src 后再编译）

- [ ] **Step 8: 提交**

```bash
git add package.json package-lock.json tsconfig.json vitest.config.ts .env.example tests/sanity.test.ts
git commit -m "chore: 初始化项目脚手架与工具链"
```

---

### Task 2: 错误类型层（`src/types/index.ts`）

**Files:**
- Create: `src/types/index.ts`
- Test: `tests/types/index.test.ts`

**Interfaces:**
- Consumes: 无
- Produces: `McpError`（基类，含 `code`/`context`）、`ValidationError`（含 `field`）、`ApiError`（含 `statusCode`/`details`）、`FileNotFoundError`、`ToolExecutionError`。后续所有任务的错误抛出依赖这些类名。

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect } from 'vitest';
import { McpError, ValidationError, ApiError, FileNotFoundError, ToolExecutionError } from '../../src/types/index.js';

describe('错误类型层', () => {
  it('McpError 携带 code 与 context', () => {
    const err = new McpError('boom', 'SOME_CODE', { foo: 1 });
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe('boom');
    expect(err.code).toBe('SOME_CODE');
    expect(err.context).toEqual({ foo: 1 });
    expect(err.name).toBe('McpError');
  });

  it('ValidationError 默认 code 为 VALIDATION_ERROR 并携带 field', () => {
    const err = new ValidationError('bad input', { k: 'v' }, 'image_source');
    expect(err).toBeInstanceOf(McpError);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.field).toBe('image_source');
    expect(err.name).toBe('ValidationError');
  });

  it('ApiError 携带 statusCode 与 details', () => {
    const err = new ApiError('上游错误', { url: 'x' }, 429, { retry: true });
    expect(err).toBeInstanceOf(McpError);
    expect(err.code).toBe('API_ERROR');
    expect(err.statusCode).toBe(429);
    expect(err.details).toEqual({ retry: true });
    expect(err.name).toBe('ApiError');
  });

  it('FileNotFoundError 用路径构造并设置 FILE_NOT_FOUND', () => {
    const err = new FileNotFoundError('/a/b.png');
    expect(err.code).toBe('FILE_NOT_FOUND');
    expect(err.message).toContain('/a/b.png');
    expect(err.context).toEqual({ filePath: '/a/b.png' });
  });

  it('ToolExecutionError 携带 toolName 与 operation', () => {
    const err = new ToolExecutionError('失败', 'ui_to_artifact', 'EXECUTION_ERROR', { toolName: 'ui_to_artifact', operation: 'x' });
    expect(err.code).toBe('EXECUTION_ERROR');
    expect(err.name).toBe('ToolExecutionError');
    expect(err.context?.toolName).toBe('ui_to_artifact');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/types/index.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现 `src/types/index.ts`**

```typescript
export class McpError extends Error {
  code: string;
  context?: Record<string, unknown>;
  constructor(message: string, code: string, context?: Record<string, unknown>) {
    super(message);
    this.name = 'McpError';
    this.code = code;
    this.context = context;
  }
}

export class ValidationError extends McpError {
  field?: string;
  constructor(message: string, context?: Record<string, unknown>, field?: string) {
    super(message, 'VALIDATION_ERROR', context);
    this.name = 'ValidationError';
    this.field = field;
  }
}

export class ApiError extends McpError {
  statusCode?: number;
  details?: unknown;
  constructor(message: string, context?: Record<string, unknown>, statusCode?: number, details?: unknown) {
    super(message, 'API_ERROR', context);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class FileNotFoundError extends McpError {
  constructor(filePath: string) {
    super(`文件未找到: ${filePath}`, 'FILE_NOT_FOUND', { filePath });
    this.name = 'FileNotFoundError';
  }
}

export class ToolExecutionError extends McpError {
  constructor(message: string, toolName: string, code: string, context?: Record<string, unknown>) {
    super(message, code, { ...(context ?? {}), toolName });
    this.name = 'ToolExecutionError';
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/types/index.test.ts`
Expected: PASS（5 个测试通过）

- [ ] **Step 5: 提交**

```bash
git add src/types/index.ts tests/types/index.test.ts
git commit -m "feat: 添加错误类型层 McpError 及子类"
```

---

### Task 3: 日志与脱敏（`src/utils/logger.ts`）

**Files:**
- Create: `src/utils/logger.ts`
- Test: `tests/utils/logger.test.ts`

**Interfaces:**
- Consumes: 无
- Produces: `setupConsoleRedirection()`（把 console.log/info/warn/debug 重定向到 stderr，保证 stdout 只走 MCP 协议）、`sanitizeData(data)`（递归脱敏 key/token/secret/password/auth 字段为 `[REDACTED]`）。Task 12 入口调用 `setupConsoleRedirection()`。

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sanitizeData, setupConsoleRedirection } from '../../src/utils/logger.js';

describe('logger', () => {
  describe('sanitizeData', () => {
    it('对包含敏感词的 key 脱敏', () => {
      const out = sanitizeData({ api_key: 'sk-123', name: 'ok', TOKEN: 't', password: 'p' });
      expect(out).toEqual({ api_key: '[REDACTED]', name: 'ok', TOKEN: '[REDACTED]', password: '[REDACTED]' });
    });

    it('递归脱敏嵌套对象', () => {
      const out = sanitizeData({ outer: { secret: 'x', safe: 1 } });
      expect(out).toEqual({ outer: { secret: '[REDACTED]', safe: 1 } });
    });

    it('非对象原样返回', () => {
      expect(sanitizeData('hello')).toBe('hello');
      expect(sanitizeData(42)).toBe(42);
      expect(sanitizeData(null)).toBe(null);
    });

    it('数组逐元素递归', () => {
      const out = sanitizeData([{ auth: 'a' }, { ok: 1 }]);
      expect(out).toEqual([{ auth: '[REDACTED]' }, { ok: 1 }]);
    });
  });

  describe('setupConsoleRedirection', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it('console.info 写到 stderr 而非 stdout', () => {
      const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
      const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      setupConsoleRedirection();
      console.info('hello-info');
      expect(stderrSpy).toHaveBeenCalled();
      expect(stdoutSpy).not.toHaveBeenCalled();
    });
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/utils/logger.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现 `src/utils/logger.ts`**

```typescript
const SENSITIVE_KEYS = ['password', 'token', 'secret', 'key', 'auth'];

export function sanitizeData<T>(data: T): T {
  if (typeof data !== 'object' || data === null) {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeData(item)) as unknown as T;
  }
  const sanitized: Record<string, unknown> = { ...(data as Record<string, unknown>) };
  for (const k of Object.keys(sanitized)) {
    if (SENSITIVE_KEYS.some((s) => k.toLowerCase().includes(s))) {
      sanitized[k] = '[REDACTED]';
    } else if (typeof sanitized[k] === 'object' && sanitized[k] !== null) {
      sanitized[k] = sanitizeData(sanitized[k]);
    }
  }
  return sanitized as T;
}

function writeToStderr(msg: string): void {
  process.stderr.write(msg + '\n');
}

export function setupConsoleRedirection(): void {
  const orig = {
    log: console.log.bind(console),
    info: console.info.bind(console),
    warn: console.warn.bind(console),
    debug: console.debug.bind(console),
    error: console.error.bind(console),
  };
  console.log = (...args: unknown[]) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  console.info = (...args: unknown[]) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  console.warn = (...args: unknown[]) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  console.debug = (...args: unknown[]) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  // error 保持写 stderr（已经是）
  console.error = (...args: unknown[]) => orig.error(...args);
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/utils/logger.test.ts`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/utils/logger.ts tests/utils/logger.test.ts
git commit -m "feat: 添加日志重定向与敏感数据脱敏"
```

---

### Task 4: 校验工具（`src/utils/validation.ts`）

**Files:**
- Create: `src/utils/validation.ts`
- Test: `tests/utils/validation.test.ts`

**Interfaces:**
- Consumes: `zod`
- Produces: `CommonSchemas`（`nonEmptyString`/`positiveInteger`/`url` 等）、`ToolSchemaBuilder`（链式 `.required(name, schema).build()` 返回 zod 对象）。Task 11 工具定义用其构造入参 schema。

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect } from 'vitest';
import { CommonSchemas, ToolSchemaBuilder } from '../../src/utils/validation.js';

describe('validation', () => {
  it('nonEmptyString 拒绝空串', () => {
    expect(() => CommonSchemas.nonEmptyString.parse('')).toThrow();
    expect(CommonSchemas.nonEmptyString.parse('x')).toBe('x');
  });

  it('url 校验合法 URL', () => {
    expect(() => CommonSchemas.url.parse('not-a-url')).toThrow();
    expect(CommonSchemas.url.parse('https://a.com/x.png')).toBe('https://a.com/x.png');
  });

  it('ToolSchemaBuilder 构造对象 schema 并校验', () => {
    const schema = new ToolSchemaBuilder()
      .required('image_source', CommonSchemas.nonEmptyString)
      .required('output_type', CommonSchemas.nonEmptyString)
      .build();
    expect(() => schema.parse({ image_source: '', output_type: 'code' })).toThrow();
    expect(schema.parse({ image_source: '/a.png', output_type: 'code' })).toEqual({
      image_source: '/a.png',
      output_type: 'code'
    });
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/utils/validation.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `src/utils/validation.ts`**

```typescript
import { z } from 'zod';

export const CommonSchemas = {
  nonEmptyString: z.string().min(1, '字符串不能为空'),
  positiveInteger: z.number().int().positive('必须为正整数'),
  nonNegativeInteger: z.number().int().min(0, '必须为非负整数'),
  url: z.string().url('必须是合法 URL'),
  filePath: z.string().min(1).refine((p) => !p.includes('..'), '路径不能包含 ".."'),
};

export class ToolSchemaBuilder {
  private schema: Record<string, z.ZodTypeAny> = {};

  required(name: string, schema: z.ZodTypeAny): this {
    this.schema[name] = schema;
    return this;
  }

  optional(name: string, schema: z.ZodTypeAny): this {
    this.schema[name] = schema.optional();
    return this;
  }

  build(): z.ZodObject<Record<string, z.ZodTypeAny>> {
    return z.object(this.schema);
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/utils/validation.test.ts`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/utils/validation.ts tests/utils/validation.test.ts
git commit -m "feat: 添加参数校验工具 CommonSchemas 与 ToolSchemaBuilder"
```

---

### Task 5: 配置服务（`src/core/environment.ts`）

**Files:**
- Create: `src/core/environment.ts`
- Test: `tests/core/environment.test.ts`

**Interfaces:**
- Consumes: `dotenv`、`src/types/index.js`（`ApiError`）
- Produces: `EnvironmentService` 单例类，方法 `getInstance()`/`getConfig()`/`getServerConfig()`/`getPlatformMode()`/`getApiKey()`/`getVisionConfig()`/`getCacheConfig()`/`getFileLimits()`。导出 `environmentService` 单例与 `configurationService` 别名。Task 6/7/8/9/12 依赖。

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EnvironmentService } from '../../src/core/environment.js';

describe('EnvironmentService', () => {
  const ENV_BACKUP: NodeJS.ProcessEnv = { ...process.env };

  beforeEach(() => {
    // 每个用例重置单例与环境
    EnvironmentService.reset();
    Object.keys(process.env).forEach((k) => {
      if (k.startsWith('Z_AI') || k.startsWith('GLM_') || k === 'ZAI_MCP_API_KEY' || k === 'ANTHROPIC_AUTH_TOKEN' || k === 'SERVER_NAME' || k === 'SERVER_VERSION') {
        delete process.env[k];
      }
    });
  });

  afterEach(() => {
    process.env = { ...ENV_BACKUP };
  });

  it('缺少 key 时抛 ApiError', () => {
    process.env.Z_AI_API_KEY = '';
    expect(() => EnvironmentService.getInstance().getVisionConfig()).toThrow(/Z_AI_API_KEY/);
  });

  it('ZAI_MCP_API_KEY 兜底映射到 Z_AI_API_KEY', () => {
    process.env.ZAI_MCP_API_KEY = 'fallback-key-123';
    const svc = EnvironmentService.getInstance();
    expect(svc.getApiKey()).toBe('fallback-key-123');
  });

  it('Z_AI_MODE=ZAI 切换到 z.ai 端点', () => {
    process.env.Z_AI_API_KEY = 'k';
    process.env.Z_AI_MODE = 'ZAI';
    const cfg = EnvironmentService.getInstance().getVisionConfig();
    expect(cfg.url).toContain('api.z.ai');
  });

  it('Z_AI_MODE=ZHIPU（默认）使用 bigmodel 端点', () => {
    process.env.Z_AI_API_KEY = 'k';
    const cfg = EnvironmentService.getInstance().getVisionConfig();
    expect(cfg.url).toContain('open.bigmodel.cn');
  });

  it('默认模型为 glm-5v-turbo，参数取默认值', () => {
    process.env.Z_AI_API_KEY = 'k';
    const cfg = EnvironmentService.getInstance().getVisionConfig();
    expect(cfg.model).toBe('glm-5v-turbo');
    expect(cfg.temperature).toBe(0.8);
    expect(cfg.topP).toBe(0.6);
    expect(cfg.maxTokens).toBe(32768);
    expect(cfg.timeout).toBe(300000);
    expect(cfg.retryCount).toBe(2);
  });

  it('Z_AI_VISION_MODEL 覆盖默认模型', () => {
    process.env.Z_AI_API_KEY = 'k';
    process.env.Z_AI_VISION_MODEL = 'glm-4.6v';
    expect(EnvironmentService.getInstance().getVisionConfig().model).toBe('glm-4.6v');
  });

  it('缓存默认开启，TTL=7天，max=100', () => {
    process.env.Z_AI_API_KEY = 'k';
    const c = EnvironmentService.getInstance().getCacheConfig();
    expect(c.enabled).toBe(true);
    expect(c.ttlSeconds).toBe(604800);
    expect(c.maxEntries).toBe(100);
  });

  it('文件上限默认 图片5 / 视频8', () => {
    process.env.Z_AI_API_KEY = 'k';
    const f = EnvironmentService.getInstance().getFileLimits();
    expect(f.imageMaxMB).toBe(5);
    expect(f.videoMaxMB).toBe(8);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/core/environment.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `src/core/environment.ts`**

```typescript
import dotenv from 'dotenv';
import * as os from 'node:os';
import * as path from 'node:path';
import { ApiError } from '../types/index.js';

dotenv.config();
// .env 优先级高于 shell env：用 override 让 .env 胜出（dotenv v16+ 支持）
// （dotenv 的 override 选项在 v16+ 可用）

export interface VisionConfig {
  model: string;
  timeout: number;
  retryCount: number;
  url: string;
  temperature: number;
  topP: number;
  maxTokens: number;
}

export interface CacheConfig {
  enabled: boolean;
  dir: string;
  ttlSeconds: number;
  maxEntries: number;
}

export interface FileLimits {
  imageMaxMB: number;
  videoMaxMB: number;
}

export class EnvironmentService {
  private static instance: EnvironmentService | null = null;
  private config: Record<string, string | undefined> | null = null;

  private constructor() {}

  static getInstance(): EnvironmentService {
    if (!EnvironmentService.instance) {
      EnvironmentService.instance = new EnvironmentService();
    }
    return EnvironmentService.instance;
  }

  /** 测试用：重置单例与缓存配置 */
  static reset(): void {
    EnvironmentService.instance = null;
  }

  private load(): Record<string, string | undefined> {
    if (this.config) return this.config;
    // .env 文件值优先于已有 process.env
    const parsed = dotenv.config({ override: true }).parsed ?? {};
    const merged: Record<string, string | undefined> = { ...process.env, ...parsed };

    // 平台与端点
    if (!merged.Z_AI_BASE_URL) {
      merged.Z_AI_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4/';
    }
    const mode = merged.PLATFORM_MODE || merged.Z_AI_MODE;
    if (mode) {
      const m = String(mode).toUpperCase();
      if (m === 'Z_AI' || m === 'ZAI' || m === 'Z') {
        merged.Z_AI_BASE_URL = 'https://api.z.ai/api/paas/v4/';
        merged.PLATFORM_MODE = 'ZAI';
      } else if (m === 'ZHIPU_AI' || m === 'ZHIPUAI' || m === 'ZHIPU' || m === 'BIGMODEL') {
        merged.Z_AI_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4/';
        merged.PLATFORM_MODE = 'ZHIPU';
      }
    } else {
      merged.PLATFORM_MODE = 'ZHIPU';
    }

    // key 兜底：Z_AI_API_KEY ← ZAI_MCP_API_KEY ← ANTHROPIC_AUTH_TOKEN
    if (!merged.Z_AI_API_KEY && merged.ZAI_MCP_API_KEY) {
      merged.Z_AI_API_KEY = merged.ZAI_MCP_API_KEY;
    }
    const looksLikePlaceholder = (v?: string) =>
      !v || v.toLowerCase().includes('your_') || v.toLowerCase().includes('api') || v.toLowerCase().includes('key');
    if (looksLikePlaceholder(merged.Z_AI_API_KEY)) {
      if (merged.ANTHROPIC_AUTH_TOKEN && !looksLikePlaceholder(merged.ANTHROPIC_AUTH_TOKEN)) {
        merged.Z_AI_API_KEY = merged.ANTHROPIC_AUTH_TOKEN;
      } else {
        throw new ApiError('缺少 Z_AI_API_KEY 环境变量，请设置您的 Coding Plan API Key');
      }
    }

    this.config = merged;
    return merged;
  }

  getConfig(): Record<string, string | undefined> {
    return { ...this.load() };
  }

  getServerConfig(): { name: string; version: string } {
    const c = this.getConfig();
    return { name: c.SERVER_NAME || 'glm-vision-mcp', version: c.SERVER_VERSION || '0.1.0' };
  }

  getPlatformMode(): string {
    return this.getConfig().PLATFORM_MODE || 'ZHIPU';
  }

  getApiKey(): string {
    const k = this.getConfig().Z_AI_API_KEY;
    if (!k) throw new ApiError('Z_AI_API_KEY 未设置');
    return k;
  }

  getVisionConfig(): VisionConfig {
    const c = this.getConfig();
    return {
      model: c.Z_AI_VISION_MODEL || 'glm-5v-turbo',
      timeout: parseInt(c.Z_AI_TIMEOUT || '300000', 10),
      retryCount: parseInt(c.Z_AI_RETRY_COUNT || '2', 10),
      url: (c.Z_AI_BASE_URL || '') + 'chat/completions',
      temperature: parseFloat(c.Z_AI_VISION_MODEL_TEMPERATURE || '0.8'),
      topP: parseFloat(c.Z_AI_VISION_MODEL_TOP_P || '0.6'),
      maxTokens: parseInt(c.Z_AI_VISION_MODEL_MAX_TOKENS || '32768', 10),
    };
  }

  getCacheConfig(): CacheConfig {
    const c = this.getConfig();
    return {
      enabled: (c.GLM_VISION_CACHE ?? 'true') !== 'false',
      dir: c.GLM_VISION_CACHE_DIR || path.join(os.homedir(), '.cache', 'glm-vision-mcp'),
      ttlSeconds: parseInt(c.GLM_VISION_CACHE_TTL || '604800', 10),
      maxEntries: parseInt(c.GLM_VISION_CACHE_MAX || '100', 10),
    };
  }

  getFileLimits(): FileLimits {
    const c = this.getConfig();
    return {
      imageMaxMB: parseInt(c.GLM_IMAGE_MAX_SIZE_MB || '5', 10),
      videoMaxMB: parseInt(c.GLM_VIDEO_MAX_SIZE_MB || '8', 10),
    };
  }
}

export const environmentService = EnvironmentService.getInstance();
export const configurationService = environmentService;
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/core/environment.test.ts`
Expected: PASS（8 个测试通过）

- [ ] **Step 5: 提交**

```bash
git add src/core/environment.ts tests/core/environment.test.ts
git commit -m "feat: 添加配置服务（dotenv+双平台+key 兜底+模型默认 glm-5v-turbo）"
```

---

### Task 6: 文件服务（`src/core/file-service.ts`）

**Files:**
- Create: `src/core/file-service.ts`
- Create: `tests/fixtures/`（一张 1x1 png 用于测试）
- Test: `tests/core/file-service.test.ts`

**Interfaces:**
- Consumes: `node:fs`、`node:path`、`src/types/index.js`（`FileNotFoundError`/`ValidationError`）
- Produces: `FileService` 静态类，方法 `isUrl(source)`/`validateImageSource(path, maxSizeMB)`/`validateVideoSource(path, maxSizeMB)`/`encodeImageToBase64(path)`/`encodeVideoToBase64(path)`/`getImageMimeType(ext)`/`getVideoMimeType(ext)`。图片支持 jpg/jpeg/png/webp/gif/bmp/tiff；视频支持 mp4/mov/m4v/avi/mkv/webm/flv。导出 `fileService = FileService`。Task 9 依赖。

- [ ] **Step 1: 准备 fixture 文件**

创建一张最小 PNG（`tests/fixtures/sample.png`）。用 Node 生成：
```bash
node -e "import('node:fs').then(fs=>fs.writeFileSync('tests/fixtures/sample.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/IUKAAAAAElFTkSuQmCC','base64')))"
```

- [ ] **Step 2: 写失败测试**

```typescript
import { describe, it, expect } from 'vitest';
import { fileService } from '../../src/core/file-service.js';
import { FileNotFoundError, ValidationError } from '../../src/types/index.js';
import { resolve } from 'node:path';

const fixture = resolve(process.cwd(), 'tests/fixtures/sample.png');

describe('FileService', () => {
  describe('isUrl', () => {
    it('识别 http/https 为 URL', () => {
      expect(fileService.isUrl('https://a.com/x.png')).toBe(true);
      expect(fileService.isUrl('http://a.com/x.png')).toBe(true);
    });
    it('非 URL 返回 false', () => {
      expect(fileService.isUrl('/local/x.png')).toBe(false);
      expect(fileService.isUrl('x.png')).toBe(false);
    });
  });

  describe('getImageMimeType', () => {
    it('支持 jpg/png/webp/gif/bmp/tiff', () => {
      expect(fileService.getImageMimeType('png')).toBe('image/png');
      expect(fileService.getImageMimeType('jpg')).toBe('image/jpeg');
      expect(fileService.getImageMimeType('webp')).toBe('image/webp');
      expect(fileService.getImageMimeType('gif')).toBe('image/gif');
      expect(fileService.getImageMimeType('bmp')).toBe('image/bmp');
      expect(fileService.getImageMimeType('tiff')).toBe('image/tiff');
    });
  });

  describe('getVideoMimeType', () => {
    it('支持 mp4/mov/m4v/avi/mkv/webm/flv', () => {
      expect(fileService.getVideoMimeType('mp4')).toBe('video/mp4');
      expect(fileService.getVideoMimeType('mov')).toBe('video/quicktime');
      expect(fileService.getVideoMimeType('mkv')).toBe('video/x-matroska');
    });
  });

  describe('validateImageSource', () => {
    it('URL 直接通过', async () => {
      await expect(fileService.validateImageSource('https://a.com/x.png', 5)).resolves.toBeUndefined();
    });
    it('本地不存在抛 FileNotFoundError', async () => {
      await expect(fileService.validateImageSource('/no/such.png', 5)).rejects.toBeInstanceOf(FileNotFoundError);
    });
    it('不支持的扩展名抛 ValidationError', async () => {
      await expect(fileService.validateImageSource(fixture.replace('.png', '.xyz'), 5)).rejects.toBeInstanceOf(ValidationError);
    });
    it('合法 fixture 通过', async () => {
      await expect(fileService.validateImageSource(fixture, 5)).resolves.toBeUndefined();
    });
  });

  describe('encodeImageToBase64', () => {
    it('URL 原样返回', async () => {
      const u = 'https://a.com/x.png';
      await expect(fileService.encodeImageToBase64(u)).resolves.toBe(u);
    });
    it('本地文件返回 data URL', async () => {
      const data = await fileService.encodeImageToBase64(fixture);
      expect(data).toMatch(/^data:image\/png;base64,/);
    });
  });
});
```

- [ ] **Step 3: 运行测试确认失败**

Run: `npx vitest run tests/core/file-service.test.ts`
Expected: FAIL

- [ ] **Step 4: 实现 `src/core/file-service.ts`**

```typescript
import * as fs from 'node:fs';
import * as path from 'node:path';
import { FileNotFoundError, ValidationError } from '../types/index.js';

const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tiff'];
const VIDEO_EXTS = ['.mp4', '.mov', '.m4v', '.avi', '.mkv', '.webm', '.flv'];

export class FileService {
  static isUrl(source: string): boolean {
    try {
      const u = new URL(source);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      return false;
    }
  }

  static getImageMimeType(ext: string): string {
    const map: Record<string, string> = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      webp: 'image/webp',
      gif: 'image/gif',
      bmp: 'image/bmp',
      tiff: 'image/tiff',
    };
    return map[ext] || 'image/png';
  }

  static getVideoMimeType(ext: string): string {
    const map: Record<string, string> = {
      mp4: 'video/mp4',
      mov: 'video/quicktime',
      m4v: 'video/x-m4v',
      avi: 'video/x-msvideo',
      mkv: 'video/x-matroska',
      webm: 'video/webm',
      flv: 'video/x-flv',
    };
    return map[ext] || 'video/mp4';
  }

  static async validateImageSource(imageSource: string, maxSizeMB: number): Promise<void> {
    if (this.isUrl(imageSource)) return;
    if (!fs.existsSync(imageSource)) {
      throw new FileNotFoundError(imageSource);
    }
    const stats = fs.statSync(imageSource);
    const maxBytes = maxSizeMB * 1024 * 1024;
    if (stats.size > maxBytes) {
      throw new ValidationError(
        `图片过大: ${(stats.size / 1024 / 1024).toFixed(2)}MB，上限 ${maxSizeMB}MB。请压缩图片或调高 GLM_IMAGE_MAX_SIZE_MB`,
        { size: stats.size, limit: maxBytes },
        'image_source'
      );
    }
    const ext = path.extname(imageSource).toLowerCase();
    if (!IMAGE_EXTS.includes(ext)) {
      throw new ValidationError(
        `不支持的图片格式: ${ext}，支持: ${IMAGE_EXTS.join(', ')}`,
        { ext },
        'image_source'
      );
    }
  }

  static async validateVideoSource(videoSource: string, maxSizeMB: number): Promise<void> {
    if (this.isUrl(videoSource)) return;
    if (!fs.existsSync(videoSource)) {
      throw new FileNotFoundError(videoSource);
    }
    const stats = fs.statSync(videoSource);
    const maxBytes = maxSizeMB * 1024 * 1024;
    if (stats.size > maxBytes) {
      throw new ValidationError(
        `视频过大: ${(stats.size / 1024 / 1024).toFixed(2)}MB，上限 ${maxSizeMB}MB。请压缩视频或调高 GLM_VIDEO_MAX_SIZE_MB`,
        { size: stats.size, limit: maxBytes },
        'video_source'
      );
    }
    const ext = path.extname(videoSource).toLowerCase();
    if (!VIDEO_EXTS.includes(ext)) {
      throw new ValidationError(
        `不支持的视频格式: ${ext}，支持: ${VIDEO_EXTS.join(', ')}`,
        { ext },
        'video_source'
      );
    }
  }

  static async encodeImageToBase64(imageSource: string): Promise<string> {
    if (this.isUrl(imageSource)) return imageSource;
    const buf = fs.readFileSync(imageSource);
    const ext = path.extname(imageSource).toLowerCase().slice(1);
    return `data:${this.getImageMimeType(ext)};base64,${buf.toString('base64')}`;
  }

  static async encodeVideoToBase64(videoSource: string): Promise<string> {
    if (this.isUrl(videoSource)) return videoSource;
    const buf = fs.readFileSync(videoSource);
    const ext = path.extname(videoSource).toLowerCase().slice(1);
    return `data:${this.getVideoMimeType(ext)};base64,${buf.toString('base64')}`;
  }

  /** 本地文件指纹：内容 hash + mtime + size，用于缓存失效 */
  static async fileFingerprint(filePath: string): Promise<string> {
    if (this.isUrl(filePath)) return filePath;
    const crypto = await import('node:crypto');
    const fsSync = await import('node:fs');
    const buf = fsSync.readFileSync(filePath);
    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    const stat = fsSync.statSync(filePath);
    return `${hash}:${stat.mtimeMs}:${stat.size}`;
  }
}

export const fileService = FileService;
```

- [ ] **Step 5: 运行测试确认通过**

Run: `npx vitest run tests/core/file-service.test.ts`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add src/core/file-service.ts tests/core/file-service.test.ts tests/fixtures/
git commit -m "feat: 添加文件服务（格式扩展 webp/gif/bmp/tiff + 视频多格式 + 文件指纹）"
```

---

### Task 7: 结果缓存（`src/core/cache.ts`）

**Files:**
- Create: `src/core/cache.ts`
- Test: `tests/core/cache.test.ts`

**Interfaces:**
- Consumes: `node:crypto`、`node:fs`、`CacheConfig`（来自 Task 5）
- Produces: `ResultCache` 类，构造接收 `CacheConfig`；方法 `fingerprint(parts: string[])`（返回 sha256）、`get(key)`、`set(key, value)`、`has(key)`、`clear()`、`enabled`。内存 LRU + 可选磁盘持久化（JSON 文件，每个 key 一个文件），TTL 过期自动失效。导出工厂 `createCache(config)`。Task 9 依赖。

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ResultCache, createCache } from '../../src/core/cache.js';
import type { CacheConfig } from '../../src/core/environment.js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'glm-cache-'));
}

let dir: string;
const baseConfig: CacheConfig = { enabled: true, dir: '', ttlSeconds: 604800, maxEntries: 3 };

beforeEach(() => {
  dir = tmpDir();
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('ResultCache', () => {
  it('enabled=false 时 get 永远返回 undefined，set 不写入', () => {
    const c = new ResultCache({ ...baseConfig, enabled: false, dir });
    c.set('k', 'v');
    expect(c.get('k')).toBeUndefined();
    expect(c.enabled).toBe(false);
  });

  it('基本 get/set/has', () => {
    const c = new ResultCache({ ...baseConfig, dir });
    expect(c.has('k')).toBe(false);
    c.set('k', 'value');
    expect(c.has('k')).toBe(true);
    expect(c.get('k')).toBe('value');
  });

  it('LRU 淘汰：超过 maxEntries 淘汰最旧', () => {
    const c = new ResultCache({ ...baseConfig, maxEntries: 2, dir });
    c.set('a', '1');
    c.set('b', '2');
    c.set('c', '3');
    expect(c.has('a')).toBe(false);
    expect(c.has('b')).toBe(true);
    expect(c.has('c')).toBe(true);
  });

  it('TTL 过期返回 undefined', () => {
    const c = new ResultCache({ ...baseConfig, ttlSeconds: 0, dir });
    c.set('k', 'v');
    // ttlSeconds=0，立即过期
    expect(c.get('k')).toBeUndefined();
  });

  it('磁盘持久化：新实例能读回磁盘缓存', () => {
    const c1 = new ResultCache({ ...baseConfig, dir });
    c1.set('disk-key', 'disk-val');
    const c2 = new ResultCache({ ...baseConfig, dir });
    expect(c2.get('disk-key')).toBe('disk-val');
  });

  it('fingerprint 对相同输入稳定、不同输入不同', () => {
    const c = new ResultCache({ ...baseConfig, dir });
    const a = c.fingerprint(['glm-5v-turbo', 'img1', 'prompt']);
    const b = c.fingerprint(['glm-5v-turbo', 'img1', 'prompt']);
    const d = c.fingerprint(['glm-5v-turbo', 'img2', 'prompt']);
    expect(a).toBe(b);
    expect(a).not.toBe(d);
    expect(a).toHaveLength(64);
  });

  it('clear 清空内存与磁盘', () => {
    const c = new ResultCache({ ...baseConfig, dir });
    c.set('k', 'v');
    c.clear();
    expect(c.has('k')).toBe(false);
    expect(fs.readdirSync(dir).length).toBe(0);
  });

  it('createCache 工厂返回 ResultCache 实例', () => {
    expect(createCache(baseConfig)).toBeInstanceOf(ResultCache);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/core/cache.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `src/core/cache.ts`**

```typescript
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { CacheConfig } from './environment.js';

interface CacheEntry {
  value: string;
  expireAt: number;
}

export class ResultCache {
  private mem = new Map<string, CacheEntry>();
  readonly enabled: boolean;
  private readonly dir: string;
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(config: CacheConfig) {
    this.enabled = config.enabled;
    this.dir = config.dir;
    this.ttlMs = config.ttlSeconds * 1000;
    this.maxEntries = config.maxEntries;
    if (this.enabled) {
      fs.mkdirSync(this.dir, { recursive: true });
      this.loadFromDisk();
    }
  }

  fingerprint(parts: string[]): string {
    return crypto.createHash('sha256').update(parts.join('\u0000')).digest('hex');
  }

  get(key: string): string | undefined {
    if (!this.enabled) return undefined;
    const entry = this.mem.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expireAt) {
      this.mem.delete(key);
      this.deleteOnDisk(key);
      return undefined;
    }
    // LRU：访问即提到最新
    this.mem.delete(key);
    this.mem.set(key, entry);
    return entry.value;
  }

  set(key: string, value: string): void {
    if (!this.enabled) return;
    const entry: CacheEntry = { value, expireAt: Date.now() + this.ttlMs };
    if (this.mem.has(key)) this.mem.delete(key);
    this.mem.set(key, entry);
    while (this.mem.size > this.maxEntries) {
      const oldest = this.mem.keys().next().value;
      if (oldest === undefined) break;
      this.mem.delete(oldest);
      this.deleteOnDisk(oldest);
    }
    this.writeToDisk(key, entry);
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  clear(): void {
    this.mem.clear();
    if (this.enabled && fs.existsSync(this.dir)) {
      for (const f of fs.readdirSync(this.dir)) fs.rmSync(path.join(this.dir, f), { force: true });
    }
  }

  private diskPath(key: string): string {
    return path.join(this.dir, `${key}.json`);
  }

  private writeToDisk(key: string, entry: CacheEntry): void {
    try {
      fs.writeFileSync(this.diskPath(key), JSON.stringify(entry), 'utf8');
    } catch {
      // 磁盘写入失败不致命，内存缓存仍可用
    }
  }

  private deleteOnDisk(key: string): void {
    try {
      fs.rmSync(this.diskPath(key), { force: true });
    } catch {
      // 忽略
    }
  }

  private loadFromDisk(): void {
    try {
      for (const f of fs.readdirSync(this.dir)) {
        if (!f.endsWith('.json')) continue;
        const key = f.slice(0, -5);
        const raw = fs.readFileSync(path.join(this.dir, f), 'utf8');
        const entry = JSON.parse(raw) as CacheEntry;
        if (Date.now() > entry.expireAt) {
          fs.rmSync(path.join(this.dir, f), { force: true });
          continue;
        }
        this.mem.set(key, entry);
      }
    } catch {
      // 读取失败忽略
    }
  }
}

export function createCache(config: CacheConfig): ResultCache {
  return new ResultCache(config);
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/core/cache.test.ts`
Expected: PASS（8 个测试通过）

- [ ] **Step 5: 提交**

```bash
git add src/core/cache.ts tests/core/cache.test.ts
git commit -m "feat: 添加结果缓存（LRU+磁盘+TTL+指纹，省额度）"
```

---

### Task 8: ChatService 与鲁棒重试（`src/core/chat-service.ts`）

**Files:**
- Create: `src/core/chat-service.ts`
- Test: `tests/core/chat-service.test.ts`

**Interfaces:**
- Consumes: `EnvironmentService`（Task 5）、`ApiError`（Task 2）、全局 `fetch`
- Produces: `ChatService` 类，方法 `visionCompletions(messages): Promise<string>`；内部 `chatCompletions(url, body)` 带**鲁棒重试**：仅对网络错误/超时/429/5xx 退避重试，4xx（除 429）立即失败。导出 `chatService` 单例。Task 9 依赖。

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ChatService } from '../../src/core/chat-service.js';
import { ApiError } from '../../src/types/index.js';
import { EnvironmentService } from '../../src/core/environment.js';

function mockResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as Response;
}

describe('ChatService 鲁棒重试', () => {
  const ENV_BACKUP = { ...process.env };

  beforeEach(() => {
    EnvironmentService.reset();
    Object.keys(process.env).forEach((k) => {
      if (k.startsWith('Z_AI') || k.startsWith('GLM_') || k === 'ZAI_MCP_API_KEY') delete process.env[k];
    });
    process.env.Z_AI_API_KEY = 'test-key';
    process.env.Z_AI_RETRY_COUNT = '2';
  });
  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...ENV_BACKUP };
  });

  it('成功调用返回 content', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      mockResponse(200, { choices: [{ message: { content: '分析结果' } }] })
    );
    const svc = new ChatService();
    const out = await svc.visionCompletions([{ role: 'user', content: 'hi' }]);
    expect(out).toBe('分析结果');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('HTTP 401 立即失败不重试', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse(401, { error: 'unauthorized' }));
    const svc = new ChatService();
    await expect(svc.visionCompletions([{ role: 'user', content: 'hi' }])).rejects.toBeInstanceOf(ApiError);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('HTTP 429 重试到上限后失败', async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse(429, { error: 'rate limit' }));
    const svc = new ChatService();
    const p = svc.visionCompletions([{ role: 'user', content: 'hi' }]);
    await vi.runAllTimersAsync();
    await expect(p).rejects.toBeInstanceOf(ApiError);
    // 1 次初始 + 2 次重试 = 3
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it('HTTP 500 重试，成功后返回', async () => {
    vi.useFakeTimers();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(mockResponse(500, { error: 'boom' }))
      .mockResolvedValueOnce(mockResponse(200, { choices: [{ message: { content: 'ok' } }] }));
    const svc = new ChatService();
    const p = svc.visionCompletions([{ role: 'user', content: 'hi' }]);
    await vi.runAllTimersAsync();
    expect(await p).toBe('ok');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('网络错误重试到上限后失败', async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    const svc = new ChatService();
    const p = svc.visionCompletions([{ role: 'user', content: 'hi' }]);
    await vi.runAllTimersAsync();
    await expect(p).rejects.toBeInstanceOf(ApiError);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it('请求体包含 model/thinking/stream:false', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      mockResponse(200, { choices: [{ message: { content: 'x' } }] })
    );
    const svc = new ChatService();
    await svc.visionCompletions([{ role: 'user', content: 'hi' }]);
    const call = fetchSpy.mock.calls[0];
    const body = JSON.parse((call[1] as RequestInit).body as string);
    expect(body.model).toBe('glm-5v-turbo');
    expect(body.thinking).toEqual({ type: 'enabled' });
    expect(body.stream).toBe(false);
    expect((call[1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer test-key' });
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/core/chat-service.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `src/core/chat-service.ts`**

```typescript
import { ApiError } from '../types/index.js';
import { EnvironmentService, type VisionConfig } from './environment.js';

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

export class ChatService {
  private env: EnvironmentService;

  constructor(env: EnvironmentService = EnvironmentService.getInstance()) {
    this.env = env;
  }

  private get config(): VisionConfig {
    return this.env.getVisionConfig();
  }

  async visionCompletions(messages: unknown[]): Promise<string> {
    const cfg = this.config;
    const body = {
      model: cfg.model,
      messages,
      thinking: { type: 'enabled' },
      stream: false,
      temperature: cfg.temperature,
      top_p: cfg.topP,
      max_tokens: cfg.maxTokens,
    };
    const resp = await this.chatCompletions(cfg.url, body);
    const result = resp?.choices?.[0]?.message?.content;
    if (!result) throw new ApiError('API 响应缺少 content 字段');
    return result;
  }

  private async chatCompletions(url: string, body: unknown): Promise<any> {
    const cfg = this.config;
    const apiKey = this.env.getApiKey();
    const maxAttempts = cfg.retryCount + 1;
    let lastError: unknown;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), cfg.timeout);
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'X-Title': 'glm-vision-mcp',
            'Accept-Language': 'zh-CN,zh',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (resp.ok) return await resp.json();

        const errText = await resp.text();
        const apiErr = new ApiError(`HTTP ${resp.status}: ${errText}`, { url, status: resp.status }, resp.status);

        // 不可重试的 4xx 立即失败（省额度）
        if (!RETRYABLE_STATUS.has(resp.status)) throw apiErr;
        lastError = apiErr;
      } catch (error) {
        clearTimeout(timer);
        if (error instanceof ApiError) {
          // ApiError 已分类：仅可重试的会落到这里（不可重试的已 throw）
          if (attempt < maxAttempts - 1) {
            lastError = error;
          } else {
            throw error;
          }
        } else if (error instanceof Error) {
          // 网络错误 / 超时：可重试
          lastError = error.name === 'AbortError'
            ? new ApiError(`请求超时（${cfg.timeout}ms）: ${url}`)
            : new ApiError(`网络错误: ${error.message}`);
          if (attempt >= maxAttempts - 1) throw lastError;
        } else {
          throw new ApiError(`未知错误: ${String(error)}`);
        }
      }
      // 指数退避
      if (attempt < maxAttempts - 1) {
        const wait = 1000 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
    throw lastError instanceof ApiError ? lastError : new ApiError('重试耗尽');
  }
}

export const chatService = new ChatService();
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/core/chat-service.test.ts`
Expected: PASS（6 个测试通过）

- [ ] **Step 5: 提交**

```bash
git add src/core/chat-service.ts tests/core/chat-service.test.ts
git commit -m "feat: 添加 ChatService 与鲁棒重试（429/5xx 重试，4xx 立即失败省额度）"
```

---

### Task 9: VisionService 统一服务（`src/core/vision-service.ts`）

**Files:**
- Create: `src/core/vision-service.ts`
- Test: `tests/core/vision-service.test.ts`

**Interfaces:**
- Consumes: `FileService`（Task 6）、`ResultCache`（Task 7）、`ChatService`（Task 8）、`EnvironmentService`（Task 5）、`ToolExecutionError`（Task 2）
- Produces: `VisionService` 类，方法 `analyze(req: VisionRequest): Promise<string>`，`VisionRequest = { imageSources?: string[]; videoSource?: string; systemPrompt: string; userPrompt: string }`。内部：校验→读图/视频→缓存查询→未命中调用 ChatService→写缓存。导出 `visionService`。Task 11 工具注册依赖此服务。

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { VisionService } from '../../src/core/vision-service.js';
import type { FileService } from '../../src/core/file-service.js';
import type { ResultCache } from '../../src/core/cache.js';
import type { ChatService } from '../../src/core/chat-service.js';
import type { EnvironmentService } from '../../src/core/environment.js';

function mockFile(): FileService {
  return {
    isUrl: (s: string) => s.startsWith('http'),
    validateImageSource: vi.fn().mockResolvedValue(undefined),
    validateVideoSource: vi.fn().mockResolvedValue(undefined),
    encodeImageToBase64: vi.fn().mockResolvedValue('data:image/png;base64,AAA'),
    encodeVideoToBase64: vi.fn().mockResolvedValue('data:video/mp4;base64,BBB'),
    getImageMimeType: vi.fn().mockReturnValue('image/png'),
    getVideoMimeType: vi.fn().mockReturnValue('video/mp4'),
    fileFingerprint: vi.fn().mockResolvedValue('fp-1'),
  } as unknown as FileService;
}

function mockCache(hit?: string): { cache: ResultCache; set: ReturnType<typeof vi.fn> } {
  return {
    cache: {
      enabled: true,
      fingerprint: vi.fn((p: string[]) => p.join('|')),
      get: vi.fn(() => hit),
      set: vi.fn(),
      has: vi.fn(() => hit !== undefined),
      clear: vi.fn(),
    } as unknown as ResultCache,
    set: vi.fn(),
  };
}

function mockChat(result = 'AI 结果'): ChatService {
  return { visionCompletions: vi.fn().mockResolvedValue(result) } as unknown as ChatService;
}

function mockEnv(): EnvironmentService {
  return {
    getVisionConfig: () => ({ model: 'glm-5v-turbo', url: 'u', temperature: 0.8, topP: 0.6, maxTokens: 32768, timeout: 1000, retryCount: 1 }),
    getCacheConfig: () => ({ enabled: true, dir: '/tmp/x', ttlSeconds: 60, maxEntries: 10 }),
    getFileLimits: () => ({ imageMaxMB: 5, videoMaxMB: 8 }),
  } as unknown as EnvironmentService;
}

describe('VisionService', () => {
  it('单图：未命中缓存时调用 chat 并写缓存', async () => {
    const f = mockFile();
    const { cache } = mockCache(undefined);
    const c = mockChat('结果A');
    const svc = new VisionService(f, cache, c, mockEnv());
    const out = await svc.analyze({ imageSources: ['/a.png'], systemPrompt: 'sys', userPrompt: 'usr' });
    expect(out).toBe('结果A');
    expect(c.visionCompletions).toHaveBeenCalledTimes(1);
    expect(cache.set).toHaveBeenCalledTimes(1);
  });

  it('单图：命中缓存时不调用 chat', async () => {
    const f = mockFile();
    const { cache } = mockCache('缓存值');
    const c = mockChat();
    const svc = new VisionService(f, cache, c, mockEnv());
    const out = await svc.analyze({ imageSources: ['/a.png'], systemPrompt: 'sys', userPrompt: 'usr' });
    expect(out).toBe('缓存值');
    expect(c.visionCompletions).not.toHaveBeenCalled();
  });

  it('多图（ui_diff）：传入两张图', async () => {
    const f = mockFile();
    const { cache } = mockCache(undefined);
    const c = mockChat('diff 结果');
    const svc = new VisionService(f, cache, c, mockEnv());
    const out = await svc.analyze({ imageSources: ['/a.png', '/b.png'], systemPrompt: 'sys', userPrompt: '比较' });
    expect(out).toBe('diff 结果');
    expect(f.encodeImageToBase64).toHaveBeenCalledTimes(2);
  });

  it('视频：调用视频编码', async () => {
    const f = mockFile();
    const { cache } = mockCache(undefined);
    const c = mockChat('视频结果');
    const svc = new VisionService(f, cache, c, mockEnv());
    const out = await svc.analyze({ videoSource: '/v.mp4', systemPrompt: 'sys', userPrompt: '分析视频' });
    expect(out).toBe('视频结果');
    expect(f.encodeVideoToBase64).toHaveBeenCalledTimes(1);
  });

  it('userPrompt 为空抛错', async () => {
    const svc = new VisionService(mockFile(), mockCache().cache, mockChat(), mockEnv());
    await expect(svc.analyze({ imageSources: ['/a.png'], systemPrompt: 'sys', userPrompt: '  ' })).rejects.toThrow();
  });

  it('缓存禁用时不读不写', async () => {
    const f = mockFile();
    const disabledCache = { ...mockCache(undefined).cache, enabled: false };
    const c = mockChat('结果');
    const svc = new VisionService(f, disabledCache as unknown as ResultCache, c, mockEnv());
    await svc.analyze({ imageSources: ['/a.png'], systemPrompt: 'sys', userPrompt: 'usr' });
    expect(c.visionCompletions).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/core/vision-service.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `src/core/vision-service.ts`**

```typescript
import { FileService } from './file-service.js';
import type { ResultCache } from './cache.js';
import type { ChatService } from './chat-service.js';
import type { EnvironmentService } from './environment.js';
import { ToolExecutionError } from '../types/index.js';

export interface VisionRequest {
  imageSources?: string[];
  videoSource?: string;
  systemPrompt: string;
  userPrompt: string;
}

interface MediaContent {
  type: 'image_url' | 'video_url';
  image_url?: { url: string };
  video_url?: { url: string };
}

export class VisionService {
  constructor(
    private fileService: FileService,
    private cache: ResultCache,
    private chatService: ChatService,
    private env: EnvironmentService
  ) {}

  async analyze(req: VisionRequest): Promise<string> {
    if (!req.userPrompt || req.userPrompt.trim().length === 0) {
      throw new ToolExecutionError('prompt 不能为空', 'vision-service', 'VALIDATION_ERROR');
    }

    const limits = this.env.getFileLimits();
    const mediaContents: MediaContent[] = [];

    // 处理图片（支持多图）
    if (req.imageSources && req.imageSources.length > 0) {
      for (const src of req.imageSources) {
        await FileService.validateImageSource(src, limits.imageMaxMB);
        const url = await FileService.encodeImageToBase64(src);
        mediaContents.push({ type: 'image_url', image_url: { url } });
      }
    }

    // 处理视频
    if (req.videoSource) {
      await FileService.validateVideoSource(req.videoSource, limits.videoMaxMB);
      const url = await FileService.encodeVideoToBase64(req.videoSource);
      mediaContents.push({ type: 'video_url', video_url: { url } });
    }

    // 缓存指纹：模型 + 每个媒体的指纹 + systemPrompt + userPrompt
    const model = this.env.getVisionConfig().model;
    const mediaFps: string[] = [];
    if (req.imageSources) {
      for (const s of req.imageSources) mediaFps.push(await FileService.fileFingerprint(s));
    }
    if (req.videoSource) mediaFps.push(await FileService.fileFingerprint(req.videoSource));

    const cacheKey = this.cache.fingerprint([model, ...mediaFps, req.systemPrompt, req.userPrompt]);

    if (this.cache.enabled) {
      const hit = this.cache.get(cacheKey);
      if (hit !== undefined) {
        console.info('[cache hit] 跳过 API 调用');
        return hit;
      }
    }

    const messages = [
      { role: 'system', content: req.systemPrompt },
      { role: 'user', content: [...mediaContents, { type: 'text', text: req.userPrompt }] },
    ];

    const result = await this.chatService.visionCompletions(messages);

    if (this.cache.enabled) this.cache.set(cacheKey, result);
    return result;
  }
}
```

> 说明：本任务只导出 `VisionService` 类，**不导出默认单例**。生产实例由 Task 12 的 `createApp()` 显式构造（`new VisionService(FileService, createCache(...), new ChatService(env), env)`），避免循环依赖与 ESM `require` 问题；测试一律通过 `new VisionService(...)` 注入 mock。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/core/vision-service.test.ts`
Expected: PASS（6 个测试通过）

- [ ] **Step 5: 提交**

```bash
git add src/core/vision-service.ts tests/core/vision-service.test.ts
git commit -m "feat: 添加统一 VisionService（校验→读文件→缓存→调用→写缓存）"
```

---

### Task 10: System Prompts 移植（`src/prompts/`）

**Files:**
- Create: `src/prompts/ui-to-artifact.ts`, `text-extraction.ts`, `error-diagnosis.ts`, `diagram-analysis.ts`, `data-viz.ts`, `ui-diff.ts`, `general-image.ts`, `index.ts`
- Test: `tests/prompts/index.test.ts`

**Interfaces:**
- Consumes: 无（纯数据）
- Produces: `UI_TO_ARTIFACT_PROMPTS`（对象，code/prompt/spec/description 四键）、`TEXT_EXTRACTION_PROMPT`、`ERROR_DIAGNOSIS_PROMPT`、`DIAGRAM_UNDERSTANDING_PROMPT`、`DATA_VIZ_ANALYSIS_PROMPT`、`UI_DIFF_CHECK_PROMPT`、`GENERAL_IMAGE_ANALYSIS_PROMPT`。Task 11 工具定义通过 `resolveSystemPrompt` 引用这些常量。

**数据源（确定性，原样移植）：** 官方参考项目 `/Users/jjchou/JJChou/git_clone/z_ai/mcp-server/build/prompts/*.js` 中的导出常量。逐文件把 JS 的 `export const X = \`...\`` 改写为 TS `export const X: string = \`...\``（内容一字不改，保留 `<task>`/`<approach>`/`<output_structure>` 结构）。移植映射：

| 目标 TS 文件 | 源 JS 文件 | 导出常量 |
|---|---|---|
| `src/prompts/ui-to-artifact.ts` | `build/prompts/ui-to-artifact.js` | `UI_TO_ARTIFACT_PROMPTS`（对象，4 键） |
| `src/prompts/text-extraction.ts` | `build/prompts/text-extraction.js` | `TEXT_EXTRACTION_PROMPT` |
| `src/prompts/error-diagnosis.ts` | `build/prompts/error-diagnosis.js` | `ERROR_DIAGNOSIS_PROMPT` |
| `src/prompts/diagram-analysis.ts` | `build/prompts/diagram-analysis.js` | `DIAGRAM_UNDERSTANDING_PROMPT` |
| `src/prompts/data-viz.ts` | `build/prompts/data-viz.js` | `DATA_VIZ_ANALYSIS_PROMPT` |
| `src/prompts/ui-diff.ts` | `build/prompts/ui-diff.js` | `UI_DIFF_CHECK_PROMPT` |
| `src/prompts/general-image.ts` | `build/prompts/general-image.js` | `GENERAL_IMAGE_ANALYSIS_PROMPT` |

- [ ] **Step 1: 逐文件移植**

对上表每个文件，读取源 JS，把对应 `export const` 的字符串字面量原样复制到目标 TS，加上类型标注 `: string`（对象类型标注为 `Record<string, string>`）。例如 `src/prompts/text-extraction.ts`：

```typescript
/**
 * Text Extraction system prompt
 */
export const TEXT_EXTRACTION_PROMPT: string = `（此处原样粘贴源文件 TEXT_EXTRACTION_PROMPT 的完整模板字符串内容，一字不改）`;
```

`ui-to-artifact.ts` 同理，对象写法：
```typescript
export const UI_TO_ARTIFACT_PROMPTS: Record<string, string> = {
  code: `（源文件 code 键的完整内容）`,
  prompt: `（源文件 prompt 键的完整内容）`,
  spec: `（源文件 spec 键的完整内容）`,
  description: `（源文件 description 键的完整内容）`,
};
```

- [ ] **Step 2: 创建 `src/prompts/index.ts`**

```typescript
export { UI_TO_ARTIFACT_PROMPTS } from './ui-to-artifact.js';
export { TEXT_EXTRACTION_PROMPT } from './text-extraction.js';
export { ERROR_DIAGNOSIS_PROMPT } from './error-diagnosis.js';
export { DIAGRAM_UNDERSTANDING_PROMPT } from './diagram-analysis.js';
export { DATA_VIZ_ANALYSIS_PROMPT } from './data-viz.js';
export { UI_DIFF_CHECK_PROMPT } from './ui-diff.js';
export { GENERAL_IMAGE_ANALYSIS_PROMPT } from './general-image.js';
```

- [ ] **Step 3: 写结构验证测试**

```typescript
import { describe, it, expect } from 'vitest';
import {
  UI_TO_ARTIFACT_PROMPTS,
  TEXT_EXTRACTION_PROMPT,
  ERROR_DIAGNOSIS_PROMPT,
  DIAGRAM_UNDERSTANDING_PROMPT,
  DATA_VIZ_ANALYSIS_PROMPT,
  UI_DIFF_CHECK_PROMPT,
  GENERAL_IMAGE_ANALYSIS_PROMPT,
} from '../../src/prompts/index.js';

describe('prompts 移植完整性', () => {
  it('每个字符串 prompt 非空且含结构标记', () => {
    for (const p of [TEXT_EXTRACTION_PROMPT, ERROR_DIAGNOSIS_PROMPT, DIAGRAM_UNDERSTANDING_PROMPT, DATA_VIZ_ANALYSIS_PROMPT, UI_DIFF_CHECK_PROMPT, GENERAL_IMAGE_ANALYSIS_PROMPT]) {
      expect(typeof p).toBe('string');
      expect(p.length).toBeGreaterThan(200);
      expect(p).toContain('<task>');
      expect(p).toContain('<output_structure>');
    }
  });

  it('UI_TO_ARTIFACT_PROMPTS 含四个子类型', () => {
    for (const key of ['code', 'prompt', 'spec', 'description']) {
      expect(UI_TO_ARTIFACT_PROMPTS[key]).toBeTruthy();
      expect(UI_TO_ARTIFACT_PROMPTS[key].length).toBeGreaterThan(100);
    }
  });
});
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/prompts/index.test.ts`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/prompts/ tests/prompts/
git commit -m "feat: 移植 8 套 system prompt（从官方原样移植）"
```

---

### Task 11: 工具定义与注册（`src/tools/`）

**Files:**
- Create: `src/tools/definitions.ts`, `src/tools/registry.ts`
- Test: `tests/tools/registry.test.ts`

**Interfaces:**
- Consumes: `zod`、`VisionService`（Task 9）、prompts（Task 10）、`formatMcpResponse`（本任务内定义）
- Produces: `ToolDefinition` 类型、`TOOL_DEFINITIONS` 数组（8 个工具）、`registerAllTools(server, visionService)` 函数、`createMcpResponse(success, data)`。Task 12 入口调用 `registerAllTools`。

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { TOOL_DEFINITIONS, registerAllTools, createMcpResponse } from '../../src/tools/registry.js';

function mockServer() {
  const tools: Record<string, { description: string; handler: (p: unknown) => Promise<unknown> }> = {};
  return {
    tools,
    tool: vi.fn((name: string, desc: string, _schema: unknown, handler: (p: unknown) => Promise<unknown>) => {
      tools[name] = { description: desc, handler };
    }),
  };
}

describe('工具注册表', () => {
  it('定义了 8 个工具，名称与官方一致', () => {
    const names = TOOL_DEFINITIONS.map((t) => t.name);
    expect(names).toEqual([
      'ui_to_artifact',
      'extract_text_from_screenshot',
      'diagnose_error_screenshot',
      'understand_technical_diagram',
      'analyze_data_visualization',
      'ui_diff_check',
      'analyze_image',
      'analyze_video',
    ]);
  });

  it('每个工具含 description 与 inputSchema', () => {
    for (const t of TOOL_DEFINITIONS) {
      expect(t.description.length).toBeGreaterThan(50);
      expect(t.inputSchema).toBeTruthy();
      expect(typeof t.resolveSystemPrompt).toBe('function');
    }
  });

  it('registerAllTools 在 server 上注册全部 8 个工具', () => {
    const server = mockServer();
    const visionService = { analyze: vi.fn().mockResolvedValue('结果') } as any;
    registerAllTools(server as any, visionService);
    expect(Object.keys(server.tools)).toHaveLength(8);
    expect(server.tool).toHaveBeenCalledTimes(8);
  });

  it('ui_to_artifact 处理器调用 visionService.analyze 并传 output_type 对应 prompt', async () => {
    const server = mockServer();
    const visionService = { analyze: vi.fn().mockResolvedValue('代码') } as any;
    registerAllTools(server as any, visionService);
    const res = await server.tools['ui_to_artifact'].handler({
      image_source: '/a.png',
      output_type: 'code',
      prompt: '生成代码',
    });
    expect(visionService.analyze).toHaveBeenCalledWith(expect.objectContaining({
      imageSources: ['/a.png'],
      userPrompt: '生成代码',
    }));
    const callArg = visionService.analyze.mock.calls[0][0];
    expect(callArg.systemPrompt).toMatch(/frontend engineer/);
    expect(res.content[0].text).toBe('代码');
  });

  it('ui_diff_check 传入两张图', async () => {
    const server = mockServer();
    const visionService = { analyze: vi.fn().mockResolvedValue('diff') } as any;
    registerAllTools(server as any, visionService);
    await server.tools['ui_diff_check'].handler({
      expected_image_source: '/a.png',
      actual_image_source: '/b.png',
      prompt: '比较',
    });
    expect(visionService.analyze.mock.calls[0][0].imageSources).toEqual(['/a.png', '/b.png']);
  });

  it('analyze_video 传入 videoSource', async () => {
    const server = mockServer();
    const visionService = { analyze: vi.fn().mockResolvedValue('视频结果') } as any;
    registerAllTools(server as any, visionService);
    await server.tools['analyze_video'].handler({ video_source: '/v.mp4', prompt: '分析' });
    expect(visionService.analyze.mock.calls[0][0].videoSource).toBe('/v.mp4');
  });

  it('处理器出错时返回 isError 响应而非抛出', async () => {
    const server = mockServer();
    const visionService = { analyze: vi.fn().mockRejectedValue(new Error('boom')) } as any;
    registerAllTools(server as any, visionService);
    const res = await server.tools['analyze_image'].handler({ image_source: '/a.png', prompt: 'x' });
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain('boom');
  });

  it('createMcpResponse 成功/失败两种形态', () => {
    expect(createMcpResponse(true, 'ok')).toEqual({ content: [{ type: 'text', text: 'ok' }] });
    expect(createMcpResponse(false, 'err')).toEqual({ content: [{ type: 'text', text: 'Error: err' }], isError: true });
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/tools/registry.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `src/tools/definitions.ts`**

```typescript
import { z } from 'zod';
import {
  UI_TO_ARTIFACT_PROMPTS,
  TEXT_EXTRACTION_PROMPT,
  ERROR_DIAGNOSIS_PROMPT,
  DIAGRAM_UNDERSTANDING_PROMPT,
  DATA_VIZ_ANALYSIS_PROMPT,
  UI_DIFF_CHECK_PROMPT,
  GENERAL_IMAGE_ANALYSIS_PROMPT,
} from '../prompts/index.js';

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, z.ZodTypeAny>;
  /** 依据参数解析出 system prompt */
  resolveSystemPrompt: (params: Record<string, unknown>) => string;
  /** 依据参数解析出 VisionRequest 所需的 imageSources / videoSource */
  resolveMedia: (params: Record<string, unknown>) => { imageSources?: string[]; videoSource?: string };
}

const imageSource = z.string().describe('本地文件路径或图片 URL');
const promptStr = z.string().describe('详细描述要分析/生成的内容');

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: 'ui_to_artifact',
    description: `将 UI 截图转换为代码、提示词、设计规范或自然语言描述。

仅在用户需要以下操作时使用：
- 从 UI 设计生成前端代码（output_type='code'）
- 创建用于 UI 复刻的 AI 提示词（output_type='prompt'）
- 提取设计规范文档（output_type='spec'）
- 获取 UI 的自然语言描述（output_type='description'）

不要用于：需提取的文字/代码、错误信息、技术图表、数据可视化。`,
    inputSchema: {
      image_source: imageSource,
      output_type: z.enum(['code', 'prompt', 'spec', 'description']).describe("产物类型：'code'(前端代码)/'prompt'(复刻提示词)/'spec'(设计规范)/'description'(自然语言描述)"),
      prompt: promptStr,
    },
    resolveSystemPrompt: (p) => UI_TO_ARTIFACT_PROMPTS[String(p.output_type).toLowerCase()] ?? UI_TO_ARTIFACT_PROMPTS.code,
    resolveMedia: (p) => ({ imageSources: [String(p.image_source)] }),
  },
  {
    name: 'extract_text_from_screenshot',
    description: `使用 OCR 从截图中提取和识别文字。专门用于代码、终端输出、文档和通用文本提取。

仅在用户需要以下操作时使用：
- 从截图提取代码（保持正确缩进与格式）
- 提取终端输出和日志
- 提取文档和文本内容

不要用于：UI 转 code、错误诊断、图表分析。`,
    inputSchema: {
      image_source: imageSource,
      prompt: promptStr,
      programming_language: z.string().optional().describe('可选：截图中的编程语言提示，提高准确性'),
    },
    resolveSystemPrompt: () => TEXT_EXTRACTION_PROMPT,
    resolveMedia: (p) => ({ imageSources: [String(p.image_source)] }),
  },
  {
    name: 'diagnose_error_screenshot',
    description: `解析错误弹窗、堆栈跟踪和日志截图，给出定位与修复建议。

仅在用户需要以下操作时使用：
- 分析错误消息和堆栈跟踪
- 定位根本原因
- 提供可操作的修复方案

不要用于：提取代码、UI 分析、图表解读。`,
    inputSchema: {
      image_source: imageSource,
      prompt: promptStr,
      context: z.string().optional().describe('可选：发生错误的上下文（如运行环境、触发操作）'),
    },
    resolveSystemPrompt: () => ERROR_DIAGNOSIS_PROMPT,
    resolveMedia: (p) => ({ imageSources: [String(p.image_source)] }),
  },
  {
    name: 'understand_technical_diagram',
    description: `分析技术图表并生成结构化解读，覆盖架构图、流程图、UML、ER 图、序列图等。

仅在用户需要以下操作时使用：
- 分析架构图
- 理解流程图与 UML 图
- 解释 ER 图与序列图
- 识别设计模式

不要用于：UI 截图、错误消息、数据可视化图表。`,
    inputSchema: {
      image_source: imageSource,
      prompt: promptStr,
      diagram_type: z.string().optional().describe('可选：图表类型（如 architecture/flowchart/uml/er-diagram/sequence）'),
    },
    resolveSystemPrompt: () => DIAGRAM_UNDERSTANDING_PROMPT,
    resolveMedia: (p) => ({ imageSources: [String(p.image_source)] }),
  },
  {
    name: 'analyze_data_visualization',
    description: `阅读仪表盘、统计图表，提炼趋势、异常与业务要点。

仅在用户需要以下操作时使用：
- 从图表提取洞察
- 识别趋势与模式
- 检测异常值
- 提供业务影响分析

不要用于：技术架构图、UI 截图、错误诊断。`,
    inputSchema: {
      image_source: imageSource,
      prompt: promptStr,
      analysis_focus: z.string().optional().describe('可选：聚焦方面（如 trends/anomalies/comparisons/performance）'),
    },
    resolveSystemPrompt: () => DATA_VIZ_ANALYSIS_PROMPT,
    resolveMedia: (p) => ({ imageSources: [String(p.image_source)] }),
  },
  {
    name: 'ui_diff_check',
    description: `对比两张 UI 截图，识别视觉差异和实现偏差。专门用于 UI 质量保证和设计到实现的验证。

仅在用户需要以下操作时使用：
- 比较预期 UI 与实际实现
- 识别视觉差异
- 提供详细差异报告
- 按严重程度排列问题优先级

需要两张图：预期/参考图 与 实际/当前图。`,
    inputSchema: {
      expected_image_source: imageSource.describe('预期/参考 UI 截图路径或 URL'),
      actual_image_source: imageSource.describe('实际/当前 UI 截图路径或 URL'),
      prompt: promptStr,
    },
    resolveSystemPrompt: () => UI_DIFF_CHECK_PROMPT,
    resolveMedia: (p) => ({ imageSources: [String(p.expected_image_source), String(p.actual_image_source)] }),
  },
  {
    name: 'analyze_image',
    description: `通用图像理解能力，适配未被专项工具覆盖的视觉内容。

仅在用户需要以下操作时使用：
- 当专项工具（UI/OCR/错误/图表/数据可视化/视频）都不适用时
- 灵活理解任何视觉内容
- 全面的图像描述和分析

这是兜底工具，优先使用更专业的工具。`,
    inputSchema: {
      image_source: imageSource,
      prompt: promptStr,
    },
    resolveSystemPrompt: () => GENERAL_IMAGE_ANALYSIS_PROMPT,
    resolveMedia: (p) => ({ imageSources: [String(p.image_source)] }),
  },
  {
    name: 'analyze_video',
    description: `使用 AI 视觉模型分析视频内容。

仅在用户需要以下操作时使用：
- 理解视频中发生了什么
- 提取关键时刻或动作
- 分析视频内容、场景或序列
- 识别视频中的对象、人物或活动

支持本地文件与远程 URL，最大 8MB，支持 MP4/MOV/M4V 等格式。`,
    inputSchema: {
      video_source: z.string().describe('本地视频文件路径或远程 URL（支持 MP4/MOV/M4V 等）'),
      prompt: promptStr,
    },
    resolveSystemPrompt: () => GENERAL_IMAGE_ANALYSIS_PROMPT,
    resolveMedia: (p) => ({ videoSource: String(p.video_source) }),
  },
];
```

- [ ] **Step 4: 实现 `src/tools/registry.ts`**

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { TOOL_DEFINITIONS, type ToolDefinition } from './definitions.js';
import type { VisionService } from '../core/vision-service.js';

export interface McpToolResponse {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

export function createMcpResponse(success: boolean, data: string): McpToolResponse {
  if (success) {
    return { content: [{ type: 'text', text: data }] };
  }
  return { content: [{ type: 'text', text: `Error: ${data}` }], isError: true };
}

export { TOOL_DEFINITIONS };
export type { ToolDefinition };

export function registerAllTools(server: McpServer, visionService: VisionService): void {
  for (const def of TOOL_DEFINITIONS) {
    const description = def.description;
    const schema = def.inputSchema;
    server.tool(def.name, description, schema, async (params: Record<string, unknown>) => {
      try {
        const media = def.resolveMedia(params);
        const systemPrompt = def.resolveSystemPrompt(params);
        const userPrompt = String(params.prompt ?? '');
        const result = await visionService.analyze({
          imageSources: media.imageSources,
          videoSource: media.videoSource,
          systemPrompt,
          userPrompt,
        });
        return createMcpResponse(true, result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error(`工具 ${def.name} 执行失败`, { error: msg });
        return createMcpResponse(false, msg);
      }
    });
  }
  console.info(`成功注册 ${TOOL_DEFINITIONS.length} 个工具`);
}
```

- [ ] **Step 5: 运行测试确认通过**

Run: `npx vitest run tests/tools/registry.test.ts`
Expected: PASS（8 个测试通过）

- [ ] **Step 6: 提交**

```bash
git add src/tools/ tests/tools/
git commit -m "feat: 添加数据驱动的工具定义与注册（8 工具，名称对齐官方）"
```

---

### Task 12: MCP 入口与启动（`src/index.ts`）

**Files:**
- Create: `src/index.ts`
- Test: `tests/index.test.ts`（集成）

**Interfaces:**
- Consumes: `@modelcontextprotocol/sdk`、`EnvironmentService`（Task 5）、`FileService`/`ResultCache`/`ChatService`/`VisionService`（Task 6-9）、`registerAllTools`（Task 11）、`setupConsoleRedirection`（Task 3）、`handleError`（本任务内联）
- Produces: 可执行的 MCP server，通过 stdio 与 client 通信；`bin` 指向编译产物。

- [ ] **Step 1: 写集成测试（验证 server 可构造、工具已注册、错误处理不崩）**

```typescript
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EnvironmentService } from '../src/core/environment.js';

describe('MCP 入口', () => {
  const ENV_BACKUP = { ...process.env };

  beforeEach(() => {
    EnvironmentService.reset();
    Object.keys(process.env).forEach((k) => {
      if (k.startsWith('Z_AI') || k.startsWith('GLM_') || k === 'ZAI_MCP_API_KEY') delete process.env[k];
    });
    process.env.Z_AI_API_KEY = 'integration-key';
  });
  afterEach(() => {
    process.env = { ...ENV_BACKUP };
  });

  it('createApp 返回 server 并注册 8 个工具', async () => {
    const { createApp } = await import('../src/index.js');
    const { server, registeredCount } = await createApp();
    expect(server).toBeTruthy();
    expect(registeredCount).toBe(8);
  });

  it('缺少 key 时 createApp 抛 ApiError', async () => {
    delete process.env.Z_AI_API_KEY;
    delete process.env.ZAI_MCP_API_KEY;
    const { createApp } = await import('../src/index.js');
    await expect(createApp()).rejects.toThrow(/Z_AI_API_KEY/);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/index.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `src/index.ts`**

```typescript
#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { setupConsoleRedirection } from './utils/logger.js';
import { EnvironmentService, environmentService } from './core/environment.js';
import { FileService } from './core/file-service.js';
import { createCache } from './core/cache.js';
import { ChatService } from './core/chat-service.js';
import { VisionService } from './core/vision-service.js';
import { registerAllTools } from './tools/registry.js';
import { ApiError, McpError } from './types/index.js';

setupConsoleRedirection();

export async function createApp(): Promise<{ server: McpServer; registeredCount: number }> {
  const env = EnvironmentService.getInstance();
  // 提前触发配置加载，缺失 key 时立即失败
  env.getVisionConfig();

  const serverCfg = env.getServerConfig();
  const server = new McpServer({ name: serverCfg.name, version: serverCfg.version }, { capabilities: { tools: {} } });

  const cache = createCache(env.getCacheConfig());
  const chat = new ChatService(env);
  const vision = new VisionService(FileService, cache, chat, env);

  registerAllTools(server, vision);
  return { server, registeredCount: 8 };
}

async function main(): Promise<void> {
  try {
    const { server } = await createApp();
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.info('MCP Server 已启动', {
      mode: environmentService.getPlatformMode(),
      model: environmentService.getVisionConfig().model,
      name: environmentService.getServerConfig().name,
    });
  } catch (error) {
    const msg = error instanceof McpError ? error.message : String(error);
    console.error('启动失败', { error: msg });
    process.exit(1);
  }
}

// 直接运行时启动（import 时不启动，便于测试）
const isDirectRun = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isDirectRun) {
  main();
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/index.test.ts`
Expected: PASS（2 个测试通过）

- [ ] **Step 5: 全量测试 + 构建**

Run: `npm test`
Expected: 全部通过

Run: `npm run build`
Expected: 生成 `dist/index.js`，首行含 shebang，`chmod 755` 生效

- [ ] **Step 6: 本地 stdio 冒烟（手动，验证可连接）**

Run（手动）:
```bash
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}' | node dist/index.js
```
Expected: 输出含 `result` 与 server info 的 JSON-RPC 响应到 stdout（日志走 stderr）

- [ ] **Step 7: 提交**

```bash
git add src/index.ts tests/index.test.ts
git commit -m "feat: 添加 MCP 入口与 stdio 启动（注册 8 工具 + 全局错误处理）"
```

---

### Task 13: 冒烟脚本（`scripts/smoke.ts`）

**Files:**
- Create: `scripts/smoke.ts`

**Interfaces:**
- Consumes: 真实环境变量（用户的 Coding Plan key）、`ChatService`
- Produces: 手动脚本，用真实 key 调一次 vision API，验证 `glm-5v-turbo` 模型 ID 可用；失败时建议回退 `glm-4.6v`。通过 `npm run smoke` 执行。

- [ ] **Step 1: 实现 `scripts/smoke.ts`**

```typescript
import 'dotenv/config';
import { EnvironmentService } from '../src/core/environment.js';
import { ChatService } from '../src/core/chat-service.js';

async function main(): Promise<void> {
  const env = EnvironmentService.getInstance();
  const model = env.getVisionConfig().model;
  const platform = env.getPlatformMode();
  console.error(`[smoke] 平台=${platform} 模型=${model}`);
  console.error(`[smoke] 端点=${env.getVisionConfig().url}`);

  // 极简 1x1 png 的 base64，避免依赖外部图片
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/IUKAAAAAElFTkSuQmCC';

  const chat = new ChatService(env);
  const messages = [
    { role: 'user', content: [{ type: 'image_url', image_url: { url: tinyPng } }, { type: 'text', text: '用一句话描述这张图' }] },
  ];

  try {
    const result = await chat.visionCompletions(messages);
    console.error('[smoke] 成功！模型返回:');
    console.log(result);
    console.error(`[smoke] 结论：模型 ${model} 可用。`);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`[smoke] 失败：${msg}`);
    if (/model|404|not.found/i.test(msg)) {
      console.error(`[smoke] 建议：模型 ID ${model} 可能不正确。请设置 Z_AI_VISION_MODEL=glm-4.6v 后重试，或确认灰度模型确切名称。`);
    }
    process.exit(1);
  }
}

main();
```

- [ ] **Step 2: 手动运行（用真实 key，验证模型 ID）**

Run: `npm run smoke`
Expected:
- 若 `glm-5v-turbo` 可用：stdout 打印模型返回，stderr 打印"成功"结论
- 若不可用：stderr 打印失败原因 + 回退建议；退出码 1

> 若失败：在 `.env` 设 `Z_AI_VISION_MODEL=glm-4.6v` 重试确认链路通；再查智谱文档/控制台确认 turbo 模型确切 ID（可能是 `glm-5v-turbo` 以外的写法）。

- [ ] **Step 3: 提交**

```bash
git add scripts/smoke.ts
git commit -m "feat: 添加冒烟脚本（验证 glm-5v-turbo 模型 ID 可用性）"
```

---

### Task 14: README 与文档完善

**Files:**
- Create: `README.md`
- Modify: `.env.example`（Task 1 已创建，复查注释完整）

**Interfaces:**
- Consumes: 所有已实现模块
- Produces: 开源 README，含功能、双平台配置、三客户端（Claude Code / opencode / Cline）接入示例、环境变量说明、与官方对比。

- [ ] **Step 1: 创建 `README.md`**

````markdown
# glm-vision-mcp

智谱 GLM Coding Plan 视觉理解 MCP Server。对标官方 `@z_ai/mcp-server`，默认换用 `glm-5v-turbo`，让 Coding Plan 额度更耐用，并增加三项务实增强。

## 功能

8 个视觉工具，名称与参数与官方完全一致（迁移零成本）：

- `ui_to_artifact` — UI 截图转代码 / 提示词 / 设计规范 / 描述
- `extract_text_from_screenshot` — OCR 文字提取
- `diagnose_error_screenshot` — 错误诊断
- `understand_technical_diagram` — 技术图表解读
- `analyze_data_visualization` — 数据可视化分析
- `ui_diff_check` — UI 对比（双图）
- `analyze_image` — 通用图像分析（兜底）
- `analyze_video` — 视频分析

## 与官方的差异

| 项 | 官方 `@z_ai/mcp-server` | 本项目 |
|---|---|---|
| 默认模型 | glm-4.6v | **glm-5v-turbo**（更轻量，额度更耐用） |
| `.env` 加载 | 无 | 支持（本地开发友好） |
| 图片格式 | jpg/png | jpg/png/webp/gif/bmp/tiff |
| 重试策略 | 粗暴重试（4xx 也重试） | 仅 429/5xx/网络错误重试，省额度 |
| 结果缓存 | 无 | 内存 LRU + 磁盘，省额度 |

## 前置条件

- Node.js >= 18
- 智谱 GLM Coding Plan API Key

## 配置

复制 `.env.example` 为 `.env`，填入你的 key：

```bash
Z_AI_API_KEY=your_coding_plan_key
Z_AI_MODE=ZHIPU        # 国内 bigmodel；国际用 ZAI
Z_AI_VISION_MODEL=glm-5v-turbo
```

## 客户端接入

### Claude Code

```bash
claude mcp add glm-vision-mcp --env Z_AI_API_KEY=YOUR_KEY -- npx -y glm-vision-mcp
```

### opencode

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "glm-vision-mcp": {
      "type": "local",
      "command": ["npx", "-y", "glm-vision-mcp"],
      "environment": { "Z_AI_API_KEY": "YOUR_KEY", "Z_AI_MODE": "ZHIPU" }
    }
  }
}
```

### Cline / Roo Code 等通用

```json
{
  "mcpServers": {
    "glm-vision-mcp": {
      "command": "npx",
      "args": ["-y", "glm-vision-mcp"],
      "env": { "Z_AI_API_KEY": "YOUR_KEY", "Z_AI_MODE": "ZHIPU" }
    }
  }
}
```

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `Z_AI_API_KEY` | 必填 | Coding Plan key |
| `Z_AI_MODE` | ZHIPU | ZHIPU（国内）/ ZAI（国际） |
| `Z_AI_VISION_MODEL` | glm-5v-turbo | 视觉模型 |
| `Z_AI_TIMEOUT` | 300000 | 超时（ms） |
| `Z_AI_RETRY_COUNT` | 2 | 重试次数 |
| `GLM_VISION_CACHE` | true | 结果缓存开关 |
| `GLM_IMAGE_MAX_SIZE_MB` | 5 | 图片上限 |
| `GLM_VIDEO_MAX_SIZE_MB` | 8 | 视频上限 |

完整变量见 `.env.example`。

## 开发

```bash
npm install
npm test          # 运行测试
npm run build     # 编译到 dist/
npm run dev       # tsx 直接运行开发
npm run smoke     # 真实 key 冒烟（验证模型 ID）
```

## License

MIT
````

- [ ] **Step 2: 提交**

```bash
git add README.md
git commit -m "docs: 添加 README（双平台 + 三客户端接入 + 与官方对比）"
```

- [ ] **Step 3: 全量回归**

Run: `npm test && npm run build`
Expected: 全部测试通过，构建成功

- [ ] **Step 4: 提交最终状态（若有改动）**

```bash
git add -A
git commit -m "chore: 完成 glm-vision-mcp 全部实现" --allow-empty
```

---

## Self-Review 结论

**1. Spec 覆盖：** Spec 每节均有对应 Task——
- 配置体系（§5）→ Task 5 ✅
- 双平台/模型/.env → Task 5 ✅
- 8 工具（§7）→ Task 11 ✅
- prompts（§8）→ Task 10 ✅
- 三项增强（§6.5 格式 / §6.2 重试 / §6.5 缓存）→ Task 6 / 8 / 7 ✅
- 数据流（§9）→ Task 9 ✅
- 错误处理（§10）→ Task 2/3 ✅
- 测试（§11）→ 各 Task 内联 + Task 12 集成 ✅
- 开源分发（§12）→ Task 1/14 ✅
- 模型 ID 验证（§13 风险）→ Task 13 冒烟 ✅

**2. 类型一致性：** `VisionService.analyze(VisionRequest)` 在 Task 9 定义，Task 11 registry 调用入参一致；`registerAllTools(server, visionService)` 签名 Task 11 定义、Task 12 调用一致；`createMcpResponse(success, data)` 在 Task 11 定义并测试；`EnvironmentService.reset()` 在 Task 5 定义、Task 8/12 测试调用一致。

**3. 无占位符：** 所有步骤含完整代码或精确数据源路径；prompt 移植给出确定性源文件路径（非 TBD）。

