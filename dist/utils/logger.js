const SENSITIVE_KEYS = ['password', 'token', 'secret', 'key', 'auth'];
export function sanitizeData(data) {
    if (typeof data !== 'object' || data === null) {
        return data;
    }
    if (Array.isArray(data)) {
        return data.map((item) => sanitizeData(item));
    }
    const sanitized = { ...data };
    for (const k of Object.keys(sanitized)) {
        if (SENSITIVE_KEYS.some((s) => k.toLowerCase().includes(s))) {
            sanitized[k] = '[REDACTED]';
        }
        else if (typeof sanitized[k] === 'object' && sanitized[k] !== null) {
            sanitized[k] = sanitizeData(sanitized[k]);
        }
    }
    return sanitized;
}
function writeToStderr(msg) {
    process.stderr.write(msg + '\n');
}
export function setupConsoleRedirection() {
    console.log = (...args) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    console.info = (...args) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    console.warn = (...args) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    console.debug = (...args) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    // error 保持写 stderr
}
//# sourceMappingURL=logger.js.map