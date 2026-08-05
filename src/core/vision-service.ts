import { FileService } from './file-service.js';
import type { ResultCache } from './cache.js';
import type { ChatService } from './chat-service.js';
import type { EnvironmentService } from './environment.js';
import { ToolExecutionError } from '../types/index.js';

export interface VisionRequest {
  imageSources?: string[];
  videoSource?: string;
  systemPrompt: string;
  userPrompt: string;
}

interface MediaContent {
  type: 'image_url' | 'video_url';
  image_url?: { url: string };
  video_url?: { url: string };
}

export class VisionService {
  constructor(
    private fileService: typeof FileService,
    private cache: ResultCache,
    private chatService: ChatService,
    private env: EnvironmentService
  ) {}

  async analyze(req: VisionRequest): Promise<string> {
    if (!req.userPrompt || req.userPrompt.trim().length === 0) {
      throw new ToolExecutionError('prompt 不能为空', 'vision-service', 'VALIDATION_ERROR');
    }

    const limits = this.env.getFileLimits();
    const mediaContents: MediaContent[] = [];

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
    const mediaFps: string[] = [];
    if (req.imageSources) {
      for (const s of req.imageSources) mediaFps.push(await this.fileService.fileFingerprint(s));
    }
    if (req.videoSource) mediaFps.push(await this.fileService.fileFingerprint(req.videoSource));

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

    if (this.cache.enabled) this.cache.set(cacheKey, result);
    return result;
  }
}
