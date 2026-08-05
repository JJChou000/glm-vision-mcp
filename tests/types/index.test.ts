import { describe, it, expect } from 'vitest';
import { McpError, ValidationError, ApiError, FileNotFoundError, ToolExecutionError } from '../../src/types/index.js';

describe('错误类型层', () => {
  it('McpError 携带 code 与 context', () => {
    const err = new McpError('boom', 'SOME_CODE', { foo: 1 });
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe('boom');
    expect(err.code).toBe('SOME_CODE');
    expect(err.context).toEqual({ foo: 1 });
    expect(err.name).toBe('McpError');
  });

  it('ValidationError 默认 code 为 VALIDATION_ERROR 并携带 field', () => {
    const err = new ValidationError('bad input', { k: 'v' }, 'image_source');
    expect(err).toBeInstanceOf(McpError);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.field).toBe('image_source');
    expect(err.name).toBe('ValidationError');
  });

  it('ApiError 携带 statusCode 与 details', () => {
    const err = new ApiError('上游错误', { url: 'x' }, 429, { retry: true });
    expect(err).toBeInstanceOf(McpError);
    expect(err.code).toBe('API_ERROR');
    expect(err.statusCode).toBe(429);
    expect(err.details).toEqual({ retry: true });
    expect(err.name).toBe('ApiError');
  });

  it('FileNotFoundError 用路径构造并设置 FILE_NOT_FOUND', () => {
    const err = new FileNotFoundError('/a/b.png');
    expect(err.code).toBe('FILE_NOT_FOUND');
    expect(err.message).toContain('/a/b.png');
    expect(err.context).toEqual({ filePath: '/a/b.png' });
  });

  it('ToolExecutionError 携带 toolName 与 operation', () => {
    const err = new ToolExecutionError('失败', 'ui_to_artifact', 'EXECUTION_ERROR', { toolName: 'ui_to_artifact', operation: 'x' });
    expect(err.code).toBe('EXECUTION_ERROR');
    expect(err.name).toBe('ToolExecutionError');
    expect(err.context?.toolName).toBe('ui_to_artifact');
  });
});
