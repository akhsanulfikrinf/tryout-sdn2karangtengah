import { useThemeStore } from '@/stores/themeStore'
import { HiOutlineSun, HiOutlineMoon } from 'react-icons/hi2'

interface ThemeToggleProps {
  className?: string
  showLabel?: boolean
}

export default function ThemeToggle({ className = '', showLabel = false }: ThemeToggleProps) {
  const { theme, toggleTheme } = useThemeStore()
  const isDark = theme === 'dark'

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <button
        id="theme-toggle-btn"
        type="button"
        onClick={toggleTheme}
        title={isDark ? 'Ganti ke Tema Terang' : 'Ganti ke Tema Gelap'}
        aria-label={isDark ? 'Ganti ke Tema Terang' : 'Ganti ke Tema Gelap'}
        className="p-2 sm:px-3 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-sm transition-all cursor-pointer flex items-center gap-2 active:scale-95"
      >
        {isDark ? (
          <HiOutlineMoon className="w-4.5 h-4.5 text-indigo-400 shrink-0" />
        ) : (
          <HiOutlineSun className="w-4.5 h-4.5 text-amber-500 shrink-0" />
        )}
        {showLabel && (
          <span className="text-xs font-bold">
            {isDark ? 'Gelap' : 'Terang'}
          </span>
        )}
      </button>
    </div>
  )
}

