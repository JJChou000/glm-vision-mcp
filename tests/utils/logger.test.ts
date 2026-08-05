import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sanitizeData, setupConsoleRedirection } from '../../src/utils/logger.js';

describe('logger', () => {
  describe('sanitizeData', () => {
    it('对包含敏感词的 key 脱敏', () => {
      const out = sanitizeData({ api_key: 'sk-123', name: 'ok', TOKEN: 't', password: 'p' });
      expect(out).toEqual({ api_key: '[REDACTED]', name: 'ok', TOKEN: '[REDACTED]', password: '[REDACTED]' });
    });

    it('递归脱敏嵌套对象', () => {
      const out = sanitizeData({ outer: { secret: 'x', safe: 1 } });
      expect(out).toEqual({ outer: { secret: '[REDACTED]', safe: 1 } });
    });

    it('非对象原样返回', () => {
      expect(sanitizeData('hello')).toBe('hello');
      expect(sanitizeData(42)).toBe(42);
      expect(sanitizeData(null)).toBe(null);
    });

    it('数组逐元素递归', () => {
      const out = sanitizeData([{ auth: 'a' }, { ok: 1 }]);
      expect(out).toEqual([{ auth: '[REDACTED]' }, { ok: 1 }]);
    });
  });

  describe('setupConsoleRedirection', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it('console.info 写到 stderr 而非 stdout', () => {
      const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
      const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      setupConsoleRedirection();
      console.info('hello-info');
      expect(stderrSpy).toHaveBeenCalled();
      expect(stdoutSpy).not.toHaveBeenCalled();
    });
  });
});
