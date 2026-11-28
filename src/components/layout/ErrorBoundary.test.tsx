// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ErrorBoundary } from './ErrorBoundary'
import { STORAGE_KEY, useAppStore } from '@/stores/app-store'
import { setupUiTests } from '@/test/ui'

setupUiTests()

function Bomb(): never {
  throw new Error('взрыв')
}

/** window.location.reload в happy-dom не заглушкаешь spy-ом — подменяем сам объект */
function mockReload(): ReturnType<typeof vi.fn> {
  const reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
  return reload
}

beforeEach(() => {
  // React и сама граница честно пишут перехваченную ошибку в консоль — в тестах это шум
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ErrorBoundary', () => {
  it('ошибка рендера показывает заглушку вместо белого экрана', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Что-то пошло не так')
    expect(screen.getByText('взрыв')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Перезагрузить страницу' })).toBeInTheDocument()
  })

  it('без ошибки дети рендерятся как есть', () => {
    render(
      <ErrorBoundary>
        <p>Всё хорошо</p>
      </ErrorBoundary>,
    )

    expect(screen.getByText('Всё хорошо')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('кнопка перезагрузки перезагружает страницу, данные не трогает', () => {
    const reload = mockReload()
    useAppStore.getState().addParticipant({ fullName: 'Иванов', position: 'programmer' })
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Перезагрузить страницу' }))

    expect(reload).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })

  it('сброс удаляет сохранённые данные и перезагружает — два клика, как любое опасное действие', () => {
    const reload = mockReload()
    useAppStore.getState().addParticipant({ fullName: 'Иванов', position: 'programmer' })
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Сбросить данные' }))
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Точно сбросить?' }))
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
