// Frontend-only order store. Replace with API calls when the backend exists.

export type OrderStatus = 'Pending' | 'Paid' | 'Shipped' | 'Delivered' | 'Cancelled'

export const orderStatuses: OrderStatus[] = ['Pending', 'Paid', 'Shipped', 'Delivered', 'Cancelled']

export interface OrderItem {
  name: string
  size: string
  qty: number
  price: number
}

export interface Order {
  id: string
  customerName: string
  email: string
  items: OrderItem[]
  total: number
  status: OrderStatus
  createdAt: string
  city: string
}

const ORDERS_KEY = 'badoo.orders'

const seedOrders: Order[] = [
  {
    id: 'BDW-10041',
    customerName: 'Amaka Obi',
    email: 'amaka.obi@example.com',
    items: [{ name: 'Harmattan Hoodie', size: 'M', qty: 1, price: 42000 }],
    total: 45500,
    status: 'Delivered',
    createdAt: '2026-11-28T10:14:00.000Z',
    city: 'Lagos',
  },
  {
    id: 'BDW-10042',
    customerName: 'Tunde Bakare',
    email: 'tunde.b@example.com',
    items: [
      { name: 'Meridian Runner', size: '43', qty: 1, price: 68000 },
      { name: 'Solstice Shades', size: 'One size', qty: 1, price: 15500 },
    ],
    total: 83500,
    status: 'Shipped',
    createdAt: '2026-12-02T15:40:00.000Z',
    city: 'Abuja',
  },
  {
    id: 'BDW-10043',
    customerName: 'Chidi Eze',
    email: 'chidi.eze@example.com',
    items: [{ name: 'Orbit Watch', size: 'One size', qty: 1, price: 89000 }],
    total: 89000,
    status: 'Paid',
    createdAt: '2026-12-04T09:05:00.000Z',
    city: 'Port Harcourt',
  },
  {
    id: 'BDW-10044',
    customerName: 'Zainab Musa',
    email: 'zainab.m@example.com',
    items: [
      { name: 'Lagos Oversized Tee', size: 'L', qty: 2, price: 18500 },
      { name: 'Market Tote', size: 'One size', qty: 1, price: 24500 },
    ],
    total: 65500,
    status: 'Paid',
    createdAt: '2026-12-05T18:22:00.000Z',
    city: 'Kano',
  },
  {
    id: 'BDW-10045',
    customerName: 'Efe Okoro',
    email: 'efe.okoro@example.com',
    items: [{ name: 'Voyager Duffle', size: 'One size', qty: 1, price: 76000 }],
    total: 79500,
    status: 'Pending',
    createdAt: '2026-12-07T12:48:00.000Z',
    city: 'Benin City',
  },
  {
    id: 'BDW-10046',
    customerName: 'Kemi Adeyemi',
    email: 'kemi.a@example.com',
    items: [{ name: 'Heritage Bead Bracelet', size: 'One size', qty: 3, price: 9500 }],
    total: 32000,
    status: 'Cancelled',
    createdAt: '2026-12-07T20:10:00.000Z',
    city: 'Ibadan',
  },
  {
    id: 'BDW-10047',
    customerName: 'Sam Johnson',
    email: 'sam.j@example.com',
    items: [{ name: 'Cobalt Court Sneaker', size: '42', qty: 1, price: 59500 }],
    total: 63000,
    status: 'Pending',
    createdAt: '2026-12-08T08:30:00.000Z',
    city: 'London',
  },
]

function readStored(): Order[] {
  try {
    const raw = localStorage.getItem(ORDERS_KEY)
    return raw ? (JSON.parse(raw) as Order[]) : []
  } catch {
    return []
  }
}

function writeStored(orders: Order[]) {
  try {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders))
  } catch {
    // storage unavailable — ignore in the frontend preview
  }
}

// Status overrides for seed orders (admin can change them in the preview).
const OVERRIDES_KEY = 'badoo.orderStatusOverrides'

function readOverrides(): Record<string, OrderStatus> {
  try {
    const raw = localStorage.getItem(OVERRIDES_KEY)
    return raw ? (JSON.parse(raw) as Record<string, OrderStatus>) : {}
  } catch {
    return {}
  }
}

export function getOrders(): Order[] {
  const overrides = readOverrides()
  const all = [...readStored(), ...seedOrders].map((o) =>
    overrides[o.id] ? { ...o, status: overrides[o.id] } : o,
  )
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function addOrder(input: Omit<Order, 'id' | 'createdAt' | 'status'>): Order {
  const order: Order = {
    ...input,
    id: `BDW-${Math.floor(10000 + Math.random() * 89999)}`,
    createdAt: new Date().toISOString(),
    status: 'Pending',
  }
  writeStored([order, ...readStored()])
  return order
}

export function updateOrderStatus(id: string, status: OrderStatus) {
  try {
    localStorage.setItem(OVERRIDES_KEY, JSON.stringify({ ...readOverrides(), [id]: status }))
  } catch {
    // ignore
  }
}

export function getOrder(id: string) {
  return getOrders().find((o) => o.id === id)
}
