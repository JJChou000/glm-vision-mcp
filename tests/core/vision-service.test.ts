import { describe, it, expect, vi } from 'vitest';
import { VisionService } from '../../src/core/vision-service.js';
import type { FileService } from '../../src/core/file-service.js';
import type { ResultCache } from '../../src/core/cache.js';
import type { ChatService } from '../../src/core/chat-service.js';
import type { EnvironmentService } from '../../src/core/environment.js';

function mockFile(): FileService {
  return {
    isUrl: vi.fn((s: string) => s.startsWith('http')),
    validateImageSource: vi.fn().mockResolvedValue(undefined),
    validateVideoSource: vi.fn().mockResolvedValue(undefined),
    encodeImageToBase64: vi.fn().mockResolvedValue('data:image/png;base64,AAA'),
    encodeVideoToBase64: vi.fn().mockResolvedValue('data:video/mp4;base64,BBB'),
    getImageMimeType: vi.fn().mockReturnValue('image/png'),
    getVideoMimeType: vi.fn().mockReturnValue('video/mp4'),
    fileFingerprint: vi.fn().mockResolvedValue('fp-1'),
  } as unknown as FileService;
}

function mockCache(hit?: string) {
  return {
    enabled: true,
    fingerprint: vi.fn((p: string[]) => p.join('|')),
    get: vi.fn(() => hit),
    set: vi.fn(() => undefined),
    has: vi.fn(() => hit !== undefined),
    clear: vi.fn(() => undefined),
  } as unknown as ResultCache;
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
    const cache = mockCache(undefined);
    const c = mockChat('结果A');
    const svc = new VisionService(f, cache, c, mockEnv());
    const out = await svc.analyze({ imageSources: ['/a.png'], systemPrompt: 'sys', userPrompt: 'usr' });
    expect(out).toBe('结果A');
    expect((c as any).visionCompletions).toHaveBeenCalledTimes(1);
    expect((cache as any).set).toHaveBeenCalledTimes(1);
  });

  it('单图：命中缓存时不调用 chat', async () => {
    const f = mockFile();
    const cache = mockCache('缓存值');
    const c = mockChat();
    const svc = new VisionService(f, cache, c, mockEnv());
    const out = await svc.analyze({ imageSources: ['/a.png'], systemPrompt: 'sys', userPrompt: 'usr' });
    expect(out).toBe('缓存值');
    expect((c as any).visionCompletions).not.toHaveBeenCalled();
  });

  it('多图（ui_diff）：传入两张图', async () => {
    const f = mockFile();
    const cache = mockCache(undefined);
    const c = mockChat('diff 结果');
    const svc = new VisionService(f, cache, c, mockEnv());
    const out = await svc.analyze({ imageSources: ['/a.png', '/b.png'], systemPrompt: 'sys', userPrompt: '比较' });
    expect(out).toBe('diff 结果');
    expect((f as any).encodeImageToBase64).toHaveBeenCalledTimes(2);
  });

  it('视频：调用视频编码', async () => {
    const f = mockFile();
    const cache = mockCache(undefined);
    const c = mockChat('视频结果');
    const svc = new VisionService(f, cache, c, mockEnv());
    const out = await svc.analyze({ videoSource: '/v.mp4', systemPrompt: 'sys', userPrompt: '分析视频' });
    expect(out).toBe('视频结果');
    expect((f as any).encodeVideoToBase64).toHaveBeenCalledTimes(1);
  });

  it('userPrompt 为空抛错', async () => {
    const svc = new VisionService(mockFile(), mockCache(undefined), mockChat(), mockEnv());
    await expect(svc.analyze({ imageSources: ['/a.png'], systemPrompt: 'sys', userPrompt: '  ' })).rejects.toThrow();
  });

  it('缓存禁用时不读不写', async () => {
    const f = mockFile();
    const disabledCache = { ...mockCache(undefined), enabled: false };
    const c = mockChat('结果');
    const svc = new VisionService(f, disabledCache as unknown as ResultCache, c, mockEnv());
    await svc.analyze({ imageSources: ['/a.png'], systemPrompt: 'sys', userPrompt: 'usr' });
    expect((c as any).visionCompletions).toHaveBeenCalledTimes(1);
  });
});
