import dotenv from 'dotenv';
import * as os from 'node:os';
import * as path from 'node:path';
import { ApiError } from '../types/index.js';

// .env 仅在模块加载时读取一次（override 让 .env 胜出 shell env）。
// 测试通过控制 process.env 实现隔离；load() 不再重复读取 .env。
dotenv.config({ override: true });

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

// 仅识别明确的占位符模板，避免误伤含 "api"/"key" 字样的真实 key
function looksLikePlaceholder(v?: string): boolean {
  if (!v) return true;
  const lower = v.toLowerCase();
  return (
    lower.includes('your_') ||
    lower.includes('your-') ||
    lower.includes('replace') ||
    lower.includes('<') ||
    /^[x\s]+$/.test(v)
  );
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

  static reset(): void {
    EnvironmentService.instance = null;
  }

  private load(): Record<string, string | undefined> {
    if (this.config) return this.config;
    const merged: Record<string, string | undefined> = { ...process.env };

    if (!merged.Z_AI_BASE_URL) {
      merged.Z_AI_BASE_URL = 'https://open.bigmodel.cn/api/coding/paas/v4/';
    }
    const mode = merged.PLATFORM_MODE || merged.Z_AI_MODE;
    if (mode) {
      const m = String(mode).toUpperCase();
      if (m === 'Z_AI' || m === 'ZAI' || m === 'Z') {
        merged.Z_AI_BASE_URL = 'https://api.z.ai/api/paas/v4/';
        merged.PLATFORM_MODE = 'ZAI';
      } else if (m === 'ZHIPU_API' || m === 'ZHIPUAPI' || m === 'API') {
        // API 按量扣费端点（非 Coding Plan 专用端点）
        merged.Z_AI_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4/';
        merged.PLATFORM_MODE = 'ZHIPU_API';
      } else if (m === 'ZHIPU_AI' || m === 'ZHIPUAI' || m === 'ZHIPU' || m === 'BIGMODEL') {
        merged.Z_AI_BASE_URL = 'https://open.bigmodel.cn/api/coding/paas/v4/';
        merged.PLATFORM_MODE = 'ZHIPU';
      }
    } else {
      merged.PLATFORM_MODE = 'ZHIPU';
    }

    // key 兜底：Z_AI_API_KEY ← ZAI_MCP_API_KEY ← ANTHROPIC_AUTH_TOKEN
    if (!merged.Z_AI_API_KEY && merged.ZAI_MCP_API_KEY) {
      merged.Z_AI_API_KEY = merged.ZAI_MCP_API_KEY;
    }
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
