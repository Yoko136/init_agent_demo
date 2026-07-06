// ============================================================
// business-tools/src/index.ts — 工具注册入口
// ============================================================
import type { Tool } from '@agent/core';
import { searchUserTool, getUserDetailTool } from './user.tool.js';
import { queryOrdersTool, getOrderDetailTool, cancelOrderTool, queryLogisticsTool, requestRefundTool } from './order.tool.js';
import { queryProductTool, queryCategoryTool } from './product.tool.js';

/** 所有业务工具列表 */
export const allTools: Tool[] = [
  // 用户
  searchUserTool,
  getUserDetailTool,
  // 订单
  queryOrdersTool,
  getOrderDetailTool,
  cancelOrderTool,
  queryLogisticsTool,
  requestRefundTool,
  // 产品
  queryProductTool,
  queryCategoryTool,
];

export {
  searchUserTool, getUserDetailTool,
  queryOrdersTool, getOrderDetailTool, cancelOrderTool,
  queryLogisticsTool, requestRefundTool,
  queryProductTool, queryCategoryTool,
};
