# Agent 平台生产级重构 · 设计规格

**日期**: 2026-07-06
**状态**: 已确认
**目标**: 将 demo 级 Agent 项目升级为可交付的项目级 Agent 平台

---

## 1. 概述

### 1.1 背景

当前项目具有正确的 Agent 架构（Think→Act→Observe 循环 + ToolRegistry + MCP Gateway + Skill Loader），但代码质量停留在 demo 级别。审计发现 9 个会导致崩溃/数据损坏/静默失败的生产缺陷。

### 1.2 目标

- 修掉所有已知 bug
- 支持多轮对话（Session 管理）
- HTTP + CLI 双入口
- 完整的错误处理、资源管理、并发安全
- 测试覆盖核心模块
- CI 流水线

### 1.3 非目标

- 真实数据库集成（数据由 MCP Server 管理）
- MCP 进程自动重连
- Skill 热加载
- 用户认证/授权

---

## 2. 架构

### 2.1 分层

```
入口层:    CLI (cli.ts) / HTTP REST (server.ts) / HTTP SSE (server.ts)
核心层:    AgentLoop + LlmClient + ToolRegistry + Memory + Logger + SessionManager
适配层:    McpGateway + SkillLoader + business-tools (mock)
```

### 2.2 ServerContext

所有入口共享同一个只读上下文：

```ts
interface ServerContext {
  llm: LlmClient;
  tools: ToolRegistry;       // readonly after init
  sessions: SessionManager;
  gateway?: McpGateway;
  skillsPrompt: string;      // immutable after init
}
```

---

## 3. 入口层详细设计

### 3.1 HTTP 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/session` | 创建会话，返回 `{ sessionId }` |
| GET | `/session/:id` | 会话信息（消息数、创建时间） |
| DELETE | `/session/:id` | 删除会话 |
| POST | `/chat` | JSON 对话，body: `{ message, sessionId? }` |
| GET | `/chat/stream?msg=&sessionId=` | SSE 流式对话 |
| GET | `/health` | 健康检查 |
| GET | `/tools` | 已注册工具列表 |

### 3.2 安全规则

- 请求体最大 100KB，超出返回 413
- `agent.config.json` 解析失败立即退出（不静默降级）
- SSE 客户端断开时 Agent 立即中止

### 3.3 CLI

保持现有功能：`tools`、`skills`、`clear`、`exit` 命令。内部通过 SessionManager 管理多轮对话。

---

## 4. 核心层详细设计

### 4.1 AgentLoop — 加 AbortSignal

```ts
async run(userInput: string, options: AgentLoopOptions): Promise<AgentResult> {
  // options 新增 signal?: AbortSignal
  for (let i = 0; i < options.maxIterations; i++) {
    if (options.signal?.aborted) {
      return { reply: "（已取消）", steps, totalUsage };
    }
    // ... 原有逻辑
  }
}
```

### 4.2 LlmClient — 边界保护

- `response.choices[0]` 前检查 `choices.length > 0`
- HTTP 超时 60s（OpenAI client 配置）
- 未知 `finish_reason` 映射为 `stop`，记录警告日志
- 保留已有的指数退避重试逻辑

### 4.3 ToolRegistry — 工具超时

`execute()` 方法加 `Promise.race` 超时包装：30s 未返回 → `{ error: true, message: "工具执行超时" }`

### 4.4 SessionManager — 新增

```ts
class SessionManager {
  create(systemPrompt: string): string     // 返回 sessionId
  get(sessionId: string): Memory | undefined
  info(sessionId): { messageCount, createdAt, lastAccess }
  delete(sessionId: string): boolean
  // 30 分钟 TTL，自动过期
}
```

---

## 5. 适配层详细设计

### 5.1 McpGateway — 修复定时器泄漏

```ts
async executeTool(serverName, toolName, args, timeoutMs) {
  let timerId: ReturnType<typeof setTimeout> | undefined;

  try {
    const result = await Promise.race([
      client.callTool(...),
      new Promise((_, reject) => {
        timerId = setTimeout(() => reject(new Error('超时')), timeoutMs);
      }),
    ]);
    return result;  // 成功路径
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);  // 确保清理
  }
}
```

### 5.2 old-api — 线程安全

- `cancelOrder` 和 `requestRefund` 改为 immutable replace
- 同一 orderId 的并发操作用 Promise 队列串行化

```ts
const locks = new Map<string, Promise<any>>();
async function withLock(orderId: string, fn: () => Promise<any>) {
  const prev = locks.get(orderId) || Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(orderId, next);
  return next;
}
```

---

## 6. 测试设计

### 6.1 单元测试

| 模块 | 测试文件 | 覆盖内容 |
|------|---------|---------|
| ToolRegistry | `ToolRegistry.test.ts` | 注册/覆盖/执行/错误 |
| Memory | `Memory.test.ts` | 添加/裁剪/系统提示 |
| McpToolAdapter | `McpToolAdapter.test.ts` | MCP 格式转换 |
| SkillFormatter | `SkillFormatter.test.ts` | Prompt 格式化 |
| SessionManager | `SessionManager.test.ts` | 创建/获取/过期 |

### 6.2 集成测试

| 场景 | 覆盖 |
|------|------|
| AgentLoop + mock LLM | 工具选择/多步执行/取消 |
| Server + 请求 | 多轮会话/错误处理 |

### 6.3 技术选型

- vitest（快速、ESM 原生、与 TypeScript 零配置）
- mock LLM 响应用 JSON fixture 文件

---

## 7. CI 流水线

```yaml
# .github/workflows/ci.yml
name: CI
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - run: pnpm install
      - run: pnpm tsc --noEmit
      - run: pnpm vitest run
```

---

## 8. 风险与后序

| 风险 | 缓解 |
|------|------|
| DeepSeek 工具选择不稳定 | 明天换 Codex 后改善；tool description 可进一步优化 |
| MCP 进程崩溃 | 当前打日志 + 返回错误；后序加自动重连 |
| 会话持久化 | 当前内存存储，重启丢失；后序加 SQLite |

---

## 9. 变更清单

### 新建文件
- `packages/app/src/SessionManager.ts`
- `packages/agent-core/src/__tests__/ToolRegistry.test.ts`
- `packages/agent-core/src/__tests__/Memory.test.ts`
- `packages/mcp-gateway/src/__tests__/McpToolAdapter.test.ts`
- `packages/skill-loader/src/__tests__/SkillFormatter.test.ts`
- `packages/app/src/__tests__/SessionManager.test.ts`
- `.github/workflows/ci.yml`
- `vitest.config.ts`

### 修改文件
- `packages/agent-core/src/LlmClient.ts` — 空 choices、超时、finish_reason
- `packages/agent-core/src/AgentLoop.ts` — AbortSignal
- `packages/agent-core/src/ToolRegistry.ts` — handler 超时
- `packages/agent-core/src/types.ts` — LlmConfig.timeout
- `packages/mcp-gateway/src/McpGateway.ts` — 定时器泄漏修复
- `packages/business-tools/src/adapters/old-api.ts` — 线程安全
- `packages/app/src/server.ts` — ServerContext、SessionManager、端点、body 限制
- `packages/app/src/cli.ts` — SessionManager 集成
- `packages/app/src/config.ts` — 配置校验（配错即崩溃）

### 删除文件
- 无
