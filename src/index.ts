#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { setupConsoleRedirection } from './utils/logger.js';
import { EnvironmentService, environmentService } from './core/environment.js';
import { FileService } from './core/file-service.js';
import { createCache } from './core/cache.js';
import { ChatService } from './core/chat-service.js';
import { VisionService } from './core/vision-service.js';
import { registerAllTools, type ToolRegistrar } from './tools/registry.js';
import { McpError } from './types/index.js';

setupConsoleRedirection();

export async function createApp(): Promise<{ server: McpServer; registeredCount: number }> {
  const env = EnvironmentService.getInstance();
  // 提前触发配置加载，缺失 key 时立即失败
  env.getVisionConfig();

  const serverCfg = env.getServerConfig();
  const server = new McpServer({ name: serverCfg.name, version: serverCfg.version }, { capabilities: { tools: {} } });

  const cache = createCache(env.getCacheConfig());
  const chat = new ChatService(env);
  const vision = new VisionService(FileService, cache, chat, env);

  registerAllTools(server as unknown as ToolRegistrar, vision);
  return { server, registeredCount: 8 };
}

async function main(): Promise<void> {
  try {
    const { server } = await createApp();
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.info('MCP Server 已启动', {
      mode: environmentService.getPlatformMode(),
      model: environmentService.getVisionConfig().model,
      name: environmentService.getServerConfig().name,
    });
  } catch (error) {
    const msg = error instanceof McpError ? error.message : String(error);
    console.error('启动失败', { error: msg });
    process.exit(1);
  }
}

const isDirectRun = (() => {
  const argv1 = process.argv[1] ?? '';
  return argv1.endsWith('index.js') || argv1.endsWith('index.ts');
})();

if (isDirectRun) {
  main();
}
