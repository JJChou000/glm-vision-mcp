import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EnvironmentService } from '../../src/core/environment.js';

describe('EnvironmentService', () => {
  const ENV_BACKUP: NodeJS.ProcessEnv = { ...process.env };

  beforeEach(() => {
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
    process.env.ZAI_MCP_API_KEY = 'fallback-abc-123';
    const svc = EnvironmentService.getInstance();
    expect(svc.getApiKey()).toBe('fallback-abc-123');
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

  it('Z_AI_MODE=ZHIPU_API 使用按量扣费端点（不含 /coding/）', () => {
    process.env.Z_AI_API_KEY = 'k';
    process.env.Z_AI_MODE = 'ZHIPU_API';
    const svc = EnvironmentService.getInstance();
    const cfg = svc.getVisionConfig();
    expect(cfg.url).toBe('https://open.bigmodel.cn/api/paas/v4/chat/completions');
    expect(cfg.url).not.toContain('/coding/');
    expect(svc.getPlatformMode()).toBe('ZHIPU_API');
  });

  it('Z_AI_MODE=API 等价于 ZHIPU_API', () => {
    process.env.Z_AI_API_KEY = 'k';
    process.env.Z_AI_MODE = 'API';
    const cfg = EnvironmentService.getInstance().getVisionConfig();
    expect(cfg.url).toBe('https://open.bigmodel.cn/api/paas/v4/chat/completions');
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
