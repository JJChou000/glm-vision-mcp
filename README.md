# glm-vision-mcp

[![Node Version](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org)
[![License](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)
[![npm](https://img.shields.io/badge/npm-glm--vision--mcp-orange)](https://www.npmjs.com/package/glm-vision-mcp)

A Model Context Protocol (MCP) server for Zhipu GLM Coding Plan vision capabilities. Drop-in replacement for the official `@z_ai/mcp-server` — same 8 tools, same parameter names, zero migration effort — with sensible defaults and pragmatic enhancements that stretch your Coding Plan quota further.

## TL;DR

```bash
# Claude Code
claude mcp add glm-vision-mcp \
  --env Z_AI_API_KEY=YOUR_KEY \
  -- npx -y glm-vision-mcp
```

Default model is **glm-5v-turbo** (lighter, faster, more calls per quota cycle). All 8 vision tools are registered with the exact same names and parameters as the official server — your agent prompts work without changes.

## Why This Exists

| | Official `@z_ai/mcp-server` | glm-vision-mcp |
|---|---|---|
| **Default model** | glm-4.6v | **glm-5v-turbo** |
| **`.env` support** | No | Yes (local development) |
| **Image formats** | jpg, png | jpg, png, webp, gif, bmp, tiff |
| **Retry strategy** | Blind retry on all errors | Only retries 429 / 5xx / network errors |
| **Result caching** | None | In-memory LRU + optional disk cache |
| **Key fallback** | `ZAI_API_KEY` → `Z_AI_API_KEY` | `ZAI_MCP_API_KEY` → `Z_AI_API_KEY` → `ANTHROPIC_AUTH_TOKEN` |

## Tools

All 8 tools match the official server exactly (same names, same parameter schemas):

| Tool | Description |
|---|---|
| `ui_to_artifact` | Convert UI screenshots into code, prompts, specs, or descriptions |
| `extract_text_from_screenshot` | OCR text extraction with formatting preservation |
| `diagnose_error_screenshot` | Diagnose error messages, stack traces, and exception screenshots |
| `understand_technical_diagram` | Analyze architecture diagrams, flowcharts, UML, ER diagrams |
| `analyze_data_visualization` | Extract insights, trends, and anomalies from charts and dashboards |
| `ui_diff_check` | Compare two UI screenshots for visual regressions |
| `analyze_image` | General-purpose image understanding (fallback) |
| `analyze_video` | Video content analysis (MP4, MOV, M4V, up to 8MB) |

## Prerequisites

- Node.js >= 18
- [Zhipu GLM Coding Plan](https://bigmodel.cn/coding-plan) API key

## Quick Start

### 1. Copy `.env.example` to `.env` and set your key

```bash
Z_AI_API_KEY=your_coding_plan_key
Z_AI_MODE=ZHIPU          # ZHIPU (China) or ZAI (International)
Z_AI_VISION_MODEL=glm-5v-turbo
```

### 2. Install & Run

```bash
npm install glm-vision-mcp
# or run directly:
npx glm-vision-mcp
```

## Client Configuration

### Claude Code

```bash
claude mcp add glm-vision-mcp \
  --env Z_AI_API_KEY=YOUR_KEY \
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
      "environment": { "Z_AI_API_KEY": "YOUR_KEY", "Z_AI_MODE": "ZHIPU" }
    }
  }
}
```

### Cline / Roo Code / Generic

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

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `Z_AI_API_KEY` | **Required** | Coding Plan API key |
| `ZAI_MCP_API_KEY` | – | Fallback alias (auto-mapped to `Z_AI_API_KEY`) |
| `Z_AI_MODE` | `ZHIPU` | `ZHIPU` = bigmodel (China), `ZAI` = z.ai (International) |
| `Z_AI_VISION_MODEL` | `glm-5v-turbo` | Vision model ID |
| `Z_AI_VISION_MODEL_TEMPERATURE` | `0.8` | Sampling temperature |
| `Z_AI_VISION_MODEL_TOP_P` | `0.6` | Nucleus sampling |
| `Z_AI_VISION_MODEL_MAX_TOKENS` | `32768` | Max output tokens |
| `Z_AI_TIMEOUT` | `300000` | Request timeout (ms) |
| `Z_AI_RETRY_COUNT` | `2` | Max retries (only for retryable errors) |
| `GLM_VISION_CACHE` | `true` | Enable result caching |
| `GLM_VISION_CACHE_TTL` | `604800` | Cache TTL (seconds, default 7 days) |
| `GLM_VISION_CACHE_MAX` | `100` | Max cache entries (LRU) |
| `GLM_IMAGE_MAX_SIZE_MB` | `5` | Max image file size (MB) |
| `GLM_VIDEO_MAX_SIZE_MB` | `8` | Max video file size (MB) |

See `.env.example` for the complete list.

## Migration from `@z_ai/mcp-server`

1. Replace `@z_ai/mcp-server` with `glm-vision-mcp` in your MCP client config
2. (Optional) Set `Z_AI_VISION_MODEL=glm-4.6v` if you want the old model — but try `glm-5v-turbo` first

That's it. Tool names, parameter names, and response formats are identical.

## Development

```bash
git clone https://github.com/YOUR_USER/glm-vision-mcp.git
cd glm-vision-mcp
npm install
npm test              # Run tests (64 tests)
npm run build         # Compile to dist/
npm run dev           # Hot-reload with tsx
npm run smoke         # End-to-end test with real API key
```

## License

MIT
