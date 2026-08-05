# glm-vision-mcp 设计规格

**日期：** 2026-08-05
**状态：** 已批准，待实现
**项目定位：** 智谱 GLM Coding Plan 用户的视觉理解 MCP Server，开源，对标官方 `@z_ai/mcp-server` 并在其基础上做务实增强。

## 1. 背景与动机

官方 `@z_ai/mcp-server` 存在两个痛点：

1. **额度受限**：Coding Plan 每月 MCP 调用有限额，agent 频繁调用易触发 limited。官方默认 `glm-4.6v`，单次额度消耗较高。
2. **模型固定**：官方默认 `glm-4.6v`（虽可通过 `Z_AI_VISION_MODEL` 环境变量覆盖，但默认值落后）。用户希望用更轻量的 `glm-5v-turbo`（灰度模型，用户已获权限），在同等额度下支撑更多次调用。

本项目通过**默认换用 `glm-5v-turbo`** + **三项务实增强**，让 Coding Plan 额度更耐用、体验更好。开源后每个用户用自己的 key 与额度，互不影响。

## 2. 目标与非目标

**目标：**
- 功能与官方 8 个工具完全对齐（工具名、参数名一致），保证从官方无缝迁移。
- 双平台支持（智谱 bigmodel 国内 / z.ai 国际），通过环境变量切换。
- 默认模型 `glm-5v-turbo`，所有模型参数可配置。
- 支持 `.env` 加载配置（官方没有，本地开发友好）。
- 三项增强：①更多图片/视频格式 ②鲁棒重试（区分错误类型） ③本地结果缓存。
- 零原生依赖，保证 `npm install` 在任何环境成功。
- 完整测试覆盖，可开源发布到 npm。

**非目标：**
- 不做大文件自动压缩（依赖 sharp/ffmpeg，重且有损精度，得不偿失）。
- 不做流式输出（MCP 工具结果一次性返回，底层 stream 对 client 无感知，纯增复杂度）。
- 不绑定特定用户 key；开源通用，每人用自己的 Coding Plan key。
- 不走 API 按量扣费；仅支持 Coding Plan key 调用。

## 3. 技术栈

| 依赖 | 用途 | 版本约束 |
|---|---|---|
| `@modelcontextprotocol/sdk` | MCP 协议 | 与官方同版本线（`^1.26.0`） |
| `zod` | 参数校验 | `^3.23.8` |
| `dotenv` | 加载 .env | `^16.0.0` |
| `tsx` | 开发期 TS 直接运行（devDependency） | `^4.0.0` |
| `typescript` | 编译（devDependency） | `^5.9.0` |
| `vitest` | 测试（devDependency） | `^2.0.0` |

**运行环境：** Node.js >= 18（与官方一致）。**传输：** stdio。

## 4. 项目结构

```
glm-vision-mcp/
├── src/
│   ├── index.ts                  # 入口：注册工具 + stdio 启动
│   ├── core/
│   │   ├── environment.ts        # 配置：.env + env，双平台，单例
│   │   ├── chat-service.ts       # 智谱 vision API 调用（fetch + 鲁棒重试）
│   │   ├── vision-service.ts     # 统一视觉服务（替代官方 8 个重复 service 类）
│   │   ├── file-service.ts       # 文件读取/base64/校验/格式扩展
│   │   └── cache.ts              # 结果缓存（LRU + 可选磁盘）
│   ├── tools/
│   │   ├── registry.ts           # 工具注册表（数据驱动）
│   │   └── definitions.ts        # 8 个工具的 schema + 元数据
│   ├── prompts/                  # 8 套 system prompt（从官方移植 + 优化）
│   │   ├── index.ts
│   │   ├── ui-to-artifact.ts
│   │   ├── text-extraction.ts
│   │   ├── error-diagnosis.ts
│   │   ├── diagram-analysis.ts
│   │   ├── data-viz.ts
│   │   ├── ui-diff.ts
│   │   └── general-image.ts
│   ├── types/
│   │   └── index.ts              # 错误类型层
│   └── utils/
│       ├── logger.ts             # console 重定向 + 脱敏
│       └── validation.ts         # zod schema 构建器
├── tests/                        # 单元 + 集成测试
│   ├── core/
│   ├── tools/
│   └── helpers/
├── scripts/
│   └── smoke.ts                  # 手动冒烟脚本（真实 key 验证模型 ID）
├── .env.example                  # 配置模板（不含真实 key）
├── .gitignore
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── README.md
```

**关键设计决策：** 官方为每个工具写一个 `XxxService extends BaseImageAnalysisService`，8 个类高度重复。本项目用一个参数化的 `VisionService` + 数据驱动的工具注册表，行为完全一致但代码量减少约 40%。这是"忠实复刻 + 优雅简化"方案的核心。

## 5. 配置体系

复用官方环境变量名（迁移零成本），`.env` 优先级高于 shell env（本地开发友好）。

| 变量 | 默认值 | 说明 |
|---|---|---|
| `Z_AI_API_KEY` | 必填 | Coding Plan key（从 .env 或 env 读） |
| `ZAI_MCP_API_KEY` | – | 兼容别名（用户现有 .env 用此名，自动映射到 Z_AI_API_KEY） |
| `Z_AI_MODE` | `ZHIPU` | `ZHIPU`/`ZHIPU_AI`/`BIGMODEL` → bigmodel 国内；`ZAI`/`Z_AI`/`Z` → z.ai 国际 |
| `Z_AI_VISION_MODEL` | `glm-5v-turbo` | 默认换 turbo（实现阶段用冒烟脚本验证确切 ID） |
| `Z_AI_VISION_MODEL_TEMPERATURE` | `0.8` | 同官方 |
| `Z_AI_VISION_MODEL_TOP_P` | `0.6` | |
| `Z_AI_VISION_MODEL_MAX_TOKENS` | `32768` | |
| `Z_AI_TIMEOUT` | `300000` | 单次请求超时（毫秒） |
| `Z_AI_RETRY_COUNT` | `2` | 可重试错误的最大重试次数 |
| `GLM_VISION_CACHE` | `true` | 结果缓存开关 |
| `GLM_VISION_CACHE_DIR` | `~/.cache/glm-vision-mcp` | 磁盘缓存目录 |
| `GLM_VISION_CACHE_TTL` | `604800` | 缓存 TTL（秒，默认 7 天） |
| `GLM_VISION_CACHE_MAX` | `100` | 内存 LRU 最大条数 |
| `SERVER_NAME` | `glm-vision-mcp` | MCP server 名称 |
| `SERVER_VERSION` | `0.1.0` | |

**平台端点：**
- ZHIPU → `https://open.bigmodel.cn/api/paas/v4/`
- ZAI → `https://api.z.ai/api/paas/v4/`
- 调用路径：`{base}/chat/completions`

**API key 兜底逻辑：** 若 `Z_AI_API_KEY` 未设但存在 `ZAI_MCP_API_KEY`，自动映射（用户现有 .env 兼容）。同时保留官方的 `ANTHROPIC_AUTH_TOKEN` 兜底。

## 6. 核心组件

### 6.1 EnvironmentService（`core/environment.ts`）

单例。启动时用 `dotenv.config()` 加载 `.env`，再与 `process.env` 合并（`.env` 优先）。解析平台模式、构造 vision 配置对象、暴露 `getApiKey()` / `getVisionConfig()` / `getServerConfig()` / `getPlatformMode()` / `getCacheConfig()`。

### 6.2 ChatService（`core/chat-service.ts`）

封装智谱 vision API 调用。核心方法 `visionCompletions(messages)`：
- 构造请求体：`{ model, messages, thinking: {type:'enabled'}, stream: false, temperature, top_p, max_tokens }`
- `fetch` POST，`Authorization: Bearer {key}`，超时由 `AbortController` 控制
- **鲁棒重试**：仅对可重试错误重试（网络错误、`AbortError`、HTTP 429、5xx），指数退避；4xx（除 429）立即失败，不浪费额度
- 解析 `response.choices[0].message.content` 返回

### 6.3 VisionService（`core/vision-service.ts`）★统一服务

```ts
interface VisionRequest {
  imageSources?: string[];   // 单图或多图（ui_diff 传 2 张）
  videoSource?: string;
  systemPrompt: string;
  userPrompt: string;
}
class VisionService {
  async analyze(req: VisionRequest): Promise<string>
}
```
内部流程：校验 → fileService 读图/视频转 content → cache.get(指纹) → 未命中则 chatService.visionCompletions → cache.set → 返回。所有工具共用此服务。

### 6.4 FileService（`core/file-service.ts`）

- `isUrl(source)` / `validateImageSource(path, maxSize)` / `validateVideoSource(path, maxSize)`
- `encodeImageToBase64` / `encodeVideoToBase64`：URL 直接返回，本地文件读为 `data:{mime};base64,...`
- **格式扩展**：图片支持 jpg/jpeg/png/webp/gif/bmp/tiff；视频支持 mp4/mov/m4v/avi/mkv/webm/flv
- 上限可配置；超限抛 `ValidationError`，错误信息可操作（如"图片 X MB 超过上限 Y MB，请压缩或调高 GLM_IMAGE_MAX_SIZE_MB"）

### 6.5 Cache（`core/cache.ts`）★增强

- key = `sha256(model + mediaFingerprint + systemPrompt + userPrompt + outputMeta)`
- mediaFingerprint：URL 直接用 URL 字符串；本地文件用 `sha256(内容) + mtime + size`（内容变了自动失效）
- 内存 LRU（容量 `GLM_VISION_CACHE_MAX`，默认 100）+ 可选磁盘持久化（`GLM_VISION_CACHE_DIR`，JSON 文件，跨进程复用）
- TTL `GLM_VISION_CACHE_TTL`（默认 7 天）；命中时日志标注 `[cache hit]`
- `GLM_VISION_CACHE=false` 完全关闭

## 7. 工具注册表（数据驱动）

`tools/definitions.ts` 用数据描述 8 个工具，`tools/registry.ts` 统一注册。每个工具定义：`{ name, description, inputSchema(zod), resolveSystemPrompt(params), defaultUserPrompt? }`。

### 8 个工具（与官方完全对齐）

| 工具名 | 入参 | 说明 |
|---|---|---|
| `ui_to_artifact` | `image_source`, `output_type`(code/prompt/spec/description), `prompt` | UI 截图转代码/提示词/规范/描述 |
| `extract_text_from_screenshot` | `image_source`, `prompt`, `programming_language?` | OCR 文字提取 |
| `diagnose_error_screenshot` | `image_source`, `prompt`, `context?` | 错误诊断 |
| `understand_technical_diagram` | `image_source`, `prompt`, `diagram_type?` | 技术图表解读 |
| `analyze_data_visualization` | `image_source`, `prompt`, `analysis_focus?` | 数据可视化分析 |
| `ui_diff_check` | `expected_image_source`, `actual_image_source`, `prompt` | UI 对比（2 张图） |
| `analyze_image` | `image_source`, `prompt` | 通用图像分析（兜底） |
| `analyze_video` | `video_source`, `prompt` | 视频分析 |

工具名与参数名与官方一致，agent prompt 无需改动即可迁移。

## 8. System Prompts

从官方 `build/prompts/` 移植 8 套 prompt，保持其专业化结构（`<task>`/`<approach>`/`<output_structure>` 段落）。`ui_to_artifact` 的 4 个子类型（code/prompt/spec/description）保持为对象映射。优化点：补全官方缺失的 prompt 边界、统一语气。不擅自重写以避免回归。

## 9. 数据流

```
MCP client → stdio → server.tool(name, params)
  → zod 校验参数
  → VisionService.analyze()
      → fileService 校验 + 读图/视频/base64（支持新格式）
      → cache.get(指纹) ──命中──→ 直接返回
      │ 未命中 ↓
      → chatService.visionCompletions(messages)
          → fetch(bigmodel/z.ai, Bearer key, 超时控制)
          → 鲁棒重试（仅可重试错误）
      → cache.set(指纹, 结果)
      → 返回文本
  → formatMcpResponse → 回传 client
  异常 → 分层错误 → 友好错误文本（不打扰 client，不泄露 key）
```

## 10. 错误处理

- 错误类型层（`types/index.ts`）：`McpError`（基类）→ `ValidationError` / `ApiError`(含 statusCode) / `FileNotFoundError` / `ToolExecutionError`
- 日志输出前经 `sanitizeData` 脱敏（key/token/secret/auth 字段替换 `[REDACTED]`）
- 返回 client 的错误文本绝不包含 API key，只含可操作提示
- stdout 严防污染：`setupConsoleRedirection` 把 console 重定向到 stderr，保证 stdio 协议干净（沿用官方做法）

## 11. 测试策略

- **单元测试（vitest）：**
  - `file-service`：格式白名单、URL 判定、校验、base64 编码（用 fixtures 图片）
  - `cache`：命中/未命中、TTL 过期、LRU 淘汰、文件指纹失效、磁盘读写
  - `environment`：双平台切换、.env 优先级、key 兜底映射
  - `chat-service` 重试逻辑：mock fetch 模拟 429（重试）/401（立即失败）/网络错误（重试）/5xx（重试）
- **集成测试：** mock fetch 验证完整数据流、多图（ui_diff）、缓存命中路径、错误传播
- **不做真实 API 调用测试**（避免耗额度）
- **冒烟脚本** `scripts/smoke.ts`：用真实 key 手动跑一次，验证 `glm-5v-turbo` 模型 ID 是否可用

## 12. 开源分发

- `package.json`：`name: "glm-vision-mcp"`，`bin` 指向 `dist/index.js`，`engines.node: ">=18"`，`files: ["dist", "README.md"]`，`type: "module"`
- `.gitignore`：`.env`、`.cache`、`dist`、`node_modules`（已就位）
- `.env.example`：所有变量带注释模板（不含真实 key）
- `README.md`：双平台配置示例，覆盖 Claude Code / opencode / Cline 三种客户端（对齐官方文档结构）
- 脚本：`npm run dev`(tsx 直跑) / `npm run build`(tsc) / `npm test`(vitest) / `npm run smoke`

## 13. 风险与对策

| 风险 | 对策 |
|---|---|
| `glm-5v-turbo` 模型 ID 不确切成 API 报错 | 冒烟脚本验证；做成 `Z_AI_VISION_MODEL` 可配置，文档说明回退 `glm-4.6v` |
| 非 jpg/png 格式模型识别效果差 | 文档注明"格式支持取决于模型"；兜底工具 `analyze_image` 仍可用 |
| 缓存导致内容变更后返回旧结果 | 文件指纹含内容 sha256+mtime+size，内容变即失效；提供 `GLM_VISION_CACHE=false` 开关 |
| stdout 污染破坏 stdio 协议 | console 全量重定向到 stderr（沿用官方） |
| 用户误把真实 key 写进 .env.example | .env.example 只含占位符；.gitignore 强制忽略 .env |

## 14. 成功标准

- 8 个工具全部可用，参数与官方一致，从官方切换无需改 agent prompt。
- 双平台切换正确，key 兜底（ZAI_MCP_API_KEY → Z_AI_API_KEY）生效。
- 缓存命中时不再调用 API（日志可见 `[cache hit]`），额度节省可观测。
- 鲁棒重试：429/5xx 重试、401/400 立即失败，均有测试覆盖。
- 新增格式（webp 等）可正常提交（不报"不支持格式"）。
- 全部单元 + 集成测试通过；冒烟脚本用真实 key 跑通。
- `npm install` 零原生依赖，任意环境成功。
