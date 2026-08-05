import 'dotenv/config';
import { EnvironmentService } from '../src/core/environment.js';
import { ChatService } from '../src/core/chat-service.js';
import { FileService } from '../src/core/file-service.js';
import { resolve } from 'node:path';

async function main(): Promise<void> {
  const env = EnvironmentService.getInstance();
  const model = env.getVisionConfig().model;
  const platform = env.getPlatformMode();
  console.error(`[smoke] 平台=${platform} 模型=${model}`);
  console.error(`[smoke] 端点=${env.getVisionConfig().url}`);

  // 使用真实 64x64 测试图片（1x1 太小会被模型拒绝）
  const imgPath = resolve(process.cwd(), 'tests/fixtures/real.png');
  const imageData = await FileService.encodeImageToBase64(imgPath);

  const chat = new ChatService(env);
  const messages = [
    { role: 'user', content: [{ type: 'image_url', image_url: { url: imageData } }, { type: 'text', text: '用一句话描述这张图' }] },
  ];

  try {
    const result = await chat.visionCompletions(messages);
    console.error('[smoke] 成功！模型返回:');
    console.log(result);
    console.error(`[smoke] 结论：模型 ${model} 可用。`);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`[smoke] 失败：${msg}`);
    if (/model|404|not.found/i.test(msg)) {
      console.error(`[smoke] 建议：模型 ID ${model} 可能不正确。请设置 Z_AI_VISION_MODEL=glm-4.6v 后重试，或确认灰度模型确切名称。`);
    }
    process.exit(1);
  }
}

main();
