// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ThemeToggle } from './ThemeToggle'
import { useThemeStore } from '@/stores/theme-store'
import { setupUiTests } from '@/test/ui'

setupUiTests()

/** Системная тема по выбору теста: matchMedia в happy-dom всегда отвечает «светлая» */
function mockSystemTheme(dark: boolean): void {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: query.includes('dark') && dark,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  )
  // стор уже создан с прежней «системой» — заново берём тему из новой
  useThemeStore.getState().setThemeMode('system')
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ThemeToggle', () => {
  it('в режиме «как в системе» значок показывает фактическую тему и отметку «авто»', () => {
    render(<ThemeToggle />)

    const toggle = screen.getByRole('button', { name: /Тема как в системе \(сейчас светлая\)/ })
    expect(toggle).toHaveTextContent('А')
    expect(document.documentElement).not.toHaveClass('dark')
  })

  it('клик включает тёмную, второй клик возвращается к системной', () => {
    render(<ThemeToggle />)

    fireEvent.click(screen.getByRole('button', { name: /Включить тёмную тему/ }))
    expect(document.documentElement).toHaveClass('dark')
    expect(useThemeStore.getState()).toMatchObject({ theme: 'dark', mode: 'dark' })
    expect(screen.getByRole('button')).not.toHaveTextContent('А')

    // светлая совпадает с системной — снова следуем системе
    fireEvent.click(screen.getByRole('button', { name: /Включить светлую тему/ }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(useThemeStore.getState()).toMatchObject({ theme: 'light', mode: 'system' })
    expect(screen.getByRole('button')).toHaveTextContent('А')
  })

  it('при тёмной системной теме первый клик включает светлую', () => {
    mockSystemTheme(true)
    render(<ThemeToggle />)

    expect(useThemeStore.getState()).toMatchObject({ theme: 'dark', mode: 'system' })
    fireEvent.click(screen.getByRole('button', { name: /Включить светлую тему/ }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(useThemeStore.getState()).toMatchObject({ theme: 'light', mode: 'light' })

    fireEvent.click(screen.getByRole('button', { name: /Включить тёмную тему/ }))
    expect(document.documentElement).toHaveClass('dark')
    expect(useThemeStore.getState().mode).toBe('system')
  })

  it('выбор запоминается: после перезагрузки страницы тема берётся из сохранения', async () => {
    mockSystemTheme(true)
    render(<ThemeToggle />)
    fireEvent.click(screen.getByRole('button', { name: /Включить светлую тему/ }))

    vi.resetModules()
    const { useThemeStore: fresh } = await import('@/stores/theme-store')

    expect(fresh.getState()).toMatchObject({ theme: 'light', mode: 'light' })
  })

  it('в режиме «система» после перезагрузки верим системе, а не устаревшей сохранённой теме', async () => {
    mockSystemTheme(false)
    const { useThemeStore: first } = await import('@/stores/theme-store')
    first.getState().setThemeMode('system')
    // пока страница была закрыта, система переключилась на тёмную
    mockSystemTheme(true)

    vi.resetModules()
    const { useThemeStore: fresh } = await import('@/stores/theme-store')

    expect(fresh.getState()).toMatchObject({ theme: 'dark', mode: 'system' })
  })
})
