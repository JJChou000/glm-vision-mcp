import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EnvironmentService } from '../src/core/environment.js';

describe('MCP 入口', () => {
  const ENV_BACKUP = { ...process.env };

  beforeEach(() => {
    EnvironmentService.reset();
    Object.keys(process.env).forEach((k) => {
      if (k.startsWith('Z_AI') || k.startsWith('GLM_') || k === 'ZAI_MCP_API_KEY') delete process.env[k];
    });
    process.env.Z_AI_API_KEY = 'integration-abc';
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
