import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useThemeStore } from '@/stores/theme-store'

/**
 * Переключатель светлой/тёмной темы. Значок показывает фактическую тему и то,
 * что произойдёт по клику; отметка «А» — тема берётся из системной настройки.
 */
export function ThemeToggle() {
  const theme = useThemeStore((s) => s.theme)
  const mode = useThemeStore((s) => s.mode)
  const toggle = useThemeStore((s) => s.toggle)
  const [animKey, setAnimKey] = useState(0)

  const dark = theme === 'dark'
  const action = dark ? 'Включить светлую тему' : 'Включить тёмную тему'
  const label =
    mode === 'system'
      ? `Тема как в системе (сейчас ${dark ? 'тёмная' : 'светлая'}). ${action}`
      : `${action} или вернуться к системной`

  const handleToggle = () => {
    setAnimKey((n) => n + 1)
    toggle()
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={label}
      title={label}
      className="relative rounded-lg p-2 text-slate-500 transition-all duration-150 hover:bg-slate-200/70 hover:text-slate-900 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 dark:text-slate-400 dark:hover:bg-slate-700/60 dark:hover:text-slate-100"
    >
      {dark ? (
        <Sun
          key={`sun-${animKey}`}
          className={`size-5 ${animKey > 0 ? 'animate-theme-pop' : ''}`}
        />
      ) : (
        <Moon
          key={`moon-${animKey}`}
          className={`size-5 ${animKey > 0 ? 'animate-theme-pop' : ''}`}
        />
      )}
      {mode === 'system' && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 flex size-3.5 items-center justify-center rounded-full bg-indigo-600 text-[9px] font-bold leading-none text-white"
        >
          А
        </span>
      )}
    </button>
  )
}
