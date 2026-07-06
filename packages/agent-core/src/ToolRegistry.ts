// ============================================================
// agent-core/src/ToolRegistry.ts — 工具注册 & 调度中心
// ============================================================
// 这是「新代码」和「旧代码」的桥梁：
// - 注册：把每个旧业务接口包装成 Tool 注册进来
// - 执行：当 LLM 要调工具时，由 Registry 统一分发执行
// ============================================================

import type { Tool } from './types.js';
import { Logger } from './Logger.js';

export class ToolRegistry {
  /** 工具名 → 工具定义 映射表 */
  private tools: Map<string, Tool> = new Map();
  private logger: Logger;

  constructor() {
    this.logger = new Logger('ToolRegistry');
  }

  // ---- 注册 ----

  /**
   * 注册一个工具
   * 通常在启动时把所有的 Tool 一次性注册
   */
  register(tool: Tool): void {
    if (this.tools.has(tool.name)) {
      this.logger.warn(`工具 "${tool.name}" 已存在，覆盖注册`);
    }
    this.tools.set(tool.name, tool);
    this.logger.info(`注册工具: ${tool.name}`);
  }

  /**
   * 批量注册工具
   */
  registerAll(tools: Tool[]): void {
    for (const tool of tools) {
      this.register(tool);
    }
  }

  // ---- 查询 ----

  /** 获取所有工具定义列表（喂给 LLM） */
  getAll(): Tool[] {
    return Array.from(this.tools.values());
  }

  /** 按名获取单个工具 */
  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  /**
   * 获取用于 LLM 的工具列表（纯描述，不含 handler）
   * 用于调试时查看 LLM 能看到什么
   */
  getDefinitions(): Array<{ name: string; description: string; parameters: object }> {
    return this.getAll().map(t => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    }));
  }

  // ---- 执行 ----

  /**
   * 执行一个工具调用
   * @param name 工具名
   * @param args LLM 传来的参数（已 parse 的 JSON）
   * @returns 工具执行结果（会被序列化成 JSON 字符串喂回 LLM）
   */
  async execute(name: string, args: Record<string, any>): Promise<any> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`❌ 工具 "${name}" 未注册。已注册的工具有: ${Array.from(this.tools.keys()).join(', ')}`);
    }

    this.logger.debug(`调用工具: ${name}`, { args });

    // 30s 超时包装
    const TIMEOUT = 30000;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    try {
      const result = await Promise.race([
        tool.handler(args),
        new Promise<never>((_, reject) => {
          timerId = setTimeout(() => reject(new Error(`工具 ${name} 执行超时 (${TIMEOUT}ms)`)), TIMEOUT);
        }),
      ]);

      const preview = JSON.stringify(result).slice(0, 100);
      this.logger.debug(`工具 ${name} 执行成功`, { result_preview: preview });
      return result;
    } catch (error: any) {
      this.logger.error(`工具 ${name} 执行失败: ${error.message}`);
      return { error: true, message: error.message };
    } finally {
      if (timerId !== undefined) clearTimeout(timerId);
    }
  }

  /** 列出所有已注册的工具名称 */
  listToolNames(): string[] {
    return Array.from(this.tools.keys());
  }
}
