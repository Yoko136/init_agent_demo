// ============================================================
// mcp-gateway/src/types.ts — MCP 相关类型定义
// ============================================================

/**
 * agent.config.json 中单个 MCP 服务器的配置
 */
export interface McpServerConfig {
  /** 唯一标识, 用于工具命名前缀 */
  name: string;
  /** 启动命令, 如 "npx", "node", "python" */
  command: string;
  /** 命令参数 */
  args: string[];
  /** 额外的环境变量（可选） */
  env?: Record<string, string>;
  /** 单次工具调用超时（毫秒），默认 30000 */
  timeout?: number;
}

/**
 * MCP 工具定义的原始格式（来自 listTools() 返回值）
 */
export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema: {
    type: 'object';
    properties?: Record<string, any>;
    required?: string[];
  };
}

/**
 * 单个 MCP 服务器的运行时状态
 */
export interface McpServerState {
  config: McpServerConfig;
  tools: McpToolDefinition[];
  connected: boolean;
  /** 连接失败时的错误信息 */
  error?: string;
}
