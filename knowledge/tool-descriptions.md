# 工具描述清单

> 此文档供开发者参考。实际喂给 LLM 的 description 在各 Tool 定义文件中。

## 工具列表

| 工具名 | 功能 | 参数 | 返回 |
|--------|------|------|------|
| search_user | 按姓名搜用户 | name (string) | 用户数组 或 null |
| query_orders | 查用户订单 | userId (string), status? (enum) | 订单数组 |
| get_order_detail | 查订单详情 | orderId (string) | 订单对象 或 null |
| cancel_order | 取消订单 | orderId (string) | {success, message} |
| query_product | 查产品库存 | productName (string) | 产品数组 |

## 工具编排典型模式

### 模式 A：串行依赖
```
用户问 "张三的订单" →
  ① search_user("张三") → 拿到 userId
  ② query_orders(userId) → 拿到订单列表
  ③ 回答用户
```

### 模式 B：需要确认
```
用户说 "取消 ORD001" →
  ① get_order_detail("ORD001") → 确认状态
  ② 如果已发货 → 告知用户无法取消
  ③ 如果可以取消 → cancel_order("ORD001")
```

### 模式 C：独立并行
```
用户问 "键盘和显示器哪个便宜" →
  ① query_product("键盘")  ─┐
  ② query_product("显示器") ─┤ 可同时执行
  ③ 比较价格回答用户       ─┘
```

## 新增工具指南

1. 在 `adapters/old-api.ts` 找到或封装旧代码
2. 新建 `xxx.tool.ts`，定义 name + description + parameters + handler
3. 在 `index.ts` 的 `allTools` 数组中加入新 Tool
4. 更新本文档
