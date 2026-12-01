const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type OrderStatus = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDED';

export interface EventItem {
  id: string;
  title: string;
  description: string;
  venue: string;
  startsAt: string;
  priceCents: number;
  ticketsAvailable: number;
}

export interface Order {
  id: string;
  status: OrderStatus;
  quantity: number;
  amountCents: number;
  pixCode: string | null;
  payUrl: string | null;
  ticketCode: string | null;
  buyerCpf: string;
  paidAt: string | null;
  createdAt: string;
  event: { title: string; venue: string; startsAt: string };
}

export interface AuthResponse {
  accessToken: string;
  user: { id: string; name: string; email: string };
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const TOKEN_KEY = 'ir_token';
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = tokenStore.get();
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError('Sem conexão com o servidor. Verifique sua internet.', 0);
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) {
      tokenStore.clear();
      window.dispatchEvent(new Event('auth:expired'));
    }
    const msg = body?.message;
    throw new ApiError(Array.isArray(msg) ? msg[0] : (msg ?? 'Algo deu errado'), res.status);
  }
  return body as T;
}

export const api = {
  register: (data: { name: string; email: string; password: string }) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (data: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  events: () => request<EventItem[]>('/events'),
  event: (id: string) => request<EventItem>(`/events/${id}`),
  createOrder: (data: { eventId: string; quantity: number; cpf: string }) =>
    request<Order>('/orders', { method: 'POST', body: JSON.stringify(data) }),
  order: (id: string) => request<Order>(`/orders/${id}`),
  orders: () => request<Order[]>('/orders'),
};

export const brl = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'medium', timeStyle: 'short' });
