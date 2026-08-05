import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ResultCache, createCache } from '../../src/core/cache.js';
import type { CacheConfig } from '../../src/core/environment.js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'glm-cache-'));
}

let dir: string;
const baseConfig: CacheConfig = { enabled: true, dir: '', ttlSeconds: 604800, maxEntries: 3 };

beforeEach(() => {
  dir = tmpDir();
  baseConfig.dir = dir;
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('ResultCache', () => {
  it('enabled=false 时 get 永远返回 undefined，set 不写入', () => {
    const c = new ResultCache({ ...baseConfig, enabled: false });
    c.set('k', 'v');
    expect(c.get('k')).toBeUndefined();
    expect(c.enabled).toBe(false);
  });

  it('基本 get/set/has', () => {
    const c = new ResultCache({ ...baseConfig });
    expect(c.has('k')).toBe(false);
    c.set('k', 'value');
    expect(c.has('k')).toBe(true);
    expect(c.get('k')).toBe('value');
  });

  it('LRU 淘汰：超过 maxEntries 淘汰最旧', () => {
    const c = new ResultCache({ ...baseConfig, maxEntries: 2 });
    c.set('a', '1');
    c.set('b', '2');
    c.set('c', '3');
    expect(c.has('a')).toBe(false);
    expect(c.has('b')).toBe(true);
    expect(c.has('c')).toBe(true);
  });

  it('TTL 过期返回 undefined', () => {
    const c = new ResultCache({ ...baseConfig, ttlSeconds: 0 });
    c.set('k', 'v');
    expect(c.get('k')).toBeUndefined();
  });

  it('磁盘持久化：新实例能读回磁盘缓存', () => {
    const c1 = new ResultCache({ ...baseConfig });
    c1.set('disk-key', 'disk-val');
    const c2 = new ResultCache({ ...baseConfig });
    expect(c2.get('disk-key')).toBe('disk-val');
  });

  it('fingerprint 对相同输入稳定、不同输入不同', () => {
    const c = new ResultCache({ ...baseConfig });
    const a = c.fingerprint(['glm-5v-turbo', 'img1', 'prompt']);
    const b = c.fingerprint(['glm-5v-turbo', 'img1', 'prompt']);
    const d = c.fingerprint(['glm-5v-turbo', 'img2', 'prompt']);
    expect(a).toBe(b);
    expect(a).not.toBe(d);
    expect(a).toHaveLength(64);
  });

  it('clear 清空内存与磁盘', () => {
    const c = new ResultCache({ ...baseConfig });
    c.set('k', 'v');
    c.clear();
    expect(c.has('k')).toBe(false);
    expect(fs.readdirSync(dir).length).toBe(0);
  });

  it('createCache 工厂返回 ResultCache 实例', () => {
    expect(createCache(baseConfig)).toBeInstanceOf(ResultCache);
  });
});
