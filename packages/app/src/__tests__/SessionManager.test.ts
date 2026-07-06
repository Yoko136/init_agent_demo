import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SessionManager } from '../SessionManager.js';
import { Memory } from '@agent/core';

describe('SessionManager', () => {
  let manager: SessionManager;

  beforeEach(() => {
    manager = new SessionManager(1000); // 1s TTL for fast testing
  });

  it('create 返回 sessionId 字符串', () => {
    const id = manager.create('system prompt');
    expect(id).toMatch(/^sess_/);
    expect(manager.count).toBe(1);
  });

  it('get 返回 Memory 实例', () => {
    const id = manager.create('test');
    const memory = manager.get(id);
    expect(memory).toBeInstanceOf(Memory);
    // Memory 应该有 system prompt
    expect(memory.count).toBe(1); // system message
  });

  it('get 访问不存在的 session 返回 undefined', () => {
    expect(manager.get('sess_nonexistent')).toBeUndefined();
  });

  it('info 返回会话元数据', () => {
    const id = manager.create('test');
    const info = manager.info(id);
    expect(info).toBeDefined();
    expect(info!.messageCount).toBe(1);
    expect(info!.createdAt).toBeLessThanOrEqual(Date.now());
  });

  it('delete 删除会话', () => {
    const id = manager.create('test');
    expect(manager.delete(id)).toBe(true);
    expect(manager.get(id)).toBeUndefined();
    expect(manager.count).toBe(0);
  });

  it('delete 不存在的 session 返回 false', () => {
    expect(manager.delete('sess_fake')).toBe(false);
  });

  it('会话超时自动过期', async () => {
    const id = manager.create('test');
    expect(manager.get(id)).toBeDefined();
    // 等待 TTL 过期
    await new Promise(r => setTimeout(r, 1100));
    expect(manager.get(id)).toBeUndefined();
    expect(manager.count).toBe(0);
  });

  it('get 刷新 TTL', async () => {
    const id = manager.create('test');
    // 在 TTL 一半时访问
    await new Promise(r => setTimeout(r, 500));
    expect(manager.get(id)).toBeDefined(); // 刷新
    // 再等 700ms，总共 1200ms > TTL，但因为刷新了应该还在
    await new Promise(r => setTimeout(r, 700));
    expect(manager.get(id)).toBeDefined();
  });

  it('shutdown 清理所有会话和定时器', () => {
    manager.create('test1');
    manager.create('test2');
    expect(manager.count).toBe(2);
    manager.shutdown();
    expect(manager.count).toBe(0);
  });
});
