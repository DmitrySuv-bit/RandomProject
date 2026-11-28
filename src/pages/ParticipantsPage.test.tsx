// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ParticipantsPage } from './ParticipantsPage'
import { STORAGE_KEY, useAppStore } from '@/stores/app-store'
import { addPeople, cp1251File, setupUiTests } from '@/test/ui'

setupUiTests()

describe('ParticipantsPage', () => {
  it('форма добавляет участника, обрезает пробелы и очищается', () => {
    render(<ParticipantsPage />)

    const name = screen.getByRole('textbox', { name: 'ФИО участника' })
    fireEvent.change(name, { target: { value: '  Иванов Иван  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))

    expect(useAppStore.getState().participants[0]).toMatchObject({
      fullName: 'Иванов Иван',
      // ранг по умолчанию — Старший инженер программист
      position: 'senior-engineer',
      included: true,
    })
    expect(name).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Иванов Иван' })).toBeInTheDocument()
  })

  it('«Заполнить примером» есть только в пустом списке — повторно не доложит дубли', () => {
    render(<ParticipantsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Заполнить примером' }))

    expect(useAppStore.getState().participants).toHaveLength(24)
    expect(screen.queryByRole('button', { name: 'Заполнить примером' })).not.toBeInTheDocument()
  })

  it('импортирует CSV из Excel в Windows-1251: ФИО по-русски, без «мусорных» рангов', async () => {
    render(<ParticipantsPage />)

    const input = screen.getByLabelText('CSV-файл со списком участников')
    Object.defineProperty(input, 'files', { value: [cp1251File()], configurable: true })
    fireEvent.change(input)

    expect(await screen.findByText('Добавлено участников: 1')).toBeInTheDocument()
    expect(useAppStore.getState().participants[0]).toMatchObject({
      fullName: 'Петров Пётр Петрович',
      position: 'programmer',
    })
    // раньше кракозябры «ранга» превращались в свой ранг из мусорных символов
    expect(useAppStore.getState().settings.customPositions).toEqual([])
  })

  it('«Обновить все прозвища» можно отменить — введённые вручную не теряются', () => {
    useAppStore.getState().addParticipants([
      { fullName: 'Иванов', position: 'programmer', nickname: 'Кот' },
      { fullName: 'Петров', position: 'programmer', nickname: 'Пёс' },
    ])
    render(<ParticipantsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Обновить все прозвища' }))

    expect(useAppStore.getState().participants.map((p) => p.nickname)).not.toEqual(['Кот', 'Пёс'])
    expect(screen.getByText('Прозвища обновлены')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Отменить' }))

    expect(useAppStore.getState().participants.map((p) => p.nickname)).toEqual(['Кот', 'Пёс'])
    expect(screen.queryByText('Прозвища обновлены')).not.toBeInTheDocument()
  })

  it('ФИО правится прямо в таблице, галочка исключает из распределения', () => {
    addPeople(['Иванов', 'Петров'])
    render(<ParticipantsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Иванов' }))
    const input = screen.getByRole('textbox', { name: 'ФИО: Иванов' })
    fireEvent.change(input, { target: { value: 'Иванов Иван' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(useAppStore.getState().participants[0]?.fullName).toBe('Иванов Иван')

    const checkbox = screen.getByRole('checkbox', {
      name: 'Участвует в распределении: Иванов Иван',
    })
    fireEvent.click(checkbox)

    expect(useAppStore.getState().participants[0]?.included).toBe(false)
    expect(screen.getByText(/В распределении участвуют/)).toHaveTextContent(
      'В распределении участвуют 1 из 2',
    )
    // статус сохранён
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).state.participants[0].included).toBe(
      false,
    )
  })

  it('ранг участника меняется селектом в строке', () => {
    addPeople(['Иванов'])
    render(<ParticipantsPage />)

    fireEvent.change(screen.getByRole('combobox', { name: 'Ранг: Иванов' }), {
      target: { value: 'chief-engineer' },
    })

    expect(useAppStore.getState().participants[0]?.position).toBe('chief-engineer')
  })
})
