import { create } from 'zustand'

export type ThemeMode = 'light' | 'dark'

interface ThemeState {
  theme: ThemeMode
  resolvedTheme: 'light' | 'dark'
  setTheme: (theme: ThemeMode) => void
  toggleTheme: () => void
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyThemeClass(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (theme === 'dark') {
    root.classList.add('dark')
    root.style.colorScheme = 'dark'
  } else {
    root.classList.remove('dark')
    root.style.colorScheme = 'light'
  }
}

const STORAGE_KEY = 'tryout_theme'

export const useThemeStore = create<ThemeState>((set, get) => {
  // Default tema mengikuti sistem jika pengguna belum memilih secara manual
  let initialTheme: ThemeMode = getSystemTheme()
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') {
      initialTheme = saved
    } else {
      initialTheme = getSystemTheme()
      if (saved === 'system') {
        localStorage.removeItem(STORAGE_KEY)
      }
    }
  }

  applyThemeClass(initialTheme)

  // Otomatis update tema jika pengguna belum pernah memilih manual dan preferensi sistem berubah
  if (typeof window !== 'undefined') {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (!saved || saved === 'system') {
        const nextTheme = e.matches ? 'dark' : 'light'
        applyThemeClass(nextTheme)
        set({ theme: nextTheme, resolvedTheme: nextTheme })
      }
    })
  }

  return {
    theme: initialTheme,
    resolvedTheme: initialTheme,

    setTheme: (theme) => {
      localStorage.setItem(STORAGE_KEY, theme)
      applyThemeClass(theme)
      set({ theme, resolvedTheme: theme })
    },

    toggleTheme: () => {
      const current = get().theme
      const next: ThemeMode = current === 'dark' ? 'light' : 'dark'
      get().setTheme(next)
    },
  }
})

