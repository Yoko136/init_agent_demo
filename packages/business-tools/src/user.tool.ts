// ============================================================
// business-tools/src/user.tool.ts — 用户相关工具
// ============================================================

import type { Tool } from '@agent/core';
import { searchUserByName, getUserById } from './adapters/old-api.js';

/** 按姓名搜索用户 */
export const searchUserTool: Tool = {
  name: 'search_user',
  description:
    '根据姓名模糊搜索用户。' +
    '当用户提到某个人名（如"查张三"、"张三的订单"）时使用此工具。' +
    '返回用户列表（含 userId、部门、角色、电话、邮箱、会员等级），无匹配时返回 null。',
  parameters: {
    type: 'object',
    properties: {
      name: { type: 'string', description: '用户姓名（支持模糊匹配）' },
    },
    required: ['name'],
  },
  handler: async (args) => {
    return await searchUserByName(args.name);
  },
};

/** 按 userId 查用户详情 */
export const getUserDetailTool: Tool = {
  name: 'get_user_detail',
  description:
    '查询单个用户的详细信息。' +
    '当需要了解某个具体用户的会员等级、联系方式、部门角色时使用。' +
    '返回用户详情对象，或 null（用户不存在）。',
  parameters: {
    type: 'object',
    properties: {
      userId: { type: 'string', description: '用户ID（如 U001）' },
    },
    required: ['userId'],
  },
  handler: async (args) => {
    return await getUserById(args.userId);
  },
};
