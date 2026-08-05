export class McpError extends Error {
  code: string;
  context?: Record<string, unknown>;
  constructor(message: string, code: string, context?: Record<string, unknown>) {
    super(message);
    this.name = 'McpError';
    this.code = code;
    this.context = context;
  }
}

export class ValidationError extends McpError {
  field?: string;
  constructor(message: string, context?: Record<string, unknown>, field?: string) {
    super(message, 'VALIDATION_ERROR', context);
    this.name = 'ValidationError';
    this.field = field;
  }
}

export class ApiError extends McpError {
  statusCode?: number;
  details?: unknown;
  constructor(message: string, context?: Record<string, unknown>, statusCode?: number, details?: unknown) {
    super(message, 'API_ERROR', context);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class FileNotFoundError extends McpError {
  constructor(filePath: string) {
    super(`文件未找到: ${filePath}`, 'FILE_NOT_FOUND', { filePath });
    this.name = 'FileNotFoundError';
  }
}

export class ToolExecutionError extends McpError {
  constructor(message: string, toolName: string, code: string, context?: Record<string, unknown>) {
    super(message, code, { ...(context ?? {}), toolName });
    this.name = 'ToolExecutionError';
  }
}
