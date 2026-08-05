const SENSITIVE_KEYS = ['password', 'token', 'secret', 'key', 'auth'];

export function sanitizeData<T>(data: T): T {
  if (typeof data !== 'object' || data === null) {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeData(item)) as unknown as T;
  }
  const sanitized: Record<string, unknown> = { ...(data as Record<string, unknown>) };
  for (const k of Object.keys(sanitized)) {
    if (SENSITIVE_KEYS.some((s) => k.toLowerCase().includes(s))) {
      sanitized[k] = '[REDACTED]';
    } else if (typeof sanitized[k] === 'object' && sanitized[k] !== null) {
      sanitized[k] = sanitizeData(sanitized[k]);
    }
  }
  return sanitized as T;
}

function writeToStderr(msg: string): void {
  process.stderr.write(msg + '\n');
}

export function setupConsoleRedirection(): void {
  console.log = (...args: unknown[]) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  console.info = (...args: unknown[]) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  console.warn = (...args: unknown[]) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  console.debug = (...args: unknown[]) => writeToStderr(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  // error 保持写 stderr
}
