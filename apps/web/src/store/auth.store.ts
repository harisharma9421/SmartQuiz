import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUserDto } from '@quizpulse/shared';

interface AuthState {
  accessToken: string | null;
  user: AuthUserDto | null;
  setSession: (accessToken: string, user: AuthUserDto) => void;
  setUser: (user: AuthUserDto) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      setSession: (accessToken, user) => set({ accessToken, user }),
      setUser: (user) => set({ user }),
      clearSession: () => set({ accessToken: null, user: null }),
    }),
    {
      name: 'quizpulse-auth',
      partialize: (state) => ({ accessToken: state.accessToken, user: state.user }),
    },
  ),
);
