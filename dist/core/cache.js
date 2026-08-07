import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
export class ResultCache {
    mem = new Map();
    enabled;
    dir;
    ttlMs;
    maxEntries;
    constructor(config) {
        this.enabled = config.enabled;
        this.dir = config.dir;
        this.ttlMs = config.ttlSeconds * 1000;
        this.maxEntries = config.maxEntries;
        if (this.enabled) {
            fs.mkdirSync(this.dir, { recursive: true });
            this.loadFromDisk();
        }
    }
    fingerprint(parts) {
        return crypto.createHash('sha256').update(parts.join('\u0000')).digest('hex');
    }
    get(key) {
        if (!this.enabled)
            return undefined;
        const entry = this.mem.get(key);
        if (!entry)
            return undefined;
        if (Date.now() >= entry.expireAt) {
            this.mem.delete(key);
            this.deleteOnDisk(key);
            return undefined;
        }
        // LRU：访问即提到最新
        this.mem.delete(key);
        this.mem.set(key, entry);
        return entry.value;
    }
    set(key, value) {
        if (!this.enabled)
            return;
        const entry = { value, expireAt: Date.now() + this.ttlMs };
        if (this.mem.has(key))
            this.mem.delete(key);
        this.mem.set(key, entry);
        while (this.mem.size > this.maxEntries) {
            const oldest = this.mem.keys().next().value;
            if (oldest === undefined)
                break;
            this.mem.delete(oldest);
            this.deleteOnDisk(oldest);
        }
        this.writeToDisk(key, entry);
    }
    has(key) {
        return this.get(key) !== undefined;
    }
    clear() {
        this.mem.clear();
        if (this.enabled && fs.existsSync(this.dir)) {
            for (const f of fs.readdirSync(this.dir))
                fs.rmSync(path.join(this.dir, f), { force: true });
        }
    }
    diskPath(key) {
        return path.join(this.dir, `${key}.json`);
    }
    writeToDisk(key, entry) {
        try {
            fs.writeFileSync(this.diskPath(key), JSON.stringify(entry), 'utf8');
        }
        catch {
            // 磁盘写入失败不致命，内存缓存仍可用
        }
    }
    deleteOnDisk(key) {
        try {
            fs.rmSync(this.diskPath(key), { force: true });
        }
        catch {
            // 忽略
        }
    }
    loadFromDisk() {
        try {
            for (const f of fs.readdirSync(this.dir)) {
                if (!f.endsWith('.json'))
                    continue;
                const key = f.slice(0, -5);
                const raw = fs.readFileSync(path.join(this.dir, f), 'utf8');
                const entry = JSON.parse(raw);
                if (Date.now() >= entry.expireAt) {
                    fs.rmSync(path.join(this.dir, f), { force: true });
                    continue;
                }
                this.mem.set(key, entry);
            }
        }
        catch {
            // 读取失败忽略
        }
    }
}
export function createCache(config) {
    return new ResultCache(config);
}
//# sourceMappingURL=cache.js.map