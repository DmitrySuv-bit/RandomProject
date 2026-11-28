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

describe('TeamSettingsCard — количество команд', () => {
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

describe('TeamSettingsCard — названия команд', () => {
  const namesButton = (): HTMLButtonElement =>
    screen.getByRole('button', { name: 'Изменить названия команд' })

  /** Две команды с готовым результатом — названиям есть что перебрасывать */
  function withResult(): void {
    addPeople(['Иванов', 'Петров'])
    state().setTeamCount(2)
    state().runDistribution()
  }

  it('полей названий в настройках больше нет', () => {
    withResult()
    render(<TeamSettingsCard />)

    expect(screen.queryByRole('textbox', { name: /Название команды/ })).not.toBeInTheDocument()
  })

  it('пока нет результата — кнопка выключена, ничего не меняет и объясняет, что делать', () => {
    addPeople(['Иванов', 'Петров'])
    const before = state().settings.teamNames
    render(<TeamSettingsCard />)

    expect(namesButton()).toBeDisabled()
    expect(namesButton()).toHaveAttribute(
      'title',
      'Команды ещё не распределены — нажмите «Распределить» на вкладке «Результат»',
    )

    fireEvent.click(namesButton())

    expect(state().settings.teamNames).toBe(before)
  })

  it('«Изменить названия команд» перебрасывает названия в настройках и в готовом результате', () => {
    withResult()
    const before = {
      settings: [...state().settings.teamNames],
      result: state().result!.teams.map((team) => team.name),
    }
    render(<TeamSettingsCard />)

    expect(namesButton()).toBeEnabled()
    expect(namesButton()).toHaveAttribute(
      'title',
      expect.stringContaining('Действие можно отменить'),
    )
    fireEvent.click(namesButton())

    const after = state()
    expect(after.settings.teamNames).not.toEqual(before.settings)
    expect(after.result!.teams.map((team) => team.name)).not.toEqual(before.result)
    // команды зовутся одинаково в настройках и на странице результата
    expect(after.result!.teams.map((team) => team.name)).toEqual(after.settings.teamNames)
    expect(screen.getByText('Названия команд изменены')).toBeInTheDocument()
  })

  it('«Изменить названия команд» отменяется — заданные вручную не теряются', () => {
    withResult()
    state().setTeamName(0, 'Орлы')
    const settingsNames = [...state().settings.teamNames]
    const resultNames = state().result!.teams.map((team) => team.name)
    render(<TeamSettingsCard />)

    fireEvent.click(namesButton())

    expect(state().settings.teamNames).not.toEqual(settingsNames)
    fireEvent.click(screen.getByRole('button', { name: 'Отменить' }))

    expect(state().settings.teamNames).toEqual(settingsNames)
    expect(state().result!.teams.map((team) => team.name)).toEqual(resultNames)
    expect(screen.queryByText('Названия команд изменены')).not.toBeInTheDocument()
  })
})
