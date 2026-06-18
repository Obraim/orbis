import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      tenant: null,
      accessToken: null,
      refreshToken: null,
      setAuth: ({ user, tenant, accessToken, refreshToken }) =>
        set({ user, tenant, accessToken, refreshToken }),
      logout: () => set({ user: null, tenant: null, accessToken: null, refreshToken: null }),
      isAdmin: () => get().user?.role === 'ADMIN',
      isFinance: () => ['ADMIN', 'FINANCE'].includes(get().user?.role),
    }),
    { name: 'orbis-auth' }
  )
);
