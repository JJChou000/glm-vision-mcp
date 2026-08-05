import { TOOL_DEFINITIONS, type ToolDefinition } from './definitions.js';
import type { VisionService } from '../core/vision-service.js';

export interface McpToolResponse {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

/** MCP server 需要提供的最小注册接口（结构兼容官方 McpServer） */
export interface ToolRegistrar {
  tool(
    name: string,
    description: string,
    schema: Record<string, unknown>,
    handler: (params: Record<string, unknown>) => Promise<McpToolResponse>
  ): void;
}

export function createMcpResponse(success: boolean, data: string): McpToolResponse {
  if (success) {
    return { content: [{ type: 'text', text: data }] };
  }
  return { content: [{ type: 'text', text: `Error: ${data}` }], isError: true };
}

export { TOOL_DEFINITIONS };
export type { ToolDefinition };

export function registerAllTools(server: ToolRegistrar, visionService: VisionService): void {
  for (const def of TOOL_DEFINITIONS) {
    server.tool(def.name, def.description, def.inputSchema, async (params: Record<string, unknown>) => {
      try {
        const media = def.resolveMedia(params);
        const systemPrompt = def.resolveSystemPrompt(params);
        const userPrompt = String(params.prompt ?? '');
        const result = await visionService.analyze({
          imageSources: media.imageSources,
          videoSource: media.videoSource,
          systemPrompt,
          userPrompt,
        });
        return createMcpResponse(true, result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error(`工具 ${def.name} 执行失败`, { error: msg });
        return createMcpResponse(false, msg);
      }
    });
  }
  console.info(`成功注册 ${TOOL_DEFINITIONS.length} 个工具`);
}
