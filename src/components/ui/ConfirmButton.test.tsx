// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { ConfirmDangerButton, ConfirmIconButton } from './ConfirmButton'
import { setupUiTests } from '@/test/ui'

setupUiTests()

describe('подтверждение в два клика', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('первый клик просит подтверждение, второй выполняет действие', () => {
    const onConfirm = vi.fn()
    render(<ConfirmDangerButton onConfirm={onConfirm} label="Сбросить всё" confirmLabel="Точно?" />)

    fireEvent.click(screen.getByRole('button', { name: 'Сбросить всё' }))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Точно?' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Точно?' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Сбросить всё' })).toBeInTheDocument()
  })

  it('Esc и клик вне кнопки сбрасывают подтверждение', () => {
    const onConfirm = vi.fn()
    render(
      <div>
        <ConfirmDangerButton onConfirm={onConfirm} label="Сбросить всё" confirmLabel="Точно?" />
        <button type="button">Соседняя</button>
      </div>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Сбросить всё' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByRole('button', { name: 'Сбросить всё' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Сбросить всё' }))
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Соседняя' }))
    expect(screen.getByRole('button', { name: 'Сбросить всё' })).toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('подтверждение само сбрасывается через 3 секунды', () => {
    vi.useFakeTimers()
    const onConfirm = vi.fn()
    render(<ConfirmDangerButton onConfirm={onConfirm} label="Сбросить всё" confirmLabel="Точно?" />)

    fireEvent.click(screen.getByRole('button', { name: 'Сбросить всё' }))
    act(() => {
      vi.advanceTimersByTime(3100)
    })

    expect(screen.getByRole('button', { name: 'Сбросить всё' })).toBeInTheDocument()
  })

  it('иконка удаления меняет подпись на «подтвердить», отключённая кнопка не реагирует', () => {
    const onConfirm = vi.fn()
    render(
      <>
        <ConfirmIconButton
          onConfirm={onConfirm}
          title="Удалить"
          ariaLabel="Удалить Иванова"
          icon={<span>🗑</span>}
        />
        <ConfirmIconButton
          onConfirm={onConfirm}
          title="Занято"
          ariaLabel="Удалить занятый ранг"
          icon={<span>🗑</span>}
          disabled
        />
      </>,
    )

    const blocked = screen.getByRole('button', { name: 'Удалить занятый ранг' })
    expect(blocked).toBeDisabled()
    fireEvent.click(blocked)
    expect(onConfirm).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Удалить Иванова' }))
    fireEvent.click(screen.getByRole('button', { name: 'Подтвердить: Удалить Иванова' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})
