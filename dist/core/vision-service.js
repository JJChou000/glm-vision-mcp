import { ToolExecutionError } from '../types/index.js';
export class VisionService {
    fileService;
    cache;
    chatService;
    env;
    constructor(fileService, cache, chatService, env) {
        this.fileService = fileService;
        this.cache = cache;
        this.chatService = chatService;
        this.env = env;
    }
    async analyze(req) {
        if (!req.userPrompt || req.userPrompt.trim().length === 0) {
            throw new ToolExecutionError('prompt 不能为空', 'vision-service', 'VALIDATION_ERROR');
        }
        const limits = this.env.getFileLimits();
        const mediaContents = [];
        if (req.imageSources && req.imageSources.length > 0) {
            for (const src of req.imageSources) {
                await this.fileService.validateImageSource(src, limits.imageMaxMB);
                const url = await this.fileService.encodeImageToBase64(src);
                mediaContents.push({ type: 'image_url', image_url: { url } });
            }
        }
        if (req.videoSource) {
            await this.fileService.validateVideoSource(req.videoSource, limits.videoMaxMB);
            const url = await this.fileService.encodeVideoToBase64(req.videoSource);
            mediaContents.push({ type: 'video_url', video_url: { url } });
        }
        const model = this.env.getVisionConfig().model;
        const mediaFps = [];
        if (req.imageSources) {
            for (const s of req.imageSources)
                mediaFps.push(await this.fileService.fileFingerprint(s));
        }
        if (req.videoSource)
            mediaFps.push(await this.fileService.fileFingerprint(req.videoSource));
        const cacheKey = this.cache.fingerprint([model, ...mediaFps, req.systemPrompt, req.userPrompt]);
        if (this.cache.enabled) {
            const hit = this.cache.get(cacheKey);
            if (hit !== undefined) {
                console.info('[cache hit] 跳过 API 调用');
                return hit;
            }
        }
        const messages = [
            { role: 'system', content: req.systemPrompt },
            { role: 'user', content: [...mediaContents, { type: 'text', text: req.userPrompt }] },
        ];
        const result = await this.chatService.visionCompletions(messages);
        if (this.cache.enabled)
            this.cache.set(cacheKey, result);
        return result;
    }
}
//# sourceMappingURL=vision-service.js.map