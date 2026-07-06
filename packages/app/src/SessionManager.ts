// ============================================================
// app/src/SessionManager.ts — 会话管理
// ============================================================
// 管理多轮对话的 Memory 实例，支持自动过期清理。
// ============================================================

import { Memory } from '@agent/core';

interface Session {
  memory: Memory;
  systemPrompt: string;
  createdAt: number;
  lastAccess: number;
  timer: ReturnType<typeof setTimeout>;
}

export class SessionManager {
  private sessions: Map<string, Session> = new Map();
  private ttlMs: number;

  constructor(ttlMs: number = 30 * 60 * 1000) {
    this.ttlMs = ttlMs;
  }

  /** 创建新会话，返回 sessionId */
  create(systemPrompt: string): string {
    const id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const memory = new Memory(100, 20);
    memory.setSystem(systemPrompt);

    const timer = setTimeout(() => this.delete(id), this.ttlMs);

    this.sessions.set(id, {
      memory,
      systemPrompt,
      createdAt: Date.now(),
      lastAccess: Date.now(),
      timer,
    });

    return id;
  }

  /** 获取会话的 Memory，未找到返回 undefined */
  get(sessionId: string): Memory | undefined {
    const session = this.sessions.get(sessionId);
    if (!session) return undefined;

    // 刷新 TTL
    session.lastAccess = Date.now();
    clearTimeout(session.timer);
    session.timer = setTimeout(() => this.delete(sessionId), this.ttlMs);

    return session.memory;
  }

  /** 获取会话信息 */
  info(sessionId: string): { messageCount: number; createdAt: number; lastAccess: number } | undefined {
    const session = this.sessions.get(sessionId);
    if (!session) return undefined;
    return {
      messageCount: session.memory.count,
      createdAt: session.createdAt,
      lastAccess: session.lastAccess,
    };
  }

  /** 删除会话 */
  delete(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    clearTimeout(session.timer);
    this.sessions.delete(sessionId);
    return true;
  }

  /** 活跃会话数 */
  get count(): number {
    return this.sessions.size;
  }

  /** 关闭所有会话 */
  shutdown(): void {
    for (const [id, session] of this.sessions) {
      clearTimeout(session.timer);
    }
    this.sessions.clear();
  }
}
