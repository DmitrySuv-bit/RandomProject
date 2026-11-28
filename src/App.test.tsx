// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import App from './App'
import { ErrorBoundary } from '@/components/layout/ErrorBoundary'
import { useAppStore } from '@/stores/app-store'
import { setupUiTests } from '@/test/ui'

setupUiTests()

afterEach(() => {
  vi.restoreAllMocks()
})

describe('App', () => {
  it('переключает вкладки; каждая начинается с начала страницы', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    render(<App />)
    expect(screen.getByRole('heading', { name: /Участники/ })).toBeInTheDocument()
    scrollTo.mockClear()

    fireEvent.click(screen.getByRole('button', { name: 'Настройки' }))
    expect(screen.getByRole('heading', { name: 'Настройки' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Участники/ })).not.toBeInTheDocument()
    // раньше прокрутка оставалась на той же высоте, что и на прежней вкладке
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 })

    // страница результата грузится лениво и появляется после загрузки
    fireEvent.click(screen.getByRole('button', { name: 'Результат' }))
    expect(await screen.findByRole('heading', { name: 'Результат' })).toBeInTheDocument()
    expect(scrollTo).toHaveBeenCalledTimes(2)
  })

  it('ошибка внутри приложения показывает заглушку, а не белый экран', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    // сохранение, повреждённое сторонним кодом: участников нет вовсе
    useAppStore.setState({ participants: null as unknown as [] })

    render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Что-то пошло не так')
    expect(screen.queryByRole('heading', { name: /Рандомайзер команд/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Перезагрузить страницу' })).toBeInTheDocument()
  })
})
