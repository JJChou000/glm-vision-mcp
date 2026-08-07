import { ApiError } from '../types/index.js';
import { EnvironmentService } from './environment.js';
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
export class ChatService {
    env;
    constructor(env = EnvironmentService.getInstance()) {
        this.env = env;
    }
    get config() {
        return this.env.getVisionConfig();
    }
    async visionCompletions(messages) {
        const cfg = this.config;
        const body = {
            model: cfg.model,
            messages,
            thinking: { type: 'enabled' },
            stream: false,
            temperature: cfg.temperature,
            top_p: cfg.topP,
            max_tokens: cfg.maxTokens,
        };
        const resp = (await this.chatCompletions(cfg.url, body));
        const result = resp?.choices?.[0]?.message?.content;
        if (!result)
            throw new ApiError('API 响应缺少 content 字段');
        return result;
    }
    async chatCompletions(url, body) {
        const cfg = this.config;
        const apiKey = this.env.getApiKey();
        const maxAttempts = cfg.retryCount + 1;
        let lastError = new ApiError('重试耗尽');
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const outcome = await this.singleRequest(url, body, apiKey, cfg.timeout);
            if (outcome.ok)
                return outcome.value;
            // 不可重试错误：立即失败，不浪费额度
            if (!outcome.retryable)
                throw outcome.error;
            lastError = outcome.error;
            // 指数退避
            if (attempt < maxAttempts - 1) {
                const wait = 1000 * Math.pow(2, attempt);
                await new Promise((r) => setTimeout(r, wait));
            }
        }
        throw lastError;
    }
    async singleRequest(url, body, apiKey, timeout) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout);
        try {
            const resp = await fetch(url, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                    'X-Title': 'glm-vision-mcp',
                    'Accept-Language': 'zh-CN,zh',
                },
                body: JSON.stringify(body),
                signal: controller.signal,
            });
            clearTimeout(timer);
            if (resp.ok) {
                return { ok: true, value: await resp.json() };
            }
            const errText = await resp.text();
            return {
                ok: false,
                retryable: RETRYABLE_STATUS.has(resp.status),
                error: new ApiError(`HTTP ${resp.status}: ${errText}`, { url, status: resp.status }, resp.status),
            };
        }
        catch (error) {
            clearTimeout(timer);
            // 网络/超时错误一律可重试
            const apiError = error instanceof Error && error.name === 'AbortError'
                ? new ApiError(`请求超时（${timeout}ms）: ${url}`)
                : new ApiError(`网络错误: ${error instanceof Error ? error.message : String(error)}`);
            return { ok: false, retryable: true, error: apiError };
        }
    }
}
export const chatService = new ChatService();
//# sourceMappingURL=chat-service.js.map