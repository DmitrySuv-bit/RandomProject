import { lazy, Suspense, useEffect } from 'react'
import { Header } from '@/components/layout/Header'
import { ParticipantsPage } from '@/pages/ParticipantsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { useThemeStore } from '@/stores/theme-store'
import { useUiStore } from '@/stores/ui-store'

// Страница результата тянет за собой dnd-kit (~37 kB): грузим её, только когда она нужна
const ResultsPage = lazy(() =>
  import('@/pages/ResultsPage').then((module) => ({ default: module.ResultsPage })),
)

export default function App() {
  const activeTab = useUiStore((s) => s.activeTab)

  // Пока пользователь не выбрал тему вручную — следим за системной
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const setSystemTheme = useThemeStore.getState().setSystemTheme
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light')
    }
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [])

  // Вкладка сменилась — начинаем страницу с начала, а не с той высоты, где закончилась прежняя
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [activeTab])

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Suspense fallback={<PageFallback />}>
          <div key={activeTab} className="animate-fade-in-up">
            {activeTab === 'participants' && <ParticipantsPage />}
            {activeTab === 'settings' && <SettingsPage />}
            {activeTab === 'results' && <ResultsPage />}
          </div>
        </Suspense>
      </main>
    </div>
  )
}

/** Пока грузится код отложенной страницы */
function PageFallback() {
  return (
    <div className="animate-fade-in-up rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
      Загружаем…
    </div>
  )
}
