// ============================================================
// mcp-gateway/src/McpGateway.ts — MCP 网关核心
// ============================================================
// 职责：
// 1. 管理多个 MCP stdio 服务器的生命周期（启动/发现/关闭）
// 2. 将 MCP 工具转换为内部 Tool 格式供 ToolRegistry 注册
// 3. 运行时路由工具调用到正确的 MCP 服务器
// ============================================================

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { Tool } from '@agent/core';
import { Logger } from '@agent/core';
import type { McpServerConfig, McpServerState, McpToolDefinition } from './types.js';
import { mcpToolToInternalTool } from './McpToolAdapter.js';

export class McpGateway {
  /** serverName → 运行时状态 */
  private serverStates: Map<string, McpServerState> = new Map();
  /** serverName → MCP Client 实例（用于运行时调用） */
  private clients: Map<string, Client> = new Map();
  private logger: Logger;

  constructor(private serverConfigs: McpServerConfig[]) {
    this.logger = new Logger('McpGateway');
  }

  // ============================================================
  // 初始化：并发连接所有 MCP 服务器，发现工具
  // ============================================================

  async initialize(): Promise<void> {
    if (this.serverConfigs.length === 0) {
      this.logger.info('未配置 MCP 服务器，跳过');
      return;
    }

    this.logger.info(`正在连接 ${this.serverConfigs.length} 个 MCP 服务器...`);

    const results = await Promise.allSettled(
      this.serverConfigs.map(config => this.connectServer(config)),
    );

    // 统计结果
    const succeeded = results.filter(r => r.status === 'fulfilled').length;
    const failed = results.filter(r => r.status === 'rejected').length;

    this.logger.info(`MCP 连接完成: ${succeeded} 成功, ${failed} 失败`);
  }

  /**
   * 连接单个 MCP 服务器并发现工具
   */
  private async connectServer(config: McpServerConfig): Promise<void> {
    const { name, command, args, env, timeout = 30000 } = config;

    try {
      // 1. 创建 stdio transport（spawn 子进程）
      const transport = new StdioClientTransport({
        command,
        args,
        env: { ...process.env, ...env } as Record<string, string>,
      });

      // 2. 创建 MCP Client
      const client = new Client(
        { name: 'agent-platform', version: '1.0.0' },
        { capabilities: { tools: {} } },
      );

      // 3. 连接
      await client.connect(transport);

      // 4. 发现工具
      const response = await client.listTools();
      const tools: McpToolDefinition[] = (response.tools || []).map(t => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema as McpToolDefinition['inputSchema'],
      }));

      // 5. 保存状态
      this.serverStates.set(name, {
        config,
        tools,
        connected: true,
      });
      this.clients.set(name, client);

      const toolNames = tools.map(t => t.name).join(', ') || '(无)';
      this.logger.info(`[${name}] 已连接 — ${tools.length} 个工具: ${toolNames}`);
    } catch (error: any) {
      // 连接失败不阻塞其他服务器
      this.serverStates.set(name, {
        config,
        tools: [],
        connected: false,
        error: error.message,
      });
      this.logger.error(`[${name}] 连接失败: ${error.message}`);
    }
  }

  // ============================================================
  // 工具发现：返回所有已连接服务器的工具（内部 Tool 格式）
  // ============================================================

  /**
   * 获取所有 MCP 工具，已转换为 ToolRegistry 可注册的 Tool 格式
   */
  getToolDefinitions(): Tool[] {
    const tools: Tool[] = [];

    for (const [serverName, state] of this.serverStates) {
      if (!state.connected) continue;

      for (const mcpTool of state.tools) {
        // 每个工具的 handler 是一个闭包，捕获 serverName 和 toolName
        const tool = mcpToolToInternalTool(
          serverName,
          mcpTool,
          async (args: Record<string, any>) => {
            return this.executeTool(serverName, mcpTool.name, args, state.config.timeout);
          },
        );
        tools.push(tool);
      }
    }

    return tools;
  }

  // ============================================================
  // 工具执行：运行时路由到正确的 MCP 服务器
  // ============================================================

  /**
   * 在指定 MCP 服务器上执行工具
   */
  async executeTool(
    serverName: string,
    toolName: string,
    args: Record<string, any>,
    timeoutMs: number = 30000,
  ): Promise<any> {
    const state = this.serverStates.get(serverName);
    const client = this.clients.get(serverName);

    if (!state?.connected || !client) {
      return { error: true, message: `MCP 服务器 "${serverName}" 不可用` };
    }

    let timerId: ReturnType<typeof setTimeout> | undefined;

    try {
      // 带超时的工具调用
      const result = await Promise.race([
        client.callTool({ name: toolName, arguments: args }),
        new Promise<never>((_, reject) => {
          timerId = setTimeout(
            () => reject(new Error(`MCP 工具执行超时 (${timeoutMs}ms)`)),
            timeoutMs,
          );
        }),
      ]);

      // 解析 MCP 响应
      const content = result.content as Array<{ type: string; text?: string }>;
      const textParts = content
        .filter((c): c is { type: 'text'; text: string } => c.type === 'text')
        .map(c => c.text);

      if (result.isError) {
        return { error: true, message: textParts.join('\n') || '未知错误' };
      }

      if (textParts.length === 0) {
        return { message: '工具执行完成（无文本输出）' };
      }

      if (textParts.length === 1) {
        // 尝试 JSON 解析（很多 MCP 工具返回结构化 JSON）
        try {
          return JSON.parse(textParts[0]);
        } catch {
          return textParts[0];
        }
      }

      return textParts.join('\n');
    } catch (error: any) {
      return { error: true, message: error.message || '工具执行失败' };
    } finally {
      // 关键修复：无论成功/失败/超时，都清理定时器
      if (timerId !== undefined) clearTimeout(timerId);
    }
  }

  // ============================================================
  // 查询
  // ============================================================

  /** 获取所有 MCP 工具数量 */
  get totalToolCount(): number {
    let count = 0;
    for (const state of this.serverStates.values()) {
      if (state.connected) count += state.tools.length;
    }
    return count;
  }

  /** 获取已连接的服务器名称列表 */
  get connectedServers(): string[] {
    return Array.from(this.serverStates.entries())
      .filter(([, state]) => state.connected)
      .map(([name]) => name);
  }

  // ============================================================
  // 清理
  // ============================================================

  /**
   * 优雅关闭所有 MCP 连接
   */
  async shutdown(): Promise<void> {
    const results = await Promise.allSettled(
      Array.from(this.clients.entries()).map(async ([name, client]) => {
        try {
          await client.close();
          this.logger.info(`[${name}] 已断开`);
        } catch (error: any) {
          this.logger.error(`[${name}] 关闭异常: ${error.message}`);
        }
      }),
    );

    this.clients.clear();
    this.serverStates.clear();
  }
}
