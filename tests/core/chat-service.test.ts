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
    process.env.Z_AI_API_KEY = 'test-abc';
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
    const expectation = expect(svc.visionCompletions([{ role: 'user', content: 'hi' }])).rejects.toBeInstanceOf(ApiError);
    await vi.runAllTimersAsync();
    await expectation;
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
    const expectation = expect(svc.visionCompletions([{ role: 'user', content: 'hi' }])).rejects.toBeInstanceOf(ApiError);
    await vi.runAllTimersAsync();
    await expectation;
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it('请求体包含 model/thinking/stream:false，header 含 Bearer', async () => {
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
    expect((call[1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer test-abc' });
  });
});
