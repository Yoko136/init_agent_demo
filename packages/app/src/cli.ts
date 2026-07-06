// ============================================================
// app/src/cli.ts — 命令行交互入口
// ============================================================
// 这是项目的启动入口，组装所有组件并提供 CLI 交互。
// 启动方式: pnpm cli
// ============================================================

// 使用 Node.js 内置 readline，不使用第三方包
import * as readline from 'node:readline';
import { LlmClient, Memory, ToolRegistry, AgentLoop, AgentState } from '@agent/core';
import { allTools } from '@agent/tools';
import { McpGateway } from '@agent/mcp';
import { SkillLoader, formatSkillsForPrompt } from '@agent/skills';
import { getLlmConfig, BASE_SYSTEM_PROMPT, buildSystemPrompt, loadAgentConfig } from './config.js';
import { SessionManager } from './SessionManager.js';

// ---- 初始化 ----
async function bootstrap() {
  console.log('========================================');
  console.log('  🤖 业务智能 Agent');
  console.log('  输入你的问题，Agent 自动调工具回答');
  console.log('  输入 exit / q 退出');
  console.log('  输入 tools 查看已注册的工具');
  console.log('  输入 skills 查看已加载的技能');
  console.log('========================================\n');

  const config = getLlmConfig();
  const llm = new LlmClient(config);
  const tools = new ToolRegistry();

  // ---- 加载 Agent 全局配置 ----
  const agentConfig = loadAgentConfig();

  // ---- 初始化 MCP Gateway（连接 MCP 服务器，发现工具） ----
  let gateway: McpGateway | undefined;
  let mcpToolCount = 0;

  if (agentConfig.mcp.servers.length > 0) {
    gateway = new McpGateway(agentConfig.mcp.servers);
    await gateway.initialize();

    const mcpTools = gateway.getToolDefinitions();
    tools.registerAll(mcpTools);
    mcpToolCount = mcpTools.length;
  }

  // ---- 注册业务工具（在 MCP 之后注册，如有同名则业务优先） ----
  tools.registerAll(allTools);

  // ---- 加载 Skills ----
  const loader = new SkillLoader(agentConfig.skills.directory);
  const skills = loader.load();
  const skillsPrompt = formatSkillsForPrompt(skills);

  // ---- 动态构建 System Prompt（根据实际注册的工具 + Skills） ----
  const toolDefs = tools.getDefinitions();
  const fullSystemPrompt = buildSystemPrompt(toolDefs, skillsPrompt || undefined);

  const sessions = new SessionManager();
  const sessionId = sessions.create(fullSystemPrompt);
  // CLI 只有一个会话，直接复用
  const memory = sessions.get(sessionId)!;
  const agent = new AgentLoop(llm, memory, tools);

  // ---- 启动日志 ----
  console.log(`📡 API: ${config.baseUrl}`);
  console.log(`🧠 模型: ${config.model}`);
  console.log(`🔧 已注册 ${tools.listToolNames().length} 个工具 (业务: ${allTools.length}, MCP: ${mcpToolCount})`);
  if (skills.length > 0) {
    console.log(`📚 已加载 ${skills.length} 个技能: ${skills.map(s => s.frontmatter.name).join(', ')}`);
  }
  console.log('');

  return { agent, memory, gateway, skills, skillsPrompt, sessions, sessionId };
}

// ---- CLI 交互循环 ----
async function startCli() {
  const { agent, memory, gateway, skills, skillsPrompt } = await bootstrap();

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: '\n👤 你: ',
  });

  rl.prompt();

  rl.on('line', async (line) => {
    const input = line.trim();
    if (!input) {
      rl.prompt();
      return;
    }

    // ---- 特殊命令 ----
    if (input === 'exit' || input === 'q') {
      await cleanup(gateway);
      return;
    }
    if (input === 'tools') {
      const defs = agent.tools.getDefinitions();
      console.log('\n📋 已注册工具:');
      for (const t of defs) {
        // MCP 工具用不同标记
        const isMcp = t.name.startsWith('mcp__');
        const prefix = isMcp ? '🔌' : '📦';
        console.log(`  ${prefix} ${t.name}: ${t.description.slice(0, 80)}...`);
      }
      console.log(`\n共 ${defs.length} 个工具 (📦业务 ${allTools.length} + 🔌MCP ${defs.length - allTools.length})`);
      console.log('');
      rl.prompt();
      return;
    }
    if (input === 'skills') {
      if (skills.length === 0) {
        console.log('\n📚 未加载任何技能。在 skills/ 目录下创建 SKILL.md 文件来添加技能。\n');
      } else {
        console.log('\n📚 已加载技能:');
        for (const s of skills) {
          console.log(`  • ${s.frontmatter.name}: ${s.frontmatter.description}`);
        }
        console.log('');
      }
      rl.prompt();
      return;
    }
    if (input === 'clear') {
      memory.clear();
      // 重建动态 System Prompt
      const toolDefs = agent.tools.getDefinitions();
      const rebuiltPrompt = buildSystemPrompt(toolDefs, skillsPrompt || undefined);
      memory.setSystem(rebuiltPrompt);
      console.log('🧹 对话已清空\n');
      rl.prompt();
      return;
    }

    // ---- 正常对话 ----
    try {
      const result = await agent.run(input, {
        maxIterations: 10,
        onStep: (step) => {
          // 实时打印步骤（让用户看到 Agent 在干什么）
          if (step.state === AgentState.THINKING) {
            process.stdout.write('🤔 思考中...');
          } else if (step.state === AgentState.ACTING) {
            console.log(`\n🔧 调用工具: ${step.toolName}(${JSON.stringify(step.toolArgs)})`);
            if (step.toolResult) {
              const resultStr = JSON.stringify(step.toolResult);
              console.log(`📦 工具返回: ${resultStr.slice(0, 200)}${resultStr.length > 200 ? '...' : ''}`);
            }
          } else if (step.state === AgentState.DONE) {
            console.log(`\n🤖 Agent: ${step.content}`);
          }
        },
      });

      // 打印 token 统计
      console.log(`\n📊 Token: ${result.totalUsage.totalTokens} (提示${result.totalUsage.promptTokens} + 生成${result.totalUsage.completionTokens})`);

      // 如果执行了多步才得到结果，打印步骤摘要
      if (result.steps.length > 2) {
        console.log(`🔄 共执行 ${result.steps.length} 步`);
      }
    } catch (error: any) {
      console.error(`\n❌ 错误: ${error.message}`);
    }

    rl.prompt();
  });

  rl.on('close', () => {
    cleanup(gateway);
  });
}

// ---- 优雅退出 ----
async function cleanup(gateway?: McpGateway) {
  if (gateway) {
    console.log('\n🛑 正在关闭 MCP 服务器连接...');
    await gateway.shutdown();
  }
  console.log('👋 再见！');
  process.exit(0);
}

// ---- 启动 ----
startCli().catch((err) => {
  console.error('启动失败:', err);
  process.exit(1);
});
