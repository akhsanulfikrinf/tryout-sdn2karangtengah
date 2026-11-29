import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Profile, UserRole } from '@/types'

interface AuthState {
  // State
  user: { id: string; email: string } | null
  profile: Profile | null
  isLoading: boolean
  isAuthenticated: boolean

  // Actions
  setUser: (user: { id: string; email: string } | null) => void
  setProfile: (profile: Profile | null) => void
  setLoading: (loading: boolean) => void
  logout: () => void

  // Helpers
  isStudent: () => boolean
  isTeacher: () => boolean
  getRole: () => UserRole | null
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      // Initial state
      user: null,
      profile: null,
      isLoading: true,
      isAuthenticated: false,

      // Actions
      setUser: (user) => {
        const current = get().user
        if (current?.id === user?.id && current?.email === user?.email) {
          if (get().isLoading) {
            set({ isLoading: false })
          }
          return
        }
        set({
          user,
          isAuthenticated: !!user,
          isLoading: false,
        })
      },

      setProfile: (profile) => {
        const current = get().profile
        if (
          current?.id === profile?.id &&
          current?.email === profile?.email &&
          current?.full_name === profile?.full_name &&
          current?.role === profile?.role &&
          current?.is_active === profile?.is_active
        ) {
          return
        }
        set({ profile })
      },

      setLoading: (loading) =>
        set({ isLoading: loading }),

      logout: () =>
        set({
          user: null,
          profile: null,
          isAuthenticated: false,
          isLoading: false,
        }),

      // Helpers
      isStudent: () => get().profile?.role === 'student',
      isTeacher: () => get().profile?.role === 'teacher',
      getRole: () => get().profile?.role ?? null,
    }),
    {
      name: 'tryout-tka-auth',
      partialize: (state) => ({
        user: state.user,
        profile: state.profile,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
)
