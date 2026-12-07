export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://business-nuggets-api-r2625lsipq-ew.a.run.app').replace(/\/$/, '');

export type Member = { id: number; name: string; email: string; role?: string; membershipTier?: string; subscriptionStatus?: string; subscriptionExpiresAt?: string | null; createdAt?: string };
type AuthResponse = { token?: string; user?: Member; message?: string };

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function request<T>(path: string, options: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  const response = await fetch(API_URL + path, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/json',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.message;
    throw new ApiError(Array.isArray(message) ? message.join(', ') : typeof message === 'string' ? message : 'Request failed. Please try again.', response.status);
  }
  return data as T;
}

export const memberApi = {
  login: (email: string, password: string) => request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } }),
  register: (name: string, email: string, password: string) => request<AuthResponse>('/auth/register', { method: 'POST', body: { name, email, password } }),
  me: (token: string) => request<Member>('/users/me', { token }),
  logout: (token: string) => request<unknown>('/auth/logout', { method: 'POST', token }),
  forgotPassword: (email: string) => request<{ message?: string }>('/auth/forgot-password', { method: 'POST', body: { email } }),
};
