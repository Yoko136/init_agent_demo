# 🤖 Agent 平台 — 从 0 到 1 学习项目

## 项目定位

**学习如何把旧业务代码改造成 AI Agent 可调用的工具。**

核心思路：
```
用户自然语言 → Agent(LLM) → 工具选择 → 调旧业务代码 → 返回结果
```

## 项目结构

```
agent-platform/
├── packages/
│   ├── agent-core/       # 🧠 Agent 核心引擎（通用，不绑业务）
│   │   └── src/
│   │       ├── types.ts       # 所有类型定义
│   │       ├── LlmClient.ts   # DeepSeek API 封装
│   │       ├── ToolRegistry.ts # 工具注册 & 调度
│   │       ├── Memory.ts      # 对话记忆管理
│   │       ├── AgentLoop.ts   # Think→Act→Observe 主循环
│   │       └── index.ts
│   │
│   ├── business-tools/   # 🔧 旧业务封装成的工具
│   │   └── src/
│   │       ├── adapters/old-api.ts  # 旧代码适配层
│   │       ├── user.tool.ts         # 用户工具
│   │       ├── order.tool.ts        # 订单工具
│   │       ├── product.tool.ts      # 产品工具
│   │       └── index.ts
│   │
│   └── app/              # 🖥️ CLI 入口
│       └── src/
│           ├── config.ts  # 配置 & system prompt
│           └── cli.ts     # 命令行交互
│
├── knowledge/            # 📖 业务知识文档
│   ├── business-overview.md
│   ├── tool-descriptions.md
│   └── workflow-examples.md
│
└── README.md
```

## 快速开始

### 1. 安装依赖
```bash
pnpm install
```

### 2. 配置环境变量
```bash
cp .env.example .env
# 编辑 .env，填入你的 DEEPSEEK_API_KEY
```

### 3. 启动 CLI
```bash
pnpm cli
```

### 4. 试试这些对话
```
👤 你: 查一下张三的订单
👤 你: 帮我取消 ORD003
👤 你: 机械键盘有货吗？多少钱？
```

## 学习路径

1. **先读 `packages/agent-core/src/types.ts`** — 理解核心类型
2. **再读 `AgentLoop.ts`** — 理解 Think→Act→Observe 循环
3. **看 `LlmClient.ts`** — 看怎么调 DeepSeek API
4. **看 `business-tools/src/` 下的工具** — 看旧代码怎么变成 Tool
5. **跑起来** `pnpm cli` 看实际效果
6. **接自己的旧代码** — 在 `adapters/old-api.ts` 里替换 mock 数据

## 技术栈

- Node.js + TypeScript
- pnpm workspace (monorepo)
- DeepSeek API (OpenAI 兼容)
- tsx (运行 TypeScript)
