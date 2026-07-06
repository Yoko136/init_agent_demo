// ============================================================
// test.ts — 快速验证 Agent 工作正常
// ============================================================
// 运行: pnpm exec tsx test.ts
// ============================================================

import { LlmClient, Memory, ToolRegistry, AgentLoop } from './packages/agent-core/src/index.js';
import { allTools } from './packages/business-tools/src/index.js';
import { getLlmConfig, SYSTEM_PROMPT } from './packages/app/src/config.js';

async function test() {
  const config = getLlmConfig();
  const llm = new LlmClient(config);
  const memory = new Memory(100, 20);
  const tools = new ToolRegistry();
  tools.registerAll(allTools);
  memory.setSystem(SYSTEM_PROMPT);
  const agent = new AgentLoop(llm, memory, tools);

  const testCases = [
    '查一下张三的订单',
    '机械键盘有货吗',
  ];

  for (const input of testCases) {
    console.log(`\n${'='.repeat(50)}`);
    console.log(`👤 用户: ${input}`);
    console.log('='.repeat(50));

    const result = await agent.run(input, {
      maxIterations: 10,
      onStep: (step) => {
        if (step.state === 1 /* THINKING */) {
          console.log('🤔 思考中...');
        } else if (step.state === 2 /* ACTING */) {
          console.log(`🔧 调用工具: ${step.toolName}(${JSON.stringify(step.toolArgs)})`);
          console.log(`📦 结果: ${JSON.stringify(step.toolResult).slice(0, 200)}`);
        }
      },
    });

    console.log(`\n🤖 Agent: ${result.reply}`);
    console.log(`📊 Token: ${result.totalUsage.totalTokens} (提示${result.totalUsage.promptTokens} + 生成${result.totalUsage.completionTokens})`);
  }

  console.log('\n✅ 全部测试通过！');
}

test().catch(err => {
  console.error('❌ 测试失败:', err);
  process.exit(1);
});
