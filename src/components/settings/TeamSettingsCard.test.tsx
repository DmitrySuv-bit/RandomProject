// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { TeamSettingsCard } from './TeamSettingsCard'
import { useAppStore } from '@/stores/app-store'
import { addPeople, setupUiTests } from '@/test/ui'

setupUiTests()

const state = () => useAppStore.getState()
const summary = (): HTMLElement => screen.getByRole('status')

describe('TeamSettingsCard — сводка размеров', () => {
  it.each([
    { count: 4, teams: 2, expected: '2 команды по 2 человека' },
    { count: 5, teams: 2, expected: '2 команды — 1 по 3 человека и 1 по 2 человека' },
    { count: 21, teams: 21, expected: '21 команда по 1 человеку' },
    { count: 22, teams: 2, expected: '2 команды по 11 человек' },
    { count: 1, teams: 1, expected: '1 команда по 1 человеку' },
    { count: 101, teams: 5, expected: '5 команд — 1 по 21 человеку и 4 по 20 человек' },
  ])('$count участников, $teams команд → «$expected»', ({ count, teams, expected }) => {
    addPeople(Array.from({ length: count }, (_, i) => `У${i}`))
    state().setTeamCount(teams)
    render(<TeamSettingsCard />)

    expect(summary()).toHaveTextContent(expected)
  })

  it('исключённые не считаются: расчёт только по участвующим', () => {
    const [, , , kozlov] = addPeople(['Иванов', 'Петров', 'Сидоров', 'Козлов'])
    state().setParticipantIncluded(kozlov!.id, false)
    render(<TeamSettingsCard />)

    expect(summary()).toHaveTextContent('2 команды — 1 по 2 человека и 1 по 1 человеку')
    expect(screen.getByText(/В распределении участвуют 3 из 4/)).toBeInTheDocument()
  })
})

describe('TeamSettingsCard — режим размера', () => {
  it('переключается кликом', () => {
    render(<TeamSettingsCard />)

    fireEvent.click(screen.getByRole('radio', { name: 'Границы' }))

    expect(state().settings.sizingMode).toBe('limits')
    expect(screen.getByRole('radio', { name: 'Границы' })).toBeChecked()
  })

  it('стрелки переключают режим и переносят фокус; в таб попадает только выбранный', () => {
    render(<TeamSettingsCard />)
    const even = screen.getByRole('radio', { name: 'Поровну' })
    const limits = screen.getByRole('radio', { name: 'Границы' })

    // одна группа — один таб-стоп
    expect(even).toHaveAttribute('tabindex', '0')
    expect(limits).toHaveAttribute('tabindex', '-1')

    even.focus()
    fireEvent.keyDown(even, { key: 'ArrowRight' })

    expect(state().settings.sizingMode).toBe('limits')
    expect(document.activeElement).toBe(limits)
    expect(limits).toHaveAttribute('tabindex', '0')

    fireEvent.keyDown(limits, { key: 'ArrowLeft' })

    expect(state().settings.sizingMode).toBe('even')
    expect(document.activeElement).toBe(even)
  })

  it('границы размеров правятся и при перевороте сортируются', () => {
    render(<TeamSettingsCard />)
    fireEvent.click(screen.getByRole('radio', { name: 'Границы' }))

    const min = screen.getByRole('spinbutton', { name: 'Минимум участников в команде' })
    fireEvent.change(min, { target: { value: '8' } })
    fireEvent.blur(min)

    expect(state().settings.minSize).toBe(8)
    expect(state().settings.maxSize).toBe(10)
    expect(min).toHaveValue(8)
  })
})

describe('TeamSettingsCard — названия команд', () => {
  it('блок свёрнут; открывается и показывает по полю на команду', () => {
    state().setTeamCount(3)
    render(<TeamSettingsCard />)

    const toggle = screen.getByRole('button', { name: /Названия команд/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('textbox', { name: /Название команды/ })).not.toBeInTheDocument()

    fireEvent.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('textbox', { name: /Название команды/ })).toHaveLength(3)
    expect(screen.getByRole('textbox', { name: 'Название команды 2' })).toHaveAttribute(
      'placeholder',
      'Случайное',
    )
  })

  it('название сохраняется в настройках и сразу попадает в готовый результат', () => {
    addPeople(['Иванов', 'Петров'])
    state().setTeamCount(2)
    state().setResult({
      teams: [
        { id: 't1', name: 'Дикие выдры', memberIds: ['p1'] },
        { id: 't2', name: 'Огненные капибары', memberIds: ['p2'] },
      ],
      createdAt: 0,
    })
    render(<TeamSettingsCard />)
    fireEvent.click(screen.getByRole('button', { name: /Названия команд/ }))

    const first = screen.getByRole('textbox', { name: 'Название команды 1' })
    fireEvent.change(first, { target: { value: 'Орлы' } })

    expect(state().settings.teamNames).toEqual(['Орлы', ''])
    expect(state().result?.teams.map((team) => team.name)).toEqual(['Орлы', 'Огненные капибары'])
    expect(screen.getByRole('button', { name: /задано 1 из 2/ })).toBeInTheDocument()
  })

  it('число команд меняется полем и пересчитывает сводку', () => {
    addPeople(['Иванов', 'Петров', 'Сидоров'])
    render(<TeamSettingsCard />)

    const count = screen.getByRole('spinbutton', { name: 'Количество команд' })
    count.focus()
    fireEvent.change(count, { target: { value: '3' } })
    fireEvent.keyDown(count, { key: 'Enter' })

    expect(state().settings.teamCount).toBe(3)
    expect(summary()).toHaveTextContent('3 команды по 1 человеку')
  })

  it('когда команд больше, чем участников, — предупреждение', () => {
    addPeople(['Иванов'])
    render(<TeamSettingsCard />)

    expect(summary()).toHaveTextContent('Команд больше, чем участников')
  })
})
