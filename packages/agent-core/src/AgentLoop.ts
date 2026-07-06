// ============================================================
// agent-core/src/AgentLoop.ts — Agent 主循环
// ============================================================
// 这是整个 Agent 系统的「大脑」。
// 核心流程（Think → Act → Observe 循环）：
//
//   用户输入
//     ↓
//   ┌─────────────────────────────────────┐
//   │ 1. Think: LLM 思考下一步怎么做      │
//   │    → 返回文字回复？→ 跳 3           │
//   │    → 要求调工具？→ 跳 2             │
//   ├─────────────────────────────────────┤
//   │ 2. Act: 执行工具，拿到结果          │
//   │    → 结果喂回 LLM → 回到 1          │
//   ├─────────────────────────────────────┤
//   │ 3. Respond: 整理最终回复给用户      │
//   └─────────────────────────────────────┘
//
// 这个循环就是 Agent 的「自主推理」能力来源。
// ============================================================

import { LlmClient } from './LlmClient.js';
import { Memory } from './Memory.js';
import { ToolRegistry } from './ToolRegistry.js';
import { Logger } from './Logger.js';
import { AgentState, AgentResult, AgentStep } from './types.js';
import type { ToolCall } from './types.js';

export interface AgentLoopOptions {
  /** 最大迭代次数（防止无限循环） */
  maxIterations: number;
  /** 每一步的回调（用于打印日志、流式输出等） */
  onStep?: (step: AgentStep) => void;
  /** 取消信号——设置后可在迭代间隙中止 Agent */
  signal?: AbortSignal;
}

export class AgentLoop {
  private llm: LlmClient;
  private memory: Memory;
  private logger: Logger;
  /** 公开的工具注册表（外部可通过它查看已注册工具） */
  public tools: ToolRegistry;

  constructor(llm: LlmClient, memory: Memory, tools: ToolRegistry) {
    this.llm = llm;
    this.memory = memory;
    this.tools = tools;
    this.logger = new Logger('AgentLoop');
  }

  // ============================================================
  // 主入口：处理用户输入，返回最终回复
  // ============================================================
  async run(userInput: string, options: AgentLoopOptions = { maxIterations: 10 }): Promise<AgentResult> {
    const steps: AgentStep[] = [];
    let totalUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

    this.logger.info(`收到用户输入: "${userInput.slice(0, 80)}${userInput.length > 80 ? '...' : ''}"`);

    // 1. 把用户输入加入记忆
    this.memory.addUser(userInput);

    // 2. 进入 Think→Act→Observe 循环
    for (let i = 0; i < options.maxIterations; i++) {
      // 检查取消信号
      if (options.signal?.aborted) {
        this.logger.info('Agent 收到取消信号，中止执行');
        return {
          reply: '（已取消）',
          steps,
          totalUsage,
        };
      }

      this.logger.debug(`迭代 ${i + 1}/${options.maxIterations}`);

      // ---- Think: 调 LLM 思考 ----
      const stepThink: AgentStep = { state: AgentState.THINKING, action: 'think' };
      steps.push(stepThink);
      options.onStep?.(stepThink);

      const response = await this.llm.chat({
        messages: this.memory.getAll(),
        tools: this.tools.getAll(),
      });

      // 累加 token
      if (response.usage) {
        totalUsage.promptTokens += response.usage.promptTokens;
        totalUsage.completionTokens += response.usage.completionTokens;
        totalUsage.totalTokens += response.usage.totalTokens;
      }

      // ---- 情况 A: LLM 要调工具 ----
      if (response.finishReason === 'tool_calls' && response.toolCalls.length > 0) {
        // 把 LLM 的 tool_calls 加入记忆
        this.memory.addToolCall(response.toolCalls);

        const toolNames = response.toolCalls.map(tc => tc.function.name).join(', ');
        this.logger.info(`LLM 请求调用工具: ${toolNames}`);

        // Act: 逐个执行工具
        for (const tc of response.toolCalls) {
          let args: Record<string, any>;
          try {
            args = JSON.parse(tc.function.arguments);
          } catch {
            this.logger.warn(`工具 ${tc.function.name} 参数解析失败，使用空参数`);
            args = {};
          }

          const stepAct: AgentStep = {
            state: AgentState.ACTING,
            action: 'call_tool',
            toolName: tc.function.name,
            toolArgs: args,
          };
          steps.push(stepAct);
          options.onStep?.(stepAct);

          // 执行工具
          const result = await this.tools.execute(tc.function.name, args);

          stepAct.toolResult = result;
          // Observe: 工具结果加入记忆
          this.memory.addToolResult(
            tc.id,
            tc.function.name,
            typeof result === 'string' ? result : JSON.stringify(result),
          );
        }
        // 工具执行完毕 → 回到循环开头，让 LLM 看结果后继续思考
        continue;
      }

      // ---- 情况 B: LLM 直接返回文字（任务完成） ----
      if (response.finishReason === 'stop') {
        const reply = response.content || '（模型未返回文本内容）';
        this.memory.addAssistant(reply);
        const stepDone: AgentStep = {
          state: AgentState.DONE,
          action: 'respond',
          content: reply,
        };
        steps.push(stepDone);
        options.onStep?.(stepDone);

        this.logger.info(`任务完成，共 ${i + 1} 次迭代，${totalUsage.totalTokens} tokens`);
        return { reply, steps, totalUsage };
      }

      // ---- 情况 C: 异常（被截断 / 内容过滤） ----
      const stepErr: AgentStep = {
        state: AgentState.ERROR,
        action: 'error',
        content: `LLM 返回异常状态: ${response.finishReason}`,
      };
      steps.push(stepErr);
      options.onStep?.(stepErr);
      this.logger.error(`LLM 异常: finishReason=${response.finishReason}`);
      return {
        reply: `抱歉，处理过程中出现异常: ${response.finishReason}`,
        steps,
        totalUsage,
      };
    }

    // ---- 超过最大迭代次数 ----
    const stepMax: AgentStep = {
      state: AgentState.ERROR,
      action: 'error',
      content: `超过最大迭代次数 (${options.maxIterations})`,
    };
    steps.push(stepMax);
    this.logger.error(`超过最大迭代次数: ${options.maxIterations}`);
    return {
      reply: '抱歉，任务太复杂，超过了处理步骤上限。请尝试拆分成更小的问题。',
      steps,
      totalUsage,
    };
  }
}
