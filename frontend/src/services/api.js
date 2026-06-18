import axios from 'axios';
import { useAuthStore } from '../store/auth.store.js';

const api = axios.create({ baseURL: '/api', timeout: 30_000 });

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    if (err.response?.status === 401) {
      const { refreshToken, setAuth, logout } = useAuthStore.getState();
      if (refreshToken) {
        try {
          const { data } = await axios.post('/api/auth/refresh', { refreshToken });
          setAuth({ ...useAuthStore.getState(), ...data.data });
          err.config.headers.Authorization = `Bearer ${data.data.accessToken}`;
          return api.request(err.config);
        } catch {
          logout();
          window.location.href = '/login';
        }
      } else {
        logout();
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export default api;

// ── Service helpers ──────────────────────────────────────────────────────────
export const authService = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  me: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
};

export const dashboardService = {
  get: () => api.get('/dashboard'),
};

export const subscriberService = {
  list: (params) => api.get('/subscribers', { params }),
  get: (id) => api.get(`/subscribers/${id}`),
  create: (data) => api.post('/subscribers', data),
  update: (id, data) => api.patch(`/subscribers/${id}`, data),
  suspend: (id) => api.post(`/subscribers/${id}/suspend`),
  reactivate: (id) => api.post(`/subscribers/${id}/reactivate`),
  sendSms: (id, message) => api.post(`/subscribers/${id}/sms`, { message }),
};

export const packageService = {
  list: () => api.get('/packages'),
  create: (data) => api.post('/packages', data),
  update: (id, data) => api.patch(`/packages/${id}`, data),
  remove: (id) => api.delete(`/packages/${id}`),
};

export const invoiceService = {
  list: (params) => api.get('/invoices', { params }),
  get: (id) => api.get(`/invoices/${id}`),
  create: (data) => api.post('/invoices', data),
  bulkGenerate: () => api.post('/invoices/bulk-generate'),
  cancel: (id) => api.patch(`/invoices/${id}/cancel`),
};

export const paymentService = {
  list: (params) => api.get('/payments', { params }),
  recordManual: (data) => api.post('/payments/manual', data),
  stkPush: (data) => api.post('/webhook/mpesa/stk-push', data),
};

export const mikrotikService = {
  list: () => api.get('/mikrotik'),
  create: (data) => api.post('/mikrotik', data),
  test: (id) => api.post(`/mikrotik/${id}/test`),
  sessions: (id) => api.get(`/mikrotik/${id}/sessions`),
  hotspotSessions: (id) => api.get(`/mikrotik/${id}/hotspot-sessions`),
  remove: (id) => api.delete(`/mikrotik/${id}`),
};

export const hotspotService = {
  vouchers: () => api.get('/hotspot/vouchers'),
  generate: (data) => api.post('/hotspot/vouchers/generate', data),
  redeem: (code) => api.post(`/hotspot/vouchers/${code}/redeem`),
};

export const reportService = {
  revenue: (params) => api.get('/reports/revenue', { params }),
  subscribers: (params) => api.get('/reports/subscribers', { params }),
};

export const settingsService = {
  get: () => api.get('/settings'),
  updateProfile: (data) => api.patch('/settings/profile', data),
  updateMpesa: (data) => api.patch('/settings/mpesa', data),
  updateSms: (data) => api.patch('/settings/sms', data),
  staff: () => api.get('/settings/staff'),
  addStaff: (data) => api.post('/settings/staff', data),
  updateStaff: (id, data) => api.patch(`/settings/staff/${id}`, data),
};

export const notificationService = {
  list: (params) => api.get('/notifications', { params }),
};
