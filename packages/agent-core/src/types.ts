// ============================================================
// agent-core/src/types.ts — 所有核心类型定义
// ============================================================
// 这个文件定义了整个 Agent 系统通用的类型。
// 学 Agent 的第一步：理解 LLM 如何看待「消息」和「工具」。
// ============================================================

// ---- 消息相关 ----

/** 消息角色：system=系统指令, user=用户输入, assistant=AI回复, tool=工具执行结果 */
export type MessageRole = 'system' | 'user' | 'assistant' | 'tool';

/**
 * 一条消息 —— 对应 OpenAI Chat Completions API 的 message 结构
 * 也是我们存储在 Memory 里的基本单位
 */
export interface Message {
  role: MessageRole;
  /** 文本内容，tool 角色时可为 null */
  content: string | null;
  /** AI 发出的工具调用（只有 assistant 消息有） */
  tool_calls?: ToolCall[];
  /** 工具调用 ID（只有 tool 消息有，用于关联回 assistant 的 tool_call） */
  tool_call_id?: string;
  /** 工具名（tool 消息可选标记） */
  name?: string;
}

// ---- 工具调用相关 ----

/** LLM 返回的工具调用 */
export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    /** JSON 字符串，需要 parse */
    arguments: string;
  };
}

/**
 * JSON Schema 参数定义 —— 告诉 LLM 这个工具「长什么样」
 * 对应 JSON Schema 规范，OpenAI/DeepSeek 都用这个格式
 */
// ⚠️ 必须有 index signature，否则 OpenAI SDK 的类型检查不兼容
export interface ParameterSchema {
  type: 'object';
  properties: Record<string, {
    type: string;
    description: string;
    enum?: string[];
  }>;
  required: string[];
  [key: string]: unknown;
}

/**
 * 工具定义 —— 这是整个系统的核心抽象
 * 每个旧业务接口都会被包装成一个 Tool
 */
export interface Tool {
  /** 工具名（LLM 用这个名字调用），如 "query_orders" */
  name: string;
  /**
   * 工具描述 —— 极其重要！
   * LLM 完全靠这段描述判断什么时候该用这个工具
   * 描述要写清楚：这个工具干什么、什么时候用、参数含义
   */
  description: string;
  /** 参数 JSON Schema */
  parameters: ParameterSchema;
  /** 实际执行函数 —— 里面调旧代码 */
  handler: (args: Record<string, any>) => Promise<any>;
}

// ---- LLM 调用相关 ----

/** LLM 调用配置 */
export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  /** 温度 0-2，越低越确定，越高越随机 */
  temperature?: number;
  /** 最大输出 token */
  maxTokens?: number;
  /** HTTP 请求超时（毫秒），默认 60000 */
  timeout?: number;
  /** 重试配置 */
  retry?: {
    /** 最大重试次数，默认 3 */
    maxRetries?: number;
    /** 基础延迟（毫秒），默认 1000 */
    baseDelay?: number;
    /** 最大延迟（毫秒），默认 30000 */
    maxDelay?: number;
  };
}

/** LLM 单次请求 */
export interface LlmRequest {
  messages: Message[];
  tools?: Tool[];
  /** 强制调用某个工具（可选） */
  toolChoice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
}

/** LLM 响应 */
export interface LlmResponse {
  /** 文字回复（如果有） */
  content: string | null;
  /** 工具调用（如果有） */
  toolCalls: ToolCall[];
  /** 结束原因：stop=正常结束, tool_calls=要求调工具, length=超长截断 */
  finishReason: 'stop' | 'tool_calls' | 'length' | 'content_filter';
  /** Token 用量统计 */
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

// ---- Agent Loop 相关 ----

/** Agent 运行状态 */
export enum AgentState {
  IDLE = 'idle',
  THINKING = 'thinking',
  ACTING = 'acting',
  DONE = 'done',
  ERROR = 'error',
}

/** Agent 单步执行结果 */
export interface AgentStep {
  state: AgentState;
  /** 这一步做了什么 */
  action: 'think' | 'call_tool' | 'respond' | 'error';
  /** 工具名（如果是 call_tool） */
  toolName?: string;
  /** 工具参数 */
  toolArgs?: Record<string, any>;
  /** 工具返回结果 */
  toolResult?: any;
  /** 思考或回复的文字 */
  content?: string;
}

/** Agent 完整运行结果 */
export interface AgentResult {
  /** 最终回复 */
  reply: string;
  /** 执行步骤记录（用于调试和日志） */
  steps: AgentStep[];
  /** 总 token 用量 */
  totalUsage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}
