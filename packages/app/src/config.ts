// ============================================================
// app/src/config.ts — 全局配置
// ============================================================
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LlmConfig } from '@agent/core';

// 从项目根目录加载 .env（不管从哪里启动 CLI）
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..', '..', '..');
dotenv.config({ path: path.join(projectRoot, '.env') });

/** 从环境变量读取 LLM 配置 */
export function getLlmConfig(): LlmConfig {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new Error('❌ 未设置 DEEPSEEK_API_KEY，请在 .env 文件中配置');
  }

  return {
    apiKey,
    baseUrl: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
    model: process.env.DEEPSEEK_MODEL || 'deepseek-v4-pro',
    temperature: 0.1, // 低温度让 Agent 行为更稳定
    maxTokens: 4096,
  };
}

// ---- Agent 全局配置 ----

export interface McpServerConfig {
  name: string;
  command: string;
  args: string[];
  env?: Record<string, string>;
  timeout?: number;
}

export interface AgentConfig {
  mcp: {
    servers: McpServerConfig[];
  };
  skills: {
    directory: string;
  };
}

const DEFAULT_CONFIG: AgentConfig = {
  mcp: { servers: [] },
  skills: { directory: './skills' },
};

/** 从项目根目录加载 agent.config.json */
export function loadAgentConfig(): AgentConfig {
  const configPath = path.join(projectRoot, 'agent.config.json');

  // 文件不存在 → 默认配置（这是合理的，用户可能还没创建）
  if (!fs.existsSync(configPath)) {
    console.warn('⚠️  agent.config.json 不存在，使用默认配置');
    return DEFAULT_CONFIG;
  }

  let parsed: any;
  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    parsed = JSON.parse(raw);
  } catch (err: any) {
    throw new Error(`❌ agent.config.json 解析失败: ${err.message}\n   文件: ${configPath}`);
  }

  // 校验 MCP 服务器配置
  const servers = parsed.mcp?.servers || [];
  for (let i = 0; i < servers.length; i++) {
    const s = servers[i];
    if (!s.name || typeof s.name !== 'string') {
      throw new Error(`❌ agent.config.json: mcp.servers[${i}] 缺少 "name" 字段`);
    }
    if (!s.command || typeof s.command !== 'string') {
      throw new Error(`❌ agent.config.json: mcp.servers[${i}] ("${s.name || 'unknown'}") 缺少 "command" 字段`);
    }
  }

  return {
    mcp: { servers },
    skills: {
      directory: path.resolve(projectRoot, parsed.skills?.directory || './skills'),
    },
  };
}

// ---- System Prompt 构建 ----

/** Agent 基础系统提示词（不含工具列表，工具列表由 buildSystemPrompt 动态生成） */
export const BASE_SYSTEM_PROMPT = `你是一个智能业务助手，帮助用户处理订单、查询用户信息、管理产品等业务操作。

## 工作原则
1. 先理解用户意图，再选择合适的工具
2. 如果用户只提供姓名，先搜索用户获取 userId，再用 userId 查订单
3. 涉及取消订单等操作前，先确认当前订单状态
4. 用中文回复，保持简洁友好
5. 工具名称带有 [MCP:xxx] 前缀的表示来自外部系统，功能与其他工具相同，正常使用即可`;

/**
 * 根据实际注册的工具和加载的 Skills 动态构建完整的 System Prompt
 *
 * @param toolDefinitions - 从 ToolRegistry.getDefinitions() 获取的工具列表
 * @param skillsPrompt    - 从 formatSkillsForPrompt() 获取的 Skills 文本（可选）
 * @returns 完整的 System Prompt 文本
 */
export function buildSystemPrompt(
  toolDefinitions: Array<{ name: string; description: string }>,
  skillsPrompt?: string,
): string {
  // 按来源分组：业务工具 vs MCP 工具
  const businessTools = toolDefinitions.filter(t => !t.name.startsWith('mcp__'));
  const mcpTools = toolDefinitions.filter(t => t.name.startsWith('mcp__'));

  // 按 MCP 服务器分组
  const mcpByServer = new Map<string, Array<{ name: string; description: string }>>();
  for (const t of mcpTools) {
    // mcp__serverName__toolName → serverName
    const parts = t.name.split('__');
    const serverName = parts[1] || 'unknown';
    if (!mcpByServer.has(serverName)) mcpByServer.set(serverName, []);
    mcpByServer.get(serverName)!.push(t);
  }

  const sections: string[] = [BASE_SYSTEM_PROMPT];

  // 业务工具
  if (businessTools.length > 0) {
    const list = businessTools.map(t => `- ${t.name}: ${t.description}`).join('\n');
    sections.push(`\n## 业务工具\n${list}`);
  }

  // MCP 工具（按服务器分组展示）
  for (const [serverName, tools] of mcpByServer) {
    const list = tools.map(t => {
      // 去掉 mcp__serverName__ 前缀，显示简短名称
      const shortName = t.name.replace(`mcp__${serverName}__`, '');
      return `- ${shortName}: ${t.description.replace(`[MCP:${serverName}] `, '')}`;
    }).join('\n');
    sections.push(`\n## MCP 工具 (${serverName})\n${list}`);
  }

  // Skills
  if (skillsPrompt) {
    sections.push(skillsPrompt);
  }

  return sections.join('\n');
}

/** @deprecated 使用 BASE_SYSTEM_PROMPT + buildSystemPrompt() 代替 */
export const SYSTEM_PROMPT = BASE_SYSTEM_PROMPT;

