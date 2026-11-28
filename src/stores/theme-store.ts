import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'light' | 'dark'
/** Откуда берётся тема: из системной настройки или выбрана вручную */
export type ThemeMode = 'system' | Theme

interface ThemeState {
  /** Текущая (фактическая) тема — та, что применена к странице */
  theme: Theme
  /** Следовать системе или закрепить светлую/тёмную */
  mode: ThemeMode
  /** Явный выбор режима */
  setThemeMode: (mode: ThemeMode) => void
  /** Изменение системной темы — игнорируется, если пользователь выбрал свою */
  setSystemTheme: (theme: Theme) => void
  /**
   * Переключатель в шапке: меняет тему на противоположную. Если она совпадает
   * с системной — начинается следование системе (значок «авто»).
   */
  toggle: () => void
}

/** Сохранение времён, когда вместо режима был флаг ручного выбора */
interface LegacyThemeState {
  theme?: unknown
  userSelected?: boolean
  mode?: unknown
}

function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

function getSystemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark'

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: getSystemTheme(),
      mode: 'system',
      setThemeMode: (mode) => {
        const theme = mode === 'system' ? getSystemTheme() : mode
        applyTheme(theme)
        set({ mode, theme })
      },
      setSystemTheme: (theme) => {
        if (get().mode !== 'system') return
        applyTheme(theme)
        set({ theme })
      },
      toggle: () => {
        const opposite: Theme = get().theme === 'dark' ? 'light' : 'dark'
        get().setThemeMode(opposite === getSystemTheme() ? 'system' : opposite)
      },
    }),
    {
      name: 'random-team-theme',
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as LegacyThemeState
        const theme = isTheme(saved.theme) ? saved.theme : current.theme
        let mode: ThemeMode =
          saved.mode === 'light' || saved.mode === 'dark' ? saved.mode : 'system'
        // старые сохранения хранили только флаг ручного выбора
        if (saved.mode === undefined && saved.userSelected === true) mode = theme
        // следуя системе, верим системе, а не сохранённой теме: пока страница была закрыта, настройка могла смениться
        return { ...current, theme: mode === 'system' ? getSystemTheme() : theme, mode }
      },
      onRehydrateStorage: () => (state) => {
        if (state) applyTheme(state.theme)
      },
    },
  ),
)
