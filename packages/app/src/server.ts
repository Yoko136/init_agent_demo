// ============================================================
// app/src/server.ts — HTTP + SSE Server (v2)
// ============================================================
// 启动: pnpm server
// 端点:
//   POST /session           — 创建会话 (多轮对话)
//   GET  /session/:id        — 查看会话信息
//   DELETE /session/:id      — 删除会话
//   POST /chat               — JSON 对话 (可选 sessionId)
//   GET  /chat/stream?msg=&sessionId= — SSE 流式对话
//   GET  /health             — 健康检查
//   GET  /tools              — 查看已注册工具
// ============================================================

import http from 'node:http';
import { LlmClient, Memory, ToolRegistry, AgentLoop, AgentState } from '@agent/core';
import { allTools } from '@agent/tools';
import { McpGateway } from '@agent/mcp';
import { SkillLoader, formatSkillsForPrompt } from '@agent/skills';
import { getLlmConfig, buildSystemPrompt, loadAgentConfig } from './config.js';
import { SessionManager } from './SessionManager.js';
import type { AgentStep } from '@agent/core';

// ---- ServerContext ----
interface ServerContext {
  llm: LlmClient;
  tools: ToolRegistry;
  sessions: SessionManager;
  gateway?: McpGateway;
  skillsPrompt: string;
}

// ---- 初始化 ----
async function init(): Promise<ServerContext> {
  const llmConfig = getLlmConfig();
  const llm = new LlmClient(llmConfig);
  const agentConfig = loadAgentConfig();

  const tools = new ToolRegistry();
  let gateway: McpGateway | undefined;
  let mcpToolCount = 0;

  if (agentConfig.mcp.servers.length > 0) {
    gateway = new McpGateway(agentConfig.mcp.servers);
    await gateway.initialize();
    tools.registerAll(gateway.getToolDefinitions());
    mcpToolCount = gateway.totalToolCount;
  }

  tools.registerAll(allTools);

  const loader = new SkillLoader(agentConfig.skills.directory);
  const skills = loader.load();
  const skillsPrompt = formatSkillsForPrompt(skills) || '';

  const sessions = new SessionManager();

  console.log(`\n🚀 HTTP Server 已就绪`);
  console.log(`   📡 API: ${llmConfig.baseUrl}`);
  console.log(`   🧠 模型: ${llmConfig.model}`);
  console.log(`   🔧 工具: ${tools.listToolNames().length} (业务 ${allTools.length} + MCP ${mcpToolCount})`);
  console.log(`   📚 技能: ${skills.length} 个\n`);

  return { llm, tools, sessions, gateway, skillsPrompt };
}

// ---- 工具函数 ----
const MAX_BODY_BYTES = 102400; // 100KB

function readBody(req: http.IncomingMessage, maxBytes = MAX_BODY_BYTES): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        reject(new Error('BODY_TOO_LARGE'));
        return;
      }
      data += chunk;
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, data: any) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(data));
}

function parseBody(body: string): { message?: string; sessionId?: string } | null {
  try { return JSON.parse(body); }
  catch { return null; }
}

function getAgent(ctx: ServerContext, sessionId?: string): { memory: Memory; agent: AgentLoop } {
  const toolDefs = ctx.tools.getDefinitions();
  const prompt = buildSystemPrompt(toolDefs, ctx.skillsPrompt);

  let memory: Memory;
  if (sessionId) {
    memory = ctx.sessions.get(sessionId);
    if (!memory) {
      memory = new Memory(100, 20);
      memory.setSystem(prompt);
    }
  } else {
    memory = new Memory(100, 20);
    memory.setSystem(prompt);
  }

  const agent = new AgentLoop(ctx.llm, memory, ctx.tools);
  return { memory, agent };
}

// ---- 处理器 ----
async function handleChat(req: http.IncomingMessage, res: http.ServerResponse, ctx: ServerContext) {
  let body: string;
  try {
    body = await readBody(req);
  } catch {
    sendJson(res, 413, { error: '请求体过大，最大 100KB' });
    return;
  }

  const parsed = parseBody(body);
  if (!parsed || !parsed.message) {
    sendJson(res, 400, { error: '请求体格式: {"message": "你的问题", "sessionId?": "sess_xxx"}' });
    return;
  }

  const { memory, agent } = getAgent(ctx, parsed.sessionId);
  const steps: Array<{ tool?: string; args?: any; result?: any }> = [];

  try {
    const result = await agent.run(parsed.message, {
      maxIterations: 10,
      onStep: (step: AgentStep) => {
        if (step.action === 'call_tool') {
          steps.push({ tool: step.toolName, args: step.toolArgs, result: step.toolResult });
        }
      },
    });

    sendJson(res, 200, { reply: result.reply, steps, usage: result.totalUsage });
  } catch (error: any) {
    sendJson(res, 500, { error: error.message });
  }
}

async function handleChatStream(req: http.IncomingMessage, res: http.ServerResponse, ctx: ServerContext) {
  const url = new URL(req.url!, `http://${req.headers.host || 'localhost'}`);
  const message = url.searchParams.get('msg');
  const sessionId = url.searchParams.get('sessionId') || undefined;

  if (!message) {
    sendJson(res, 400, { error: '缺少 msg 参数: /chat/stream?msg=你的问题' });
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  });

  const send = (type: string, data: any) => {
    res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const { agent } = getAgent(ctx, sessionId);
  const abortController = new AbortController();

  // 客户端断开 → 取消 Agent
  req.on('close', () => {
    abortController.abort();
  });

  try {
    send('status', { status: 'thinking' });

    const result = await agent.run(message, {
      maxIterations: 10,
      signal: abortController.signal,
      onStep: (step: AgentStep) => {
        if (step.state === AgentState.ACTING) {
          send('tool_call', { tool: step.toolName, args: step.toolArgs, result: step.toolResult });
        } else if (step.state === AgentState.ERROR) {
          send('error', { message: step.content });
        }
      },
    });

    send('reply', { content: result.reply, usage: result.totalUsage, steps: result.steps.length });
    send('done', {});
  } catch (error: any) {
    send('error', { message: error.message });
    send('done', {});
  } finally {
    res.end();
  }
}

// ---- 启动 ----
async function main() {
  const ctx = await init();

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    const url = new URL(req.url!, `http://${req.headers.host || 'localhost'}`);

    // 路由
    if (req.method === 'GET' && url.pathname === '/health') {
      sendJson(res, 200, { status: 'ok', tools: ctx.tools.listToolNames().length });
    } else if (req.method === 'GET' && url.pathname === '/tools') {
      sendJson(res, 200, { tools: ctx.tools.getDefinitions() });
    } else if (req.method === 'POST' && url.pathname === '/session') {
      const sessionId = ctx.sessions.create(buildSystemPrompt(ctx.tools.getDefinitions(), ctx.skillsPrompt));
      sendJson(res, 201, { sessionId });
    } else if (req.method === 'GET' && url.pathname.startsWith('/session/')) {
      const id = url.pathname.split('/session/')[1];
      const info = ctx.sessions.info(id);
      info ? sendJson(res, 200, info) : sendJson(res, 404, { error: '会话不存在' });
    } else if (req.method === 'DELETE' && url.pathname.startsWith('/session/')) {
      const id = url.pathname.split('/session/')[1];
      const ok = ctx.sessions.delete(id);
      sendJson(res, ok ? 200 : 404, ok ? { deleted: true } : { error: '会话不存在' });
    } else if (req.method === 'POST' && url.pathname === '/chat') {
      await handleChat(req, res, ctx);
    } else if (req.method === 'GET' && url.pathname === '/chat/stream') {
      await handleChatStream(req, res, ctx);
    } else {
      sendJson(res, 404, {
        error: 'Not found',
        endpoints: [
          'POST /session', 'GET /session/:id', 'DELETE /session/:id',
          'POST /chat', 'GET /chat/stream?msg=&sessionId=',
          'GET /health', 'GET /tools',
        ],
      });
    }
  });

  const PORT = parseInt(process.env.PORT || '3000', 10);
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`❌ 端口 ${PORT} 已被占用，换一个: PORT=3001 pnpm server`);
    } else {
      console.error('❌ 服务器错误:', err.message);
    }
    process.exit(1);
  });
  server.listen(PORT, () => {
    console.log(`🌐 监听 http://localhost:${PORT}`);
  });

  // 优雅退出
  const shutdown = async () => {
    console.log('\n🛑 正在关闭...');
    ctx.sessions.shutdown();
    if (ctx.gateway) await ctx.gateway.shutdown();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch(err => {
  console.error('启动失败:', err);
  process.exit(1);
});
