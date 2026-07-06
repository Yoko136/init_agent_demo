// ============================================================
// agent-core/src/Memory.ts — 对话记忆管理
// ============================================================
// Agent 的「记忆」模块，负责：
// 1. 存储所有对话消息（用户 + AI + 工具调用 + 工具结果）
// 2. 控制上下文长度（不爆 LLM 的 token 限制）
// 3. 自动裁剪旧消息 + 可选摘要
//
// 为什么需要 Memory？
// LLM 每次调用是「无状态」的——它不记得上一轮说了什么。
// 我们必须把历史消息全部带上，它才能「记住」上下文。
// 但 LLM 有上下文窗口限制（如 128K），聊太长了就得裁剪。
// ============================================================

import type { Message, ToolCall } from './types.js';
import { Logger } from './Logger.js';

export class Memory {
  private messages: Message[] = [];
  /** 最大保留消息条数（粗暴裁剪方案的阈值） */
  private maxMessages: number;
  /** 保留最近的 N 条，裁剪时至少保留 system prompt */
  private keepRecent: number;
  private logger: Logger;

  constructor(maxMessages = 100, keepRecent = 20) {
    this.maxMessages = maxMessages;
    this.keepRecent = keepRecent;
    this.logger = new Logger('Memory');
  }

  // ---- 读 ----

  /** 获取全部消息 */
  getAll(): Message[] {
    return [...this.messages];
  }

  /** 获取最近 N 条消息 */
  getRecent(n: number): Message[] {
    return this.messages.slice(-n);
  }

  /** 消息总数 */
  get count(): number {
    return this.messages.length;
  }

  // ---- 写 ----

  /** 添加一条消息到末尾 */
  add(message: Message): void {
    this.messages.push(message);
    this.autoTrim();
  }

  /** 添加系统消息（通常在对话开始时设置） */
  setSystem(systemPrompt: string): void {
    // 如果已经有 system 消息，替换；否则插入到最前面
    const existing = this.messages.findIndex(m => m.role === 'system');
    const sysMsg: Message = { role: 'system', content: systemPrompt };
    if (existing >= 0) {
      this.messages[existing] = sysMsg;
    } else {
      this.messages.unshift(sysMsg);
    }
    this.logger.debug(`System Prompt 已设置 (${systemPrompt.length} 字符)`);
  }

  /** 添加用户消息 */
  addUser(content: string): void {
    this.add({ role: 'user', content });
  }

  /** 添加 AI 回复（文字） */
  addAssistant(content: string): void {
    this.add({ role: 'assistant', content });
  }

  /** 添加 AI 的工具调用 */
  addToolCall(toolCalls: ToolCall[]): void {
    this.add({
      role: 'assistant',
      content: null,
      tool_calls: toolCalls,
    });
  }

  /** 添加工具执行结果 */
  addToolResult(toolCallId: string, toolName: string, result: string): void {
    this.add({
      role: 'tool',
      tool_call_id: toolCallId,
      name: toolName,
      content: result,
    });
  }

  /** 清空记忆 */
  clear(): void {
    this.messages = [];
    this.logger.debug('记忆已清空');
  }

  // ---- Token 估算（粗略） ----

  /**
   * 粗略估算当前消息的总 token 数
   * 中英文混合大概 1 字符 ≈ 0.5 token，这里保守估计 1 字符 ≈ 1 token
   */
  estimateTokens(): number {
    let total = 0;
    for (const msg of this.messages) {
      total += (msg.content || '').length;
      if (msg.tool_calls) {
        total += JSON.stringify(msg.tool_calls).length;
      }
    }
    return total;
  }

  // ---- 内部 ----

  /**
   * 自动裁剪旧消息
   * 策略：保留 system prompt + 最近 keepRecent 条消息
   */
  private autoTrim(): void {
    if (this.messages.length <= this.maxMessages) return;

    const systemMsg = this.messages.find(m => m.role === 'system');
    // 取最近的 keepRecent 条
    const recent = this.messages.slice(-this.keepRecent);

    const oldCount = this.messages.length;
    this.messages = systemMsg ? [systemMsg, ...recent] : recent;
    this.logger.info(`记忆裁剪: ${oldCount} → ${this.messages.length} 条`);
  }
}
