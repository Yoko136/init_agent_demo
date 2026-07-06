// ============================================================
// app/src/server.ts — HTTP + SSE Server
// ============================================================
// 启动: pnpm server
// 端点:
//   POST /chat              — 普通 JSON 对话
//   GET  /chat/stream?msg=  — SSE 流式对话（实时看工具调用）
//   GET  /health            — 健康检查
//   GET  /tools             — 查看已注册工具
// ============================================================

import http from 'node:http';
import { LlmClient, Memory, ToolRegistry, AgentLoop, AgentState } from '@agent/core';
import { allTools } from '@agent/tools';
import { McpGateway } from '@agent/mcp';
import { SkillLoader, formatSkillsForPrompt } from '@agent/skills';
import { getLlmConfig, buildSystemPrompt, loadAgentConfig } from './config.js';
import type { AgentStep } from '@agent/core';

// ---- 全局状态 ----
let gateway: McpGateway | undefined;
let tools: ToolRegistry;
let skillsPrompt: string = '';

async function init() {
  // LLM
  const llmConfig = getLlmConfig();
  const llm = new LlmClient(llmConfig);

  // 配置
  const agentConfig = loadAgentConfig();

  // MCP
  tools = new ToolRegistry();
  let mcpToolCount = 0;
  if (agentConfig.mcp.servers.length > 0) {
    gateway = new McpGateway(agentConfig.mcp.servers);
    await gateway.initialize();
    const mcpTools = gateway.getToolDefinitions();
    tools.registerAll(mcpTools);
    mcpToolCount = mcpTools.length;
  }

  // 业务工具
  tools.registerAll(allTools);

  // Skills
  const loader = new SkillLoader(agentConfig.skills.directory);
  const skills = loader.load();
  skillsPrompt = formatSkillsForPrompt(skills) || '';

  console.log(`\n🚀 HTTP Server 已就绪`);
  console.log(`   📡 API: ${llmConfig.baseUrl}`);
  console.log(`   🧠 模型: ${llmConfig.model}`);
  console.log(`   🔧 工具: ${tools.listToolNames().length} (业务 ${allTools.length} + MCP ${mcpToolCount})`);
  console.log(`   📚 技能: ${skills.length} 个\n`);

  return { llm };
}

// ============================================================
// POST /chat — 普通对话
// ============================================================
async function handleChat(req: http.IncomingMessage, res: http.ServerResponse, llm: LlmClient) {
  const body = await readBody(req);
  let message: string;
  try {
    message = JSON.parse(body).message;
    if (!message) throw new Error('缺少 message');
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: '请求体格式: {"message": "你的问题"}' }));
    return;
  }

  // 每次请求独立 Memory（无状态）
  const memory = new Memory(100, 20);
  const toolDefs = tools.getDefinitions();
  memory.setSystem(buildSystemPrompt(toolDefs, skillsPrompt));
  const agent = new AgentLoop(llm, memory, tools);

  const steps: Array<{ action: string; tool?: string; args?: any; result?: any }> = [];

  try {
    const result = await agent.run(message, {
      maxIterations: 10,
      onStep: (step: AgentStep) => {
        if (step.action === 'call_tool') {
          steps.push({
            action: 'call_tool',
            tool: step.toolName,
            args: step.toolArgs,
            result: step.toolResult,
          });
        }
      },
    });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      reply: result.reply,
      steps,
      usage: result.totalUsage,
    }));
  } catch (error: any) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: error.message }));
  }
}

// ============================================================
// GET /chat/stream?msg=xxx — SSE 流式对话
// ============================================================
async function handleChatStream(req: http.IncomingMessage, res: http.ServerResponse, llm: LlmClient) {
  const url = new URL(req.url!, `http://${req.headers.host || 'localhost'}`);
  const message = url.searchParams.get('msg');
  if (!message) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: '缺少 msg 参数: /chat/stream?msg=你的问题' }));
    return;
  }

  // SSE headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  });

  const send = (type: string, data: any) => {
    res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const memory = new Memory(100, 20);
  const toolDefs = tools.getDefinitions();
  memory.setSystem(buildSystemPrompt(toolDefs, skillsPrompt));
  const agent = new AgentLoop(llm, memory, tools);

  try {
    send('status', { status: 'thinking' });

    const result = await agent.run(message, {
      maxIterations: 10,
      onStep: (step: AgentStep) => {
        if (step.state === AgentState.ACTING) {
          send('tool_call', {
            tool: step.toolName,
            args: step.toolArgs,
            result: step.toolResult,
          });
        } else if (step.state === AgentState.ERROR) {
          send('error', { message: step.content });
        }
      },
    });

    // 在 agent.run() 完成后发送结果（不能在 onStep 回调里引用 result）
    send('reply', {
      content: result.reply,
      usage: result.totalUsage,
      steps: result.steps.length,
    });
    send('done', {});
  } catch (error: any) {
    send('error', { message: error.message });
    send('done', {});
  } finally {
    res.end();
  }
}

// ============================================================
// 工具函数
// ============================================================
function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => data += chunk);
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, data: any) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(data));
}

// ============================================================
// 启动
// ============================================================
async function main() {
  const { llm } = await init();

  const server = http.createServer(async (req, res) => {
    // CORS
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    const url = new URL(req.url!, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && url.pathname === '/health') {
      sendJson(res, 200, { status: 'ok', tools: tools.listToolNames().length });
    } else if (req.method === 'GET' && url.pathname === '/tools') {
      sendJson(res, 200, { tools: tools.getDefinitions() });
    } else if (req.method === 'POST' && url.pathname === '/chat') {
      await handleChat(req, res, llm);
    } else if (req.method === 'GET' && url.pathname === '/chat/stream') {
      await handleChatStream(req, res, llm);
    } else {
      sendJson(res, 404, { error: 'Not found', endpoints: ['POST /chat', 'GET /chat/stream?msg=', 'GET /health', 'GET /tools'] });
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
    console.log(`   测试: curl -X POST http://localhost:${PORT}/chat -H "Content-Type: application/json" -d '{"message":"机械键盘有货吗"}'`);
  });

  // 优雅退出
  const shutdown = async () => {
    console.log('\n🛑 正在关闭...');
    if (gateway) await gateway.shutdown();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch(err => {
  console.error('启动失败:', err);
  process.exit(1);
});
