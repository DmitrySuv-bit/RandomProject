// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { EditableText } from './EditableText'
import { setupUiTests } from '@/test/ui'

setupUiTests()

describe('EditableText', () => {
  it('показывает текст; клик открывает поле с прежним значением', () => {
    render(<EditableText value="Иванов" onCommit={vi.fn()} inputLabel="ФИО" />)

    fireEvent.click(screen.getByRole('button', { name: 'Иванов' }))
    expect(screen.getByRole('textbox', { name: 'ФИО' })).toHaveValue('Иванов')
  })

  it('Enter сохраняет новое значение, обрезая пробелы', () => {
    const onCommit = vi.fn()
    render(<EditableText value="Иванов" onCommit={onCommit} inputLabel="ФИО" />)

    fireEvent.click(screen.getByRole('button', { name: 'Иванов' }))
    const input = screen.getByRole('textbox', { name: 'ФИО' })
    fireEvent.change(input, { target: { value: '  Иванов Иван  ' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onCommit).toHaveBeenCalledWith('Иванов Иван')
  })

  it('Escape отменяет правку, а не сохраняет её', () => {
    const onCommit = vi.fn()
    render(<EditableText value="Иванов" onCommit={onCommit} inputLabel="ФИО" />)

    fireEvent.click(screen.getByRole('button', { name: 'Иванов' }))
    const input = screen.getByRole('textbox', { name: 'ФИО' })
    fireEvent.change(input, { target: { value: 'Совсем другое' } })
    fireEvent.keyDown(input, { key: 'Escape' })

    expect(onCommit).not.toHaveBeenCalled()
    // поле закрылось, показано прежнее значение
    expect(screen.getByRole('button', { name: 'Иванов' })).toBeInTheDocument()
  })

  it('пустое и прежнее значение не сохраняются — текст не теряется', () => {
    const onCommit = vi.fn()
    render(<EditableText value="Иванов" onCommit={onCommit} inputLabel="ФИО" />)

    fireEvent.click(screen.getByRole('button', { name: 'Иванов' }))
    const input = screen.getByRole('textbox', { name: 'ФИО' })
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.blur(input)
    fireEvent.click(screen.getByRole('button', { name: 'Иванов' }))
    const again = screen.getByRole('textbox', { name: 'ФИО' })
    fireEvent.change(again, { target: { value: 'Иванов' } })
    fireEvent.blur(again)

    expect(onCommit).not.toHaveBeenCalled()
  })

  it('без onCommit текст нельзя отредактировать; пустое значение показывается заглушкой', () => {
    render(<EditableText value="" inputLabel="Прозвище" fallback="—" />)

    expect(screen.getByRole('button', { name: '—' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '—' }))
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
