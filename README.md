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

### Cline / Roo Code 等通用客户端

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
| `GLM_VISION_CACHE_TTL` | 604800 | 缓存 TTL（秒，默认 7 天） |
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
