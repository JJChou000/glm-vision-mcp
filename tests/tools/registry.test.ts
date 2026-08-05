import { describe, it, expect, vi } from 'vitest';
import { TOOL_DEFINITIONS, registerAllTools, createMcpResponse } from '../../src/tools/registry.js';

function mockServer() {
  const tools: Record<string, { description: string; handler: (p: unknown) => Promise<unknown> }> = {};
  return {
    tools,
    tool: vi.fn((name: string, desc: string, _schema: unknown, handler: (p: unknown) => Promise<unknown>) => {
      tools[name] = { description: desc, handler };
    }),
  };
}

describe('工具注册表', () => {
  it('定义了 8 个工具，名称与官方一致', () => {
    const names = TOOL_DEFINITIONS.map((t) => t.name);
    expect(names).toEqual([
      'ui_to_artifact',
      'extract_text_from_screenshot',
      'diagnose_error_screenshot',
      'understand_technical_diagram',
      'analyze_data_visualization',
      'ui_diff_check',
      'analyze_image',
      'analyze_video',
    ]);
  });

  it('每个工具含 description 与 inputSchema', () => {
    for (const t of TOOL_DEFINITIONS) {
      expect(t.description.length).toBeGreaterThan(50);
      expect(t.inputSchema).toBeTruthy();
      expect(typeof t.resolveSystemPrompt).toBe('function');
    }
  });

  it('registerAllTools 在 server 上注册全部 8 个工具', () => {
    const server = mockServer();
    const visionService = { analyze: vi.fn().mockResolvedValue('结果') } as any;
    registerAllTools(server as any, visionService);
    expect(Object.keys(server.tools)).toHaveLength(8);
    expect(server.tool).toHaveBeenCalledTimes(8);
  });

  it('ui_to_artifact 处理器调用 visionService.analyze 并传 output_type 对应 prompt', async () => {
    const server = mockServer();
    const visionService = { analyze: vi.fn().mockResolvedValue('代码') } as any;
    registerAllTools(server as any, visionService);
    const res = (await server.tools['ui_to_artifact'].handler({
      image_source: '/a.png',
      output_type: 'code',
      prompt: '生成代码',
    })) as any;
    expect(visionService.analyze).toHaveBeenCalledWith(
      expect.objectContaining({ imageSources: ['/a.png'], userPrompt: '生成代码' })
    );
    const callArg = visionService.analyze.mock.calls[0][0];
    expect(callArg.systemPrompt).toMatch(/frontend engineer/);
    expect(res.content[0].text).toBe('代码');
  });

  it('ui_diff_check 传入两张图', async () => {
    const server = mockServer();
    const visionService = { analyze: vi.fn().mockResolvedValue('diff') } as any;
    registerAllTools(server as any, visionService);
    await server.tools['ui_diff_check'].handler({
      expected_image_source: '/a.png',
      actual_image_source: '/b.png',
      prompt: '比较',
    });
    expect(visionService.analyze.mock.calls[0][0].imageSources).toEqual(['/a.png', '/b.png']);
  });

  it('analyze_video 传入 videoSource', async () => {
    const server = mockServer();
    const visionService = { analyze: vi.fn().mockResolvedValue('视频结果') } as any;
    registerAllTools(server as any, visionService);
    await server.tools['analyze_video'].handler({ video_source: '/v.mp4', prompt: '分析' });
    expect(visionService.analyze.mock.calls[0][0].videoSource).toBe('/v.mp4');
  });

  it('处理器出错时返回 isError 响应而非抛出', async () => {
    const server = mockServer();
    const visionService = { analyze: vi.fn().mockRejectedValue(new Error('boom')) } as any;
    registerAllTools(server as any, visionService);
    const res = (await server.tools['analyze_image'].handler({ image_source: '/a.png', prompt: 'x' })) as any;
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain('boom');
  });

  it('createMcpResponse 成功/失败两种形态', () => {
    expect(createMcpResponse(true, 'ok')).toEqual({ content: [{ type: 'text', text: 'ok' }] });
    expect(createMcpResponse(false, 'err')).toEqual({ content: [{ type: 'text', text: 'Error: err' }], isError: true });
  });
});
