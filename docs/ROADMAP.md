# 后续计划

## 今天（2026-07-07）— 接入 MCP + 首跑

- [x] MCP Server 接入，编辑 `agent.config.json`
- [ ] 用 Codex 替换 DeepSeek，验证工具选择精度
- [ ] 跑通第一个真实业务查询（查订单 / 查产品 / 查物流）

## 本周 — 稳定化

- [ ] 真实对话测试，发现工具选择偏差 → 调 tool description
- [ ] 按需补 Skill：把业务 SOP 写成 `skills/xxx/SKILL.md`
- [ ] PowerShell 中文编码问题：加 `-ContentType "application/json; charset=utf-8"`

## 本月 — 能力补全

- [ ] **会话持久化**：SQLite 存 Memory，重启不丢对话
- [ ] **流式 token-by-token**：SSE 目前按 step 推送，改为逐 token
- [ ] **MCP 断线重连**：进程崩溃后自动重连，不用重启 server
- [ ] **日志写文件**：加 `LOG_FILE` 环境变量，持久化日志

## 长期 — 生产增强

- [ ] 按任务路由模型（简单任务用 Haiku/便宜的，复杂任务用 Opus/Codex）
- [ ] 工具调用并行执行（独立工具同时跑）
- [ ] 集成测试覆盖核心业务链路
- [ ] Docker 化部署
- [ ] Token 用量监控 + 成本统计
- [ ] 权限控制（敏感工具需要确认或拒绝）

## 维护原则

**不改代码，调这三样：**

| 问题 | 在哪调 |
|------|--------|
| 工具选错了 | 改那个工具的 `description` |
| 回复风格不对 | 改 `BASE_SYSTEM_PROMPT` |
| 新业务场景不会处理 | 写新的 `SKILL.md` |

**Agent 不是框架堆出来的，是 prompt + tool description 调出来的。**
