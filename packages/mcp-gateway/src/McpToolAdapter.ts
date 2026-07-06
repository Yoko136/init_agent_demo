// ============================================================
// mcp-gateway/src/McpToolAdapter.ts — MCP 工具 → 内部 Tool 格式转换
// ============================================================
// 纯函数：把 MCP listTools() 返回的工具定义，转成 ToolRegistry 能注册的 Tool 格式。
// 不做任何 I/O，方便单元测试。
// ============================================================

import type { Tool } from '@agent/core';
import type { McpToolDefinition } from './types.js';

/**
 * 将一个 MCP 工具定义转换为内部 Tool 格式
 *
 * @param serverName  MCP 服务器名称（用于前缀，如 "user-service"）
 * @param mcpTool     MCP 工具定义
 * @param executeFn   执行函数（闭包，由 McpGateway 提供，捕获 serverName + toolName）
 * @returns 内部 Tool 对象，可直接注册到 ToolRegistry
 */
export function mcpToolToInternalTool(
  serverName: string,
  mcpTool: McpToolDefinition,
  executeFn: (args: Record<string, any>) => Promise<any>,
): Tool {
  // 前缀命名: mcp__<server>__<tool> —— 零冲突
  const prefixedName = `mcp__${serverName}__${mcpTool.name}`;

  // 把 MCP 的 inputSchema.properties 转成内部 ParameterSchema 格式
  const properties: Record<string, { type: string; description: string; enum?: string[] }> = {};
  if (mcpTool.inputSchema.properties) {
    for (const [key, schema] of Object.entries(mcpTool.inputSchema.properties)) {
      const prop = schema as any;
      properties[key] = {
        type: prop.type || 'string',
        description: prop.description || '',
      };
      if (prop.enum) {
        properties[key].enum = prop.enum;
      }
    }
  }

  return {
    name: prefixedName,
    description: `[MCP:${serverName}] ${mcpTool.description || mcpTool.name}`,
    parameters: {
      type: 'object',
      properties,
      required: mcpTool.inputSchema.required || [],
    },
    handler: executeFn,
  };
}
