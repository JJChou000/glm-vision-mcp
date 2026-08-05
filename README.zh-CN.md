# glm-vision-mcp

[![Node Version](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org)
[![License](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)
[![npm](https://img.shields.io/badge/npm-glm--vision--mcp-orange)](https://www.npmjs.com/package/glm-vision-mcp)

一个基于 MCP 协议的智谱 GLM Coding Plan 视觉理解服务器。对标官方 `@z_ai/mcp-server`——8 个工具、参数名完全一致，零迁移成本——默认换用更轻量的模型，并做了务实增强，让你的 Coding Plan 额度更耐用。

## TL;DR

```bash
# Claude Code
claude mcp add glm-vision-mcp \
  --env Z_AI_API_KEY=你的KEY \
  -- npx -y glm-vision-mcp
```

默认模型为 **glm-5v-turbo**（更轻量、更快、同等额度下可调用更多次）。8 个视觉工具的名称和参数与官方完全对齐，agent prompt 无需修改即可迁移。

## 为什么做这个项目

| 对比项 | 官方 `@z_ai/mcp-server` | glm-vision-mcp |
|---|---|---|
| **默认模型** | glm-4.6v | **glm-5v-turbo** |
| **`.env` 支持** | 无 | 支持（本地开发友好） |
| **图片格式** | jpg, png | jpg, png, webp, gif, bmp, tiff |
| **重试策略** | 所有错误盲目重试 | 仅对 429/5xx/网络错误重试 |
| **结果缓存** | 无 | 内存 LRU + 可选磁盘缓存 |

## 工具列表

8 个工具与官方完全一致（名称、参数 schema 相同）：

| 工具 | 用途 |
|---|---|
| `ui_to_artifact` | UI 截图 → 代码 / 提示词 / 设计规范 / 自然语言描述 |
| `extract_text_from_screenshot` | OCR 文字提取（保格式） |
| `diagnose_error_screenshot` | 错误诊断（堆栈、日志） |
| `understand_technical_diagram` | 架构图 / 流程图 / UML / ER 图解读 |
| `analyze_data_visualization` | 图表趋势、异常、业务洞察 |
| `ui_diff_check` | 两张 UI 截图视觉差异对比 |
| `analyze_image` | 通用图像理解（兜底工具） |
| `analyze_video` | 视频分析（MP4/MOV/M4V，≤8MB） |

## 前置条件

- Node.js >= 18
- [智谱 GLM Coding Plan](https://bigmodel.cn/coding-plan) API Key

## 快速开始

### 1. 复制 `.env.example` 为 `.env`，填入 key

```bash
Z_AI_API_KEY=你的coding_plan_key
Z_AI_MODE=ZHIPU          # ZHIPU（国内）或 ZAI（国际）
Z_AI_VISION_MODEL=glm-5v-turbo
```

### 2. 安装 & 运行

```bash
npm install glm-vision-mcp
# 或直接运行：
npx glm-vision-mcp
```

## 客户端接入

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

### Cline / Roo Code 等通用客户端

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

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `Z_AI_API_KEY` | **必填** | Coding Plan API Key |
| `ZAI_MCP_API_KEY` | – | 兜底别名（自动映射到 Z_AI_API_KEY） |
| `Z_AI_MODE` | `ZHIPU` | `ZHIPU` = 国内 bigmodel，`ZAI` = 国际 z.ai |
| `Z_AI_VISION_MODEL` | `glm-5v-turbo` | 视觉模型 ID |
| `Z_AI_VISION_MODEL_TEMPERATURE` | `0.8` | 采样温度 |
| `Z_AI_VISION_MODEL_TOP_P` | `0.6` | 核采样 |
| `Z_AI_VISION_MODEL_MAX_TOKENS` | `32768` | 最大输出 token 数 |
| `Z_AI_TIMEOUT` | `300000` | 请求超时（毫秒） |
| `Z_AI_RETRY_COUNT` | `2` | 最大重试次数（仅可重试错误） |
| `GLM_VISION_CACHE` | `true` | 结果缓存开关 |
| `GLM_VISION_CACHE_TTL` | `604800` | 缓存 TTL（秒，默认 7 天） |
| `GLM_VISION_CACHE_MAX` | `100` | 缓存最大条数（LRU） |
| `GLM_IMAGE_MAX_SIZE_MB` | `5` | 图片文件上限（MB） |
| `GLM_VIDEO_MAX_SIZE_MB` | `8` | 视频文件上限（MB） |

完整变量见 `.env.example`。

## 从官方 `@z_ai/mcp-server` 迁移

1. 把 MCP 客户端配置里的 `@z_ai/mcp-server` 换成 `glm-vision-mcp`
2. （可选）设 `Z_AI_VISION_MODEL=glm-4.6v` 继续用旧模型——但推荐先试 `glm-5v-turbo`

无需改 agent prompt：工具名、参数名、返回格式完全一致。

## 开发

```bash
git clone https://github.com/你的用户名/glm-vision-mcp.git
cd glm-vision-mcp
npm install
npm test              # 运行测试（64 个）
npm run build         # 编译到 dist/
npm run dev           # tsx 热重载开发
npm run smoke         # 真实 key 端到端冒烟测试
```

## License

MIT
