// ============================================================
// business-tools/src/product.tool.ts — 产品相关工具
// ============================================================

import type { Tool } from '@agent/core';
import { getProductStock, getProductsByCategory } from './adapters/old-api.js';

/** 查产品库存 */
export const queryProductTool: Tool = {
  name: 'query_product',
  description:
    '查询产品库存和价格。当用户问"有没有XX"、"XX多少钱"、"XX还有货吗"时使用。' +
    '支持模糊搜索。返回产品列表（含 productId、名称、品类、库存、价格、品牌、描述）。',
  parameters: {
    type: 'object',
    properties: {
      productName: { type: 'string', description: '产品名称（支持模糊匹配）' },
    },
    required: ['productName'],
  },
  handler: async (args) => {
    return await getProductStock(args.productName);
  },
};

/** 按品类查产品 */
export const queryCategoryTool: Tool = {
  name: 'query_category',
  description:
    '按品类浏览产品。当用户问"有哪些XX"、"XX类的产品"、"推荐一下XX"时使用。' +
    '品类包括：电脑、外设、显示器、存储、音频、配件、穿戴。',
  parameters: {
    type: 'object',
    properties: {
      category: {
        type: 'string',
        enum: ['电脑', '外设', '显示器', '存储', '音频', '配件', '穿戴'],
        description: '产品品类',
      },
    },
    required: ['category'],
  },
  handler: async (args) => {
    return await getProductsByCategory(args.category);
  },
};
