import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';

const BASE = 'http://localhost:3099';

// 注意：这个测试需要先启动 server。实际运行时会用 vitest 的 globalSetup。
// 以下是简化的测试结构：

describe('Server API', () => {
  async function post(path: string, body: any) {
    return new Promise<{ status: number; data: any }>((resolve, reject) => {
      const data = JSON.stringify(body);
      const req = http.request(`${BASE}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }, (res) => {
        let body = '';
        res.on('data', c => body += c);
        res.on('end', () => resolve({ status: res.statusCode!, data: JSON.parse(body) }));
      });
      req.on('error', reject);
      req.write(data);
      req.end();
    });
  }

  it('GET /health 返回 ok', async () => {
    const res = await fetch(`${BASE}/health`);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.status).toBe('ok');
    expect(data.tools).toBeGreaterThan(0);
  });

  it('GET /tools 返回工具列表', async () => {
    const res = await fetch(`${BASE}/tools`);
    const data = await res.json();
    expect(Array.isArray(data.tools)).toBe(true);
  });

  it('POST /session 创建会话', async () => {
    const res = await fetch(`${BASE}/session`, { method: 'POST' });
    const data = await res.json();
    expect(data.sessionId).toMatch(/^sess_/);
  });

  it('POST /chat 无 sessionId', async () => {
    const { status, data } = await post('/chat', { message: '你好' });
    expect(status).toBe(200);
    expect(data.reply).toBeDefined();
  });

  it('POST /chat 缺少 message 返回 400', async () => {
    const { status } = await post('/chat', {});
    expect(status).toBe(400);
  });

  it('超大请求体返回 413', async () => {
    const { status } = await post('/chat', { message: 'x'.repeat(200000) });
    expect(status).toBe(413);
  });
});
