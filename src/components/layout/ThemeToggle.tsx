import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useThemeStore } from '@/stores/theme-store'

/** Переключатель светлой/тёмной темы */
export function ThemeToggle() {
  const theme = useThemeStore((s) => s.theme)
  const toggle = useThemeStore((s) => s.toggle)
  const [animKey, setAnimKey] = useState(0)

  const handleToggle = () => {
    setAnimKey((n) => n + 1)
    toggle()
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
      title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
      className="rounded-lg p-2 text-slate-500 transition-all duration-150 hover:bg-slate-200/70 hover:text-slate-900 active:scale-90 dark:text-slate-400 dark:hover:bg-slate-700/60 dark:hover:text-slate-100"
    >
      {theme === 'dark' ? (
        <Sun key={`sun-${animKey}`} className={`size-5 ${animKey > 0 ? 'animate-theme-pop' : ''}`} />
      ) : (
        <Moon key={`moon-${animKey}`} className={`size-5 ${animKey > 0 ? 'animate-theme-pop' : ''}`} />
      )}
    </button>
  )
}
