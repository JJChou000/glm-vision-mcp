<div align="right">

[English](README.md) · 中文

</div>

<h1 align="center">glm-vision-mcp</h1>

<p align="center">
  <strong>对标官方的智谱 GLM Coding&nbsp;Plan 视觉 MCP 服务器 — 工具名对齐、模型更新、视觉能力更强。</strong>
  <br />
  <em>glm-5v-turbo · 8 个视觉工具 · 三种端点模式 · 智能重试 · 本地缓存</em>
</p>

<p align="center">
  <a href="#快速开始"><img src="https://img.shields.io/badge/快速开始-4CAF50?style=for-the-badge" alt="Quick Start" /></a>
  <a href="#许可证"><img src="https://img.shields.io/badge/许可证-MIT-yellow?style=for-the-badge" alt="License" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Node.js-339933?style=flat&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/MCP-black?style=flat&logo=i18next&logoColor=white" alt="MCP" />
  <img src="https://img.shields.io/badge/Zod-3E67B1?style=flat&logo=zod&logoColor=white" alt="Zod" />
</p>

<p align="center">
  <a href="https://docs.anthropic.com/en/docs/claude-code"><img src="https://img.shields.io/badge/Claude_Code-D97757?style=flat&logo=claude&logoColor=white" alt="Claude Code" /></a>
  <a href="https://opencode.ai"><img src="https://img.shields.io/badge/OpenCode-000000?style=flat&logo=openai&logoColor=white" alt="OpenCode" /></a>
  <a href="https://github.com/features/copilot"><img src="https://img.shields.io/badge/GitHub_Copilot-000000?style=flat&logo=github&logoColor=white" alt="GitHub Copilot" /></a>
</p>

---

## 功能特性

| 功能 | 说明 |
|---|---|
| 8 个工具，名称一致 | 工具名、参数名与 `@z_ai/mcp-server` 完全相同 — 无需修改 agent prompt |
| 默认 glm-5v-turbo | 最新一代视觉模型，识别精度与推理能力更强 — 领先官方默认的 glm-4.6v |
| 智能重试 | 仅对 429 / 5xx / 网络错误退避重试；4xx 立即失败 — 不浪费额度 |
| 本地结果缓存 | 内存 LRU + 可选磁盘持久化；相同图片+prompt 直接返回缓存结果 |
| `.env` 支持 | `dotenv` 自动从 `.env` 加载 key — 本地开发无需通过环境变量传参 |
| 扩展格式 | 图片：jpg, png, webp, gif, bmp, tiff。视频：mp4, mov, m4v, avi, mkv, webm, flv |

## 快速开始

```bash
# 1. 复制并编辑 .env
cp .env.example .env
# 设置 Z_AI_API_KEY=你的coding_plan_key

# 2. 添加到你的 MCP 客户端
claude mcp add glm-vision-mcp \
  --env Z_AI_API_KEY=你的KEY \
  -- npx -y glm-vision-mcp
```

## 使用方法

服务器通过 stdio 暴露 8 个视觉工具。MCP 客户端会自动完成工具发现和调用。

### Claude Code

```bash
claude mcp add glm-vision-mcp \
  --env Z_AI_API_KEY=你的KEY \
  -- npx -y glm-vision-mcp
```

### OpenCode

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "glm-vision-mcp": {
      "type": "local",
      "command": ["npx", "-y", "glm-vision-mcp"],
      "environment": { "Z_AI_API_KEY": "你的KEY", "Z_AI_MODE": "ZHIPU" }
    }
  }
}
```

### Cline / Roo Code

```json
{
  "mcpServers": {
    "glm-vision-mcp": {
      "command": "npx",
      "args": ["-y", "glm-vision-mcp"],
      "env": { "Z_AI_API_KEY": "你的KEY", "Z_AI_MODE": "ZHIPU" }
    }
  }
}
```

## 架构

```mermaid
flowchart LR
    Client["MCP 客户端\n(Claude Code / OpenCode / Cline)"]
    Server["glm-vision-mcp\n(stdio 传输)"]
    Cache["结果缓存\n(LRU + 磁盘)"]
    Vision["VisionService\n(统一处理入口)"]
    Chat["ChatService\n(重试 + 退避)"]
    API["GLM 视觉 API\n(ZHIPU / ZAI)"]

    Client --> Server
    Server --> Cache
    Cache -->|"未命中"| Vision
    Cache -->|"命中"| Server
    Vision --> Chat
    Chat --> API
    API --> Vision
```

## 配置

| 变量 | 默认值 | 说明 |
|---|---|---|
| `Z_AI_API_KEY` | **必填** | 智谱 API Key（Coding Plan key 或按量扣费 key） |
| `ZAI_MCP_API_KEY` | — | 兜底别名（自动映射） |
| `Z_AI_MODE` | `ZHIPU` | 端点模式 — 见「计费模式」 |
| `Z_AI_VISION_MODEL` | `glm-5v-turbo` | 视觉模型 ID |
| `Z_AI_VISION_MODEL_TEMPERATURE` | `0.8` | 采样温度 |
| `Z_AI_VISION_MODEL_TOP_P` | `0.6` | 核采样 |
| `Z_AI_VISION_MODEL_MAX_TOKENS` | `32768` | 最大输出 token 数 |
| `Z_AI_TIMEOUT` | `300000` | 请求超时（毫秒） |
| `Z_AI_RETRY_COUNT` | `2` | 最大重试次数（仅可重试错误） |
| `GLM_VISION_CACHE` | `true` | 结果缓存开关 |
| `GLM_VISION_CACHE_TTL` | `604800` | 缓存 TTL（秒，默认 7 天） |
| `GLM_VISION_CACHE_MAX` | `100` | 最大 LRU 缓存条数 |
| `GLM_IMAGE_MAX_SIZE_MB` | `5` | 图片文件上限 |
| `GLM_VIDEO_MAX_SIZE_MB` | `8` | 视频文件上限 |

## 计费模式

通过 `Z_AI_MODE` 选择端点：

| `Z_AI_MODE` | 端点 | 计费方式 |
|---|---|---|
| `ZHIPU`（默认） | `https://open.bigmodel.cn/api/coding/paas/v4/` | GLM Coding Plan 订阅额度 |
| `ZHIPU_API` | `https://open.bigmodel.cn/api/paas/v4/chat/completions` | API 按量扣费 |
| `ZAI` | `https://api.z.ai/api/paas/v4/` | 国际 z.ai 平台 |

请使用与计费方式匹配的 key：`ZHIPU` 搭配 Coding Plan key，`ZHIPU_API` 搭配按量扣费 API key。

## 目录结构

```
src/
├── core/              # 环境配置、API 调用、视觉服务、文件服务、缓存
│   ├── environment.ts   # dotenv + 多端点模式 + key 兜底
│   ├── chat-service.ts  # GLM API 调用 + 智能重试
│   ├── vision-service.ts  # 统一视觉分析编排
│   ├── file-service.ts  # 校验、base64 编码、文件指纹
│   └── cache.ts         # LRU + 磁盘缓存
├── tools/
│   ├── definitions.ts   # 8 工具数据驱动定义
│   └── registry.ts      # 工具注册到 MCP 服务器
├── prompts/             # 8 套专业化 system prompt
├── types/               # 错误类型层级
└── utils/               # 日志、脱敏、校验
tests/
scripts/
  └── smoke.ts           # 真实 key 端到端验证
```

## 技术栈

| 层级 | 技术 |
|---|---|
| 运行时 | Node.js ≥ 18 |
| 语言 | TypeScript 5 |
| 协议 | `@modelcontextprotocol/sdk` |
| 校验 | Zod |
| 配置 | dotenv |
| 构建 | TypeScript 编译器 (`tsc`) |
| 开发 | tsx（热重载）、vitest（64 个测试） |

## 贡献

Fork → 创建分支 → 提交 → 发起 Pull Request。推送前运行 `npm test`。

## 许可证

基于 [MIT 许可证](LICENSE) 发布。
