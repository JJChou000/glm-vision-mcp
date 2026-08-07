import { TOOL_DEFINITIONS } from './definitions.js';
export function createMcpResponse(success, data) {
    if (success) {
        return { content: [{ type: 'text', text: data }] };
    }
    return { content: [{ type: 'text', text: `Error: ${data}` }], isError: true };
}
export { TOOL_DEFINITIONS };
export function registerAllTools(server, visionService) {
    for (const def of TOOL_DEFINITIONS) {
        server.tool(def.name, def.description, def.inputSchema, async (params) => {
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
            }
            catch (error) {
                const msg = error instanceof Error ? error.message : String(error);
                console.error(`工具 ${def.name} 执行失败`, { error: msg });
                return createMcpResponse(false, msg);
            }
        });
    }
    console.info(`成功注册 ${TOOL_DEFINITIONS.length} 个工具`);
}
//# sourceMappingURL=registry.js.map