import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { STORAGE_KEY } from '@/stores/app-store'
import { ConfirmDangerButton } from '@/components/ui/ConfirmButton'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

/**
 * Страховка от «белого экрана». Ошибка рендера — например, из-за повреждённого
 * сохранения в localStorage — показывает понятную заглушку с кнопками
 * перезагрузки и сброса данных вместо пустой страницы.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Ошибка интерфейса:', error, info.componentStack)
  }

  private handleReload = (): void => {
    window.location.reload()
  }

  /** Удаляет сохранённые данные и перезапускает приложение с чистого листа */
  private handleReset = (): void => {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* хранилище недоступно — перезагрузка всё равно перезапустит приложение */
    }
    window.location.reload()
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div
        role="alert"
        className="mx-auto mt-16 max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-500/40 dark:bg-slate-900"
      >
        <div
          aria-hidden="true"
          className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400"
        >
          <TriangleAlert className="size-7" />
        </div>
        <h1 className="mt-4 text-lg font-semibold">Что-то пошло не так</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Интерфейс столкнулся с ошибкой. Обычно помогает перезагрузка; если нет — сбросьте
          сохранённые данные: участники, настройки и результат будут удалены.
        </p>
        {error.message && (
          <details className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-left text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <summary className="cursor-pointer select-none">Технические подробности</summary>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono">{error.message}</pre>
          </details>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={this.handleReload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition-all duration-150 hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 active:scale-[0.98]"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Перезагрузить страницу
          </button>
          <ConfirmDangerButton
            onConfirm={this.handleReset}
            label="Сбросить данные"
            confirmLabel="Точно сбросить?"
          />
        </div>
      </div>
    )
  }
}
