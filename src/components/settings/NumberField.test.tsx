// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { NumberField } from './NumberField'
import { setupUiTests } from '@/test/ui'

setupUiTests()

describe('NumberField', () => {
  it('правки копятся локально и уходят наружу только по blur или Enter', () => {
    const onCommit = vi.fn()
    render(<NumberField value={5} onCommit={onCommit} min={1} max={10} ariaLabel="Число" />)

    const input = screen.getByRole('spinbutton', { name: 'Число' })
    fireEvent.change(input, { target: { value: '7' } })
    expect(onCommit).not.toHaveBeenCalled()

    fireEvent.blur(input)
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(7)
  })

  it('Enter фиксирует значение', () => {
    const onCommit = vi.fn()
    render(<NumberField value={5} onCommit={onCommit} min={1} max={10} ariaLabel="Число" />)

    const input = screen.getByRole('spinbutton', { name: 'Число' })
    // как у пользователя: поле в фокусе, Enter забирает фокус и сохраняет
    input.focus()
    fireEvent.change(input, { target: { value: '9' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onCommit).toHaveBeenCalledExactlyOnceWith(9)
    expect(document.activeElement).not.toBe(input)
  })

  it('значение за границами обрезается, мусор возвращает прежнее', () => {
    const onCommit = vi.fn()
    render(<NumberField value={5} onCommit={onCommit} min={1} max={10} ariaLabel="Число" />)

    const input = screen.getByRole('spinbutton', { name: 'Число' })
    fireEvent.change(input, { target: { value: '99' } })
    fireEvent.blur(input)
    expect(onCommit).toHaveBeenLastCalledWith(10)

    fireEvent.change(input, { target: { value: 'abc' } })
    fireEvent.blur(input)
    expect(onCommit).toHaveBeenCalledTimes(1)
    // мусор не сохраняется: поле возвращает актуальное значение (родитель его не менял — это 5)
    expect(input).toHaveValue(5)
  })
})
