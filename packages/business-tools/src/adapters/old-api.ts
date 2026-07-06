// ============================================================
// business-tools/src/adapters/old-api.ts — 旧代码适配层
// ============================================================
// 模拟一家电商平台的真实业务数据。
// 实际项目中替换为真实 DB/API 调用即可，接口不变。
// ============================================================

// ---- 用户数据 ----
export interface MockUser {
  userId: string;
  name: string;
  dept: string;
  role: string;
  phone: string;
  email: string;
  vipLevel: '普通' | '银卡' | '金卡' | '钻石';
  createdAt: string;
}

const mockUsers: MockUser[] = [
  { userId: 'U001', name: '张三', dept: '销售部', role: '经理', phone: '13800001111', email: 'zhangsan@example.com', vipLevel: '钻石', createdAt: '2025-03-15' },
  { userId: 'U002', name: '李四', dept: '技术部', role: '高级工程师', phone: '13800002222', email: 'lisi@example.com', vipLevel: '金卡', createdAt: '2025-06-20' },
  { userId: 'U003', name: '王五', dept: '财务部', role: '主管', phone: '13800003333', email: 'wangwu@example.com', vipLevel: '银卡', createdAt: '2025-01-10' },
  { userId: 'U004', name: '赵六', dept: '市场部', role: '总监', phone: '13800004444', email: 'zhaoliu@example.com', vipLevel: '金卡', createdAt: '2025-04-05' },
  { userId: 'U005', name: '孙七', dept: '运营部', role: '专员', phone: '13800005555', email: 'sunqi@example.com', vipLevel: '普通', createdAt: '2025-09-01' },
  { userId: 'U006', name: '周八', dept: '技术部', role: '架构师', phone: '13800006666', email: 'zhouba@example.com', vipLevel: '钻石', createdAt: '2024-11-20' },
  { userId: 'U007', name: '吴九', dept: '客服部', role: '组长', phone: '13800007777', email: 'wujiu@example.com', vipLevel: '银卡', createdAt: '2025-07-15' },
  { userId: 'U008', name: '郑十', dept: '销售部', role: '销售代表', phone: '13800008888', email: 'zhengshi@example.com', vipLevel: '普通', createdAt: '2025-11-01' },
  { userId: 'U009', name: '陈小明', dept: '技术部', role: '前端工程师', phone: '13800009999', email: 'chenxm@example.com', vipLevel: '银卡', createdAt: '2026-01-12' },
  { userId: 'U010', name: '刘大伟', dept: '采购部', role: '经理', phone: '13800010000', email: 'liudw@example.com', vipLevel: '金卡', createdAt: '2025-05-18' },
];

// ---- 订单数据 ----
export interface MockOrder {
  orderId: string;
  userId: string;
  userName: string;
  items: Array<{ productId: string; productName: string; quantity: number; unitPrice: number }>;
  totalAmount: number;
  status: '待付款' | '待发货' | '已发货' | '运输中' | '已完成' | '已取消' | '退款中';
  logistics?: {
    company: string;
    trackingNo: string;
    status: string;
    estimatedDelivery: string;
    history: Array<{ time: string; description: string }>;
  };
  createdAt: string;
  paidAt?: string;
  shippedAt?: string;
}

const mockOrders: MockOrder[] = [
  {
    orderId: 'ORD001', userId: 'U001', userName: '张三',
    items: [{ productId: 'P001', productName: '笔记本电脑', quantity: 1, unitPrice: 6999 }],
    totalAmount: 6999, status: '已发货',
    logistics: {
      company: '顺丰速运', trackingNo: 'SF1234567890',
      status: '运输中', estimatedDelivery: '2026-07-08',
      history: [
        { time: '2026-07-05 10:00', description: '订单已揽收' },
        { time: '2026-07-05 18:00', description: '快件到达杭州转运中心' },
        { time: '2026-07-06 08:30', description: '快件发往上海' },
      ],
    },
    createdAt: '2026-07-04', paidAt: '2026-07-04', shippedAt: '2026-07-05',
  },
  {
    orderId: 'ORD002', userId: 'U001', userName: '张三',
    items: [
      { productId: 'P002', productName: '无线鼠标', quantity: 2, unitPrice: 199 },
      { productId: 'P008', productName: '鼠标垫', quantity: 1, unitPrice: 49 },
    ],
    totalAmount: 447, status: '已完成',
    logistics: {
      company: '圆通速递', trackingNo: 'YT9876543210',
      status: '已签收', estimatedDelivery: '2026-07-02',
      history: [
        { time: '2026-06-28 14:00', description: '订单已揽收' },
        { time: '2026-06-30 09:00', description: '快件到达北京' },
        { time: '2026-07-01 10:30', description: '已签收' },
      ],
    },
    createdAt: '2026-06-27', paidAt: '2026-06-27', shippedAt: '2026-06-28',
  },
  {
    orderId: 'ORD003', userId: 'U002', userName: '李四',
    items: [{ productId: 'P003', productName: '机械键盘', quantity: 1, unitPrice: 899 }],
    totalAmount: 899, status: '待付款',
    createdAt: '2026-07-05',
  },
  {
    orderId: 'ORD004', userId: 'U003', userName: '王五',
    items: [{ productId: 'P004', productName: '27寸显示器', quantity: 2, unitPrice: 2499 }],
    totalAmount: 4998, status: '已取消',
    createdAt: '2026-06-15', paidAt: '2026-06-15',
  },
  {
    orderId: 'ORD005', userId: 'U004', userName: '赵六',
    items: [
      { productId: 'P005', productName: '固态硬盘 1TB', quantity: 1, unitPrice: 699 },
      { productId: 'P009', productName: 'Type-C 扩展坞', quantity: 1, unitPrice: 299 },
    ],
    totalAmount: 998, status: '待发货',
    createdAt: '2026-07-06', paidAt: '2026-07-06',
  },
  {
    orderId: 'ORD006', userId: 'U006', userName: '周八',
    items: [{ productId: 'P001', productName: '笔记本电脑', quantity: 1, unitPrice: 6999 }],
    totalAmount: 6999, status: '运输中',
    logistics: {
      company: '京东物流', trackingNo: 'JD1122334455',
      status: '运输中', estimatedDelivery: '2026-07-07',
      history: [
        { time: '2026-07-05 09:00', description: '订单已揽收' },
        { time: '2026-07-06 11:00', description: '快件到达深圳转运中心' },
      ],
    },
    createdAt: '2026-07-04', paidAt: '2026-07-04', shippedAt: '2026-07-05',
  },
  {
    orderId: 'ORD007', userId: 'U002', userName: '李四',
    items: [{ productId: 'P006', productName: '降噪耳机', quantity: 1, unitPrice: 1299 }],
    totalAmount: 1299, status: '退款中',
    createdAt: '2026-07-01', paidAt: '2026-07-01', shippedAt: '2026-07-02',
  },
  {
    orderId: 'ORD008', userId: 'U009', userName: '陈小明',
    items: [
      { productId: 'P003', productName: '机械键盘', quantity: 1, unitPrice: 899 },
      { productId: 'P002', productName: '无线鼠标', quantity: 1, unitPrice: 199 },
    ],
    totalAmount: 1098, status: '已完成',
    createdAt: '2026-06-20', paidAt: '2026-06-20', shippedAt: '2026-06-21',
  },
  {
    orderId: 'ORD009', userId: 'U010', userName: '刘大伟',
    items: [
      { productId: 'P004', productName: '27寸显示器', quantity: 1, unitPrice: 2499 },
      { productId: 'P003', productName: '机械键盘', quantity: 1, unitPrice: 899 },
      { productId: 'P002', productName: '无线鼠标', quantity: 1, unitPrice: 199 },
    ],
    totalAmount: 3597, status: '待发货',
    createdAt: '2026-07-06', paidAt: '2026-07-06',
  },
  {
    orderId: 'ORD010', userId: 'U005', userName: '孙七',
    items: [{ productId: 'P007', productName: 'USB-C 充电器', quantity: 3, unitPrice: 149 }],
    totalAmount: 447, status: '已取消',
    createdAt: '2026-07-03',
  },
  {
    orderId: 'ORD011', userId: 'U008', userName: '郑十',
    items: [{ productId: 'P005', productName: '固态硬盘 1TB', quantity: 1, unitPrice: 699 }],
    totalAmount: 699, status: '待付款',
    createdAt: '2026-07-06',
  },
  {
    orderId: 'ORD012', userId: 'U007', userName: '吴九',
    items: [
      { productId: 'P006', productName: '降噪耳机', quantity: 1, unitPrice: 1299 },
      { productId: 'P010', productName: '手机支架', quantity: 2, unitPrice: 79 },
    ],
    totalAmount: 1457, status: '已发货',
    logistics: {
      company: '中通快递', trackingNo: 'ZT5566778899',
      status: '运输中', estimatedDelivery: '2026-07-09',
      history: [
        { time: '2026-07-06 15:00', description: '订单已揽收' },
      ],
    },
    createdAt: '2026-07-05', paidAt: '2026-07-05', shippedAt: '2026-07-06',
  },
];

// ---- 产品数据 ----
export interface MockProduct {
  productId: string;
  name: string;
  category: string;
  stock: number;
  price: number;
  description: string;
  brand: string;
}

const mockProducts: MockProduct[] = [
  { productId: 'P001', name: '笔记本电脑', category: '电脑', stock: 50, price: 6999, description: '14寸轻薄本，i7处理器，16GB内存，512GB固态', brand: 'ThinkPad' },
  { productId: 'P002', name: '无线鼠标', category: '外设', stock: 200, price: 199, description: '人体工学设计，蓝牙/2.4G双模，静音按键', brand: 'Logitech' },
  { productId: 'P003', name: '机械键盘', category: '外设', stock: 80, price: 899, description: '87键茶轴，RGB背光，全键无冲', brand: 'Cherry' },
  { productId: 'P004', name: '27寸显示器', category: '显示器', stock: 30, price: 2499, description: '4K分辨率，IPS面板，Type-C 90W供电', brand: 'Dell' },
  { productId: 'P005', name: '固态硬盘 1TB', category: '存储', stock: 120, price: 699, description: 'NVMe M.2，读取速度 7000MB/s', brand: 'Samsung' },
  { productId: 'P006', name: '降噪耳机', category: '音频', stock: 65, price: 1299, description: '主动降噪，40小时续航，支持LDAC', brand: 'Sony' },
  { productId: 'P007', name: 'USB-C 充电器', category: '配件', stock: 300, price: 149, description: '65W 氮化镓，支持 PD 快充，双口输出', brand: 'Anker' },
  { productId: 'P008', name: '鼠标垫', category: '外设', stock: 500, price: 49, description: '900x400mm，锁边工艺，防滑底面', brand: 'Razer' },
  { productId: 'P009', name: 'Type-C 扩展坞', category: '配件', stock: 90, price: 299, description: '7合1，HDMI 4K@60Hz，USB3.0，SD卡槽', brand: 'Anker' },
  { productId: 'P010', name: '手机支架', category: '配件', stock: 150, price: 79, description: '铝合金材质，可调节角度，折叠便携', brand: 'Baseus' },
  { productId: 'P011', name: '平板电脑', category: '电脑', stock: 25, price: 4299, description: '11寸，M2芯片，支持手写笔', brand: 'Apple' },
  { productId: 'P012', name: '智能手表', category: '穿戴', stock: 45, price: 2599, description: 'GPS+蜂窝，血氧监测，36小时续航', brand: 'Apple' },
];

// ---- 旧业务函数 ----

// 每个 orderId 的串行化锁
const orderLocks = new Map<string, Promise<any>>();

function withLock<T>(orderId: string, fn: () => Promise<T>): Promise<T> {
  const prev = orderLocks.get(orderId) || Promise.resolve();
  const next = prev.then(fn, fn).finally(() => {
    if (orderLocks.get(orderId) === next) {
      orderLocks.delete(orderId);
    }
  });
  orderLocks.set(orderId, next);
  return next;
}

/** 按姓名模糊搜用户 */
export async function searchUserByName(name: string) {
  const result = mockUsers.filter(u => u.name.includes(name));
  return result.length > 0 ? result : null;
}

/** 按用户 ID 查详情 */
export async function getUserById(userId: string) {
  return mockUsers.find(u => u.userId === userId) || null;
}

/** 按用户 ID 查订单 */
export async function getOrdersByUserId(userId: string, status?: string) {
  let orders = mockOrders.filter(o => o.userId === userId);
  if (status) orders = orders.filter(o => o.status === status);
  return orders;
}

/** 按订单 ID 查详情 */
export async function getOrderById(orderId: string) {
  return mockOrders.find(o => o.orderId === orderId) || null;
}

/** 查物流信息 */
export async function getLogistics(orderId: string) {
  const order = mockOrders.find(o => o.orderId === orderId);
  if (!order) return { error: true, message: '订单不存在' };
  if (!order.logistics) return { error: true, message: '该订单暂无物流信息' };
  return order.logistics;
}

/** 查产品库存 */
export async function getProductStock(productName: string) {
  return mockProducts.filter(p => p.name.includes(productName));
}

/** 按品类查产品 */
export async function getProductsByCategory(category: string) {
  return mockProducts.filter(p => p.category.includes(category));
}

/** 取消订单 */
export async function cancelOrder(orderId: string) {
  return withLock(orderId, async () => {
    const idx = mockOrders.findIndex(o => o.orderId === orderId);
    if (idx === -1) return { success: false, message: '订单不存在' };
    const order = mockOrders[idx];
    if (order.status === '已发货' || order.status === '运输中') {
      return { success: false, message: '已发货/运输中订单无法取消，请申请退款' };
    }
    if (order.status === '已取消') return { success: false, message: '订单已经是取消状态' };
    if (order.status === '退款中') return { success: false, message: '订单正在退款中，无需取消' };
    // immutable replace - 不改原对象
    mockOrders[idx] = { ...order, status: '已取消' as const };
    return { success: true, message: `订单 ${orderId} 已取消` };
  });
}

/** 申请退款 */
export async function requestRefund(orderId: string, reason: string) {
  return withLock(orderId, async () => {
    const idx = mockOrders.findIndex(o => o.orderId === orderId);
    if (idx === -1) return { success: false, message: '订单不存在' };
    const order = mockOrders[idx];
    if (order.status === '待付款') return { success: false, message: '待付款订单无需退款，直接取消即可' };
    if (order.status === '已取消') return { success: false, message: '订单已取消，无法退款' };
    if (order.status === '退款中') return { success: false, message: '退款正在处理中' };
    if (order.status === '已完成') return { success: false, message: '已完成订单超过7天无法退款，请联系客服' };
    // immutable replace
    mockOrders[idx] = { ...order, status: '退款中' as const };
    return { success: true, message: `订单 ${orderId} 退款申请已提交，原因: ${reason}` };
  });
}
