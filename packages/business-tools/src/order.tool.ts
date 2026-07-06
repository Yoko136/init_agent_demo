// ============================================================
// business-tools/src/order.tool.ts — 订单相关工具
// ============================================================

import type { Tool } from '@agent/core';
import {
  getOrdersByUserId, getOrderById,
  cancelOrder as cancelOrderOld,
  getLogistics, requestRefund,
} from './adapters/old-api.js';

/** 查询用户订单 */
export const queryOrdersTool: Tool = {
  name: 'query_orders',
  description:
    '查询用户的订单列表。' +
    '当用户问"我的订单"、"XX的订单"、"最近买了什么"时使用。' +
    '可按订单状态筛选：待付款 / 待发货 / 已发货 / 运输中 / 已完成 / 已取消 / 退款中。' +
    '返回订单数组，含 orderId、商品明细、总金额、状态、日期。',
  parameters: {
    type: 'object',
    properties: {
      userId: { type: 'string', description: '用户ID（如 U001）' },
      status: {
        type: 'string',
        enum: ['待付款', '待发货', '已发货', '运输中', '已完成', '已取消', '退款中'],
        description: '可选：按状态筛选',
      },
    },
    required: ['userId'],
  },
  handler: async (args) => {
    return await getOrdersByUserId(args.userId, args.status);
  },
};

/** 查订单详情 */
export const getOrderDetailTool: Tool = {
  name: 'get_order_detail',
  description:
    '查询单个订单的详细信息，含商品明细、物流信息、时间线。' +
    '当用户提到具体订单号（如"ORD001"、"查一下 ORD006"）时使用。',
  parameters: {
    type: 'object',
    properties: {
      orderId: { type: 'string', description: '订单ID（如 ORD001）' },
    },
    required: ['orderId'],
  },
  handler: async (args) => {
    return await getOrderById(args.orderId);
  },
};

/** 取消订单 */
export const cancelOrderTool: Tool = {
  name: 'cancel_order',
  description:
    '取消一个订单。当用户明确要求取消订单时使用。' +
    '注意：已发货/运输中订单无法取消；待付款和待发货订单可以取消。' +
    '执行前最好先调用 get_order_detail 确认订单状态。',
  parameters: {
    type: 'object',
    properties: {
      orderId: { type: 'string', description: '要取消的订单ID' },
    },
    required: ['orderId'],
  },
  handler: async (args) => {
    return await cancelOrderOld(args.orderId);
  },
};

/** 查物流 */
export const queryLogisticsTool: Tool = {
  name: 'query_logistics',
  description:
    '查询订单的物流信息。当用户问"物流到哪了"、"快递到哪了"、"什么时候到"时使用。' +
    '返回物流公司、运单号、运输状态、预计送达时间、物流轨迹。',
  parameters: {
    type: 'object',
    properties: {
      orderId: { type: 'string', description: '订单ID（如 ORD001）' },
    },
    required: ['orderId'],
  },
  handler: async (args) => {
    return await getLogistics(args.orderId);
  },
};

/** 申请退款 */
export const requestRefundTool: Tool = {
  name: 'request_refund',
  description:
    '为订单申请退款。当用户要求退货退款、申请退款时使用。' +
    '需要提供退款原因。已取消和退款中的订单不可重复申请。' +
    '执行前先调 get_order_detail 确认订单状态。',
  parameters: {
    type: 'object',
    properties: {
      orderId: { type: 'string', description: '要退款的订单ID' },
      reason: { type: 'string', description: '退款原因' },
    },
    required: ['orderId', 'reason'],
  },
  handler: async (args) => {
    return await requestRefund(args.orderId, args.reason);
  },
};
