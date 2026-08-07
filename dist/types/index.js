export class McpError extends Error {
    code;
    context;
    constructor(message, code, context) {
        super(message);
        this.name = 'McpError';
        this.code = code;
        this.context = context;
    }
}
export class ValidationError extends McpError {
    field;
    constructor(message, context, field) {
        super(message, 'VALIDATION_ERROR', context);
        this.name = 'ValidationError';
        this.field = field;
    }
}
export class ApiError extends McpError {
    statusCode;
    details;
    constructor(message, context, statusCode, details) {
        super(message, 'API_ERROR', context);
        this.name = 'ApiError';
        this.statusCode = statusCode;
        this.details = details;
    }
}
export class FileNotFoundError extends McpError {
    constructor(filePath) {
        super(`文件未找到: ${filePath}`, 'FILE_NOT_FOUND', { filePath });
        this.name = 'FileNotFoundError';
    }
}
export class ToolExecutionError extends McpError {
    constructor(message, toolName, code, context) {
        super(message, code, { ...(context ?? {}), toolName });
        this.name = 'ToolExecutionError';
    }
}
//# sourceMappingURL=index.js.map