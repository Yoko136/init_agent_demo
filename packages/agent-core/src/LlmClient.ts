// ============================================================
// agent-core/src/LlmClient.ts — LLM API 调用封装
// ============================================================
// 封装 DeepSeek API（OpenAI 兼容），负责：
// 1. 把内部 Message 转成 API 格式
// 2. 把 Tool 定义转成 API 的 tools 格式
// 3. 调 API 并解析响应
// 4. 处理 tool_calls 响应
// 5. 指数退避重试（网络错误、429、5xx）
// ============================================================

import OpenAI from 'openai';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import type { Message, Tool, LlmConfig, LlmRequest, LlmResponse } from './types.js';
import { Logger } from './Logger.js';

/** 可重试的错误判断 */
function isRetryable(error: any): boolean {
  // OpenAI SDK 抛出的 APIError 有 status 字段
  if (error?.status) {
    return error.status === 429 || error.status >= 500;
  }
  // 网络错误（连接失败、超时、DNS 等）
  return true;
}

export class LlmClient {
  private client: OpenAI;
  private config: LlmConfig;
  private logger: Logger;

  constructor(config: LlmConfig) {
    this.config = config;
    this.client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseUrl,
      timeout: config.timeout ?? 60000,
    });
    this.logger = new Logger('LlmClient');
  }

  // ---- 核心方法：发送消息并获取响应（带重试） ----
  async chat(request: LlmRequest): Promise<LlmResponse> {
    const maxRetries = this.config.retry?.maxRetries ?? 3;
    const baseDelay = this.config.retry?.baseDelay ?? 1000;
    const maxDelay = this.config.retry?.maxDelay ?? 30000;

    let lastError: any;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await this.doSingleChat(request);
      } catch (error: any) {
        lastError = error;

        // 最后一次尝试失败，或不可重试的错误 → 直接抛
        if (attempt >= maxRetries || !isRetryable(error)) {
          if (attempt > 0) {
            this.logger.error(`LLM 调用失败，已重试 ${attempt} 次: ${error.message}`);
          }
          throw error;
        }

        // 指数退避 + 随机抖动
        const delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
        const jitter = delay * 0.2 * Math.random();
        const waitMs = Math.round(delay + jitter);

        const status = error?.status || 'NETWORK';
        this.logger.warn(
          `LLM 调用失败 (${status})，第 ${attempt + 1}/${maxRetries} 次重试，等待 ${waitMs}ms...`,
        );

        await this.sleep(waitMs);
      }
    }

    // 理论上不会到这里，但 TypeScript 需要
    throw lastError;
  }

  // ---- 单次调用（不含重试逻辑） ----
  private async doSingleChat(request: LlmRequest): Promise<LlmResponse> {
    // 1. 把内部 Message 转成 OpenAI SDK 格式
    const messages = this.toOpenAiMessages(request.messages);

    // 2. 把内部 Tool 定义转成 OpenAI tools 格式
    const tools = request.tools?.map(this.toOpenAiTool);

    // 3. 调 API
    const response = await this.client.chat.completions.create({
      model: this.config.model,
      messages,
      tools,
      tool_choice: request.toolChoice || 'auto',
      temperature: this.config.temperature ?? 0.1,
      max_tokens: this.config.maxTokens ?? 4096,
    });

    // 4. 空 choices 保护
    if (!response.choices || response.choices.length === 0) {
      this.logger.error('API 返回空 choices 数组');
      throw new Error('API 返回空响应，请重试');
    }

    const choice = response.choices[0];
    const message = choice.message;

    // 安全的 finish_reason 映射
    const validReasons = ['stop', 'tool_calls', 'length', 'content_filter'];
    let finishReason: LlmResponse['finishReason'];
    if (validReasons.includes(choice.finish_reason)) {
      finishReason = choice.finish_reason as LlmResponse['finishReason'];
    } else {
      this.logger.warn(`未知 finish_reason: ${choice.finish_reason}，按 stop 处理`);
      finishReason = 'stop';
    }

    return {
      content: message.content,
      toolCalls: (message.tool_calls || []).map(tc => ({
        id: tc.id,
        type: 'function' as const,
        function: {
          name: tc.function.name,
          arguments: tc.function.arguments,
        },
      })),
      finishReason,
      usage: response.usage ? {
        promptTokens: response.usage.prompt_tokens,
        completionTokens: response.usage.completion_tokens,
        totalTokens: response.usage.total_tokens,
      } : undefined,
    };
  }

  // ---- 私有辅助方法 ----

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 把内部 Message 转成 OpenAI SDK 的 ChatCompletionMessageParam
   *
   * 这里是 Agent 开发中容易踩坑的地方：
   * - assistant 消息如果有 tool_calls，content 要设为 null
   * - tool 消息必须带 tool_call_id，否则 API 拒绝
   */
  private toOpenAiMessages(messages: Message[]): ChatCompletionMessageParam[] {
    return messages.map(msg => {
      switch (msg.role) {
        case 'system':
          return { role: 'system', content: msg.content! };
        case 'user':
          return { role: 'user', content: msg.content! };
        case 'assistant':
          return {
            role: 'assistant',
            content: msg.content,
            tool_calls: msg.tool_calls?.map(tc => ({
              id: tc.id,
              type: 'function' as const,
              function: {
                name: tc.function.name,
                arguments: tc.function.arguments,
              },
            })),
          };
        case 'tool':
          return {
            role: 'tool',
            tool_call_id: msg.tool_call_id!,
            content: msg.content!,
          };
        default:
          throw new Error(`Unknown message role: ${msg.role}`);
      }
    });
  }

  /**
   * 把内部 Tool 定义转成 OpenAI 的 tools 参数格式
   * type: 'function' 是目前唯一的工具类型
   */
  private toOpenAiTool(tool: Tool) {
    return {
      type: 'function' as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    };
  }
}
