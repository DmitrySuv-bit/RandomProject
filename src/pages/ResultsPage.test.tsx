// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ResultsPage } from './ResultsPage'
import { useAppStore } from '@/stores/app-store'
import { useUiStore } from '@/stores/ui-store'
import { addPeople, setupUiTests } from '@/test/ui'

setupUiTests()

const state = () => useAppStore.getState()
const result = () => state().result!
const teamIndexOf = (participantId: string): number =>
  result().teams.findIndex((team) => team.memberIds.includes(participantId))

/** Нажать «Распределить» и дождаться, пока результат появится в сторе */
async function distribute(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: 'Распределить' }))
  await waitFor(() => expect(state().result).not.toBeNull())
}

/** Четыре участника, две команды, результат готов */
async function twoEvenTeams(): Promise<ReturnType<typeof addPeople>> {
  const people = addPeople(['Иванов', 'Петров', 'Сидоров', 'Козлов'])
  state().setTeamCount(2)
  render(<ResultsPage />)
  await distribute()
  return people
}

describe('ResultsPage — пустое состояние и блокировки', () => {
  it('пока некого распределять — подсказка и переход к участникам', () => {
    render(<ResultsPage />)

    expect(screen.getByText('Пока некого распределять')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Экспорт CSV' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Перейти к участникам' }))
    expect(useUiStore.getState().activeTab).toBe('participants')
  })

  it('когда распределить нельзя — кнопка выключена, причины объяснены', () => {
    addPeople(['Иванов'])
    state().setTeamCount(2)
    render(<ResultsPage />)

    expect(screen.getByRole('button', { name: 'Распределить' })).toBeDisabled()
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Распределение сейчас невозможно')
    expect(alert).toHaveTextContent('Участников в распределении (1) меньше, чем команд (2)')
    expect(alert).toHaveTextContent('Исправьте настройки на вкладке «Настройки»')
  })

  it('два закрепления за несуществующей командой — две разные строки с именами', () => {
    const [ivan, petr] = addPeople(['Иванов', 'Петров', 'Сидоров'])
    state().setTeamCount(3)
    state().addRule({ type: 'pin', participantId: ivan!.id, teamIndex: 2 })
    state().addRule({ type: 'pin', participantId: petr!.id, teamIndex: 2 })
    state().setTeamCount(2)
    render(<ResultsPage />)

    const items = within(screen.getByRole('alert')).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent(
      'Закрепление «Иванов» за «Командой 3» невыполнимо: команд всего 2',
    )
    expect(items[1]).toHaveTextContent(
      'Закрепление «Петров» за «Командой 3» невыполнимо: команд всего 2',
    )
  })
})

describe('ResultsPage — распределение', () => {
  it('«Распределить» собирает команды поровну и запоминает выпавшие названия', async () => {
    await twoEvenTeams()

    expect(result().teams.map((team) => team.memberIds.length)).toEqual([2, 2])
    const names = state().settings.teamNames
    expect(names).toHaveLength(2)
    for (const name of names) expect(name).toMatch(/^[А-ЯЁ][а-яё]+ [а-яё]+$/)
    for (const name of names) expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Перераспределить' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Команды · 2' })).toBeInTheDocument()
  })

  it('пока идёт расчёт, кнопка занята: повторный клик ничего не запускает', async () => {
    addPeople(['Иванов', 'Петров', 'Сидоров', 'Козлов'])
    state().setTeamCount(2)
    render(<ResultsPage />)

    const button = screen.getByRole('button', { name: 'Распределить' })
    fireEvent.click(button)
    // сразу за первым — второй клик по уже занятой кнопке
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    fireEvent.click(button)
    expect(state().result).toBeNull()

    await waitFor(() => expect(state().result).not.toBeNull())
    await waitFor(() => expect(button).toBeEnabled())
    expect(button).toHaveAttribute('aria-busy', 'false')
    // расчёт был один: составы на месте, никто не потерялся
    expect(result().teams.flatMap((team) => team.memberIds)).toHaveLength(4)
  })

  it('изменение участников помечает результат устаревшим; перераспределение снимяет баннер', async () => {
    await twoEvenTeams()

    addPeople(['Новый'])
    expect(await screen.findByText('Настройки или участники изменились')).toBeInTheDocument()

    const buttons = screen.getAllByRole('button', { name: 'Перераспределить' })
    expect(buttons).toHaveLength(2)
    fireEvent.click(buttons[0]!)
    await waitFor(() =>
      expect(screen.queryByText('Настройки или участники изменились')).not.toBeInTheDocument(),
    )

    expect(result().teams.flatMap((team) => team.memberIds)).toHaveLength(5)
  })
})

describe('ResultsPage — ручные переносы', () => {
  it('список на карточке переносит участника в другую команду', async () => {
    const [ivan] = await twoEvenTeams()
    const from = teamIndexOf(ivan!.id)
    const target = result().teams[1 - from]!

    fireEvent.change(screen.getByLabelText('Перенести «Иванов» в команду'), {
      target: { value: target.id },
    })

    expect(teamIndexOf(ivan!.id)).toBe(1 - from)
  })

  it('в одной команде список не нужен', async () => {
    addPeople(['Иванов', 'Петров'])
    state().setTeamCount(1)
    render(<ResultsPage />)
    await distribute()

    expect(screen.queryByRole('combobox', { name: /Перенести/ })).not.toBeInTheDocument()
  })

  it('ручной перенос за границы размера отмечается в отчёте и на карточке', async () => {
    const [ivan] = await twoEvenTeams()
    const from = teamIndexOf(ivan!.id)

    fireEvent.change(screen.getByLabelText('Перенести «Иванов» в команду'), {
      target: { value: result().teams[1 - from]!.id },
    })

    // «поровну» для четырёх в двух командах — ровно 2; стало 1 и 3
    const warning = screen.getByText(/размер вышел за границы/)
    expect(warning).toHaveTextContent('В команде должно быть ровно 2')
    expect(warning).toHaveTextContent('(1)')
    expect(warning).toHaveTextContent('(3)')
    expect(screen.getByTitle(/Меньше минимума: в команде должно быть ровно 2/)).toBeInTheDocument()
    expect(screen.getByTitle(/Больше максимума: в команде должно быть ровно 2/)).toBeInTheDocument()
  })

  it('«Изменить названия команд» отменяется — заданные вручную не теряются', async () => {
    await twoEvenTeams()
    state().setTeamName(0, 'Орлы')
    const settingsNames = [...state().settings.teamNames]
    const resultNames = result().teams.map((team) => team.name)

    fireEvent.click(screen.getByRole('button', { name: 'Изменить названия команд' }))

    expect(state().settings.teamNames).not.toEqual(settingsNames)
    fireEvent.click(screen.getByRole('button', { name: 'Отменить' }))

    expect(state().settings.teamNames).toEqual(settingsNames)
    expect(result().teams.map((team) => team.name)).toEqual(resultNames)
    expect(screen.queryByText('Названия команд изменены')).not.toBeInTheDocument()
  })

  it('поиск подсвечивает совпадения в карточках и считает их', async () => {
    const [ivan] = await twoEvenTeams()
    const search = screen.getByRole('searchbox', { name: 'Поиск участника по ФИО' })

    fireEvent.change(search, { target: { value: 'Ива' } })

    expect(screen.getByTitle('Найдено: 1')).toBeInTheDocument()
    const chip = document.querySelector(`[data-participant-id="${ivan!.id}"]`)
    expect(chip).toHaveClass('ring-amber-400')

    fireEvent.keyDown(search, { key: 'Escape' })
    expect(search).toHaveValue('')
    expect(document.querySelector(`[data-participant-id="${ivan!.id}"]`)).not.toHaveClass(
      'ring-amber-400',
    )
  })

  it('исключённый остаётся в своей команде затемнённым с пометкой — до перераспределения', async () => {
    const [, , , kozlov] = await twoEvenTeams()

    state().setParticipantIncluded(kozlov!.id, false)

    expect(await screen.findByText('не участвует')).toBeInTheDocument()
    expect(teamIndexOf(kozlov!.id)).toBeGreaterThanOrEqual(0)
  })

  it('«раздельно» для группы не ругается на исключённых, которых нет ни в одной команде', async () => {
    // раньше двое исключённых «встречались» в пустой команде и давали ложное нарушение
    const [ivan, , , kozlov, novikov] = addPeople([
      'Иванов',
      'Петров',
      'Сидоров',
      'Козлов',
      'Новиков',
    ])
    state().setParticipantIncluded(kozlov!.id, false)
    state().setParticipantIncluded(novikov!.id, false)
    state().setTeamCount(2)
    state().addRule({
      type: 'group-separate',
      memberIds: [ivan!.id, kozlov!.id, novikov!.id],
    })
    render(<ResultsPage />)
    await distribute()

    const ruleLine = await screen.findByText(/в разных командах/)
    // правило выполнено: у него нет текста нарушения, а сводка говорит «все выполнены»
    expect(ruleLine.closest('li')).not.toHaveTextContent('в одной команде')
    expect(screen.getByText('все выполнены (1)')).toBeInTheDocument()
  })
})

/**
 * Подложенная раскладка: карточки команд рядом (320 px), карточки участников
 * одна под другой. happy-dom не считает геометрию — без этого датчик не знает,
 * где что лежит.
 */
function mockLayout(): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const make = (left: number, top: number, width: number, height: number): DOMRect =>
      ({
        x: left,
        y: top,
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        toJSON: () => ({}),
      }) as DOMRect
    const teams = state().result?.teams ?? []
    const teamId = this.dataset.teamId
    if (teamId) {
      const index = teams.findIndex((team) => team.id === teamId)
      return make(index * 320, 0, 300, 400)
    }
    const participantId = this.dataset.participantId
    if (participantId) {
      const teamIndex = teams.findIndex((team) => team.memberIds.includes(participantId))
      const row = teams[teamIndex]?.memberIds.indexOf(participantId) ?? 0
      return make(teamIndex * 320 + 16, 60 + row * 58, 268, 52)
    }
    return make(0, 0, 0, 0)
  })
}

/** Датчик подключает обработчик клавиш на следующем тике после старта перетаскивания */
async function nextTick(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

describe('ResultsPage — перенос с клавиатуры', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('пробел берёт карточку за ручку, стрелка несёт в соседнюю команду, пробел ставит', async () => {
    const [ivan] = await twoEvenTeams()
    const from = teamIndexOf(ivan!.id)
    mockLayout()

    const handle = screen.getByRole('button', { name: /^Перенести Иванов/ })
    // за ручку можно взяться с клавиатуры: это фокусируемая кнопка с инструкцией для скринридера
    expect(handle).not.toHaveAttribute('tabindex', '-1')
    expect(handle).toHaveAttribute('aria-describedby')
    expect(document.getElementById(handle.getAttribute('aria-describedby')!)).toHaveTextContent(
      'нажмите пробел или Enter',
    )

    handle.focus()
    await act(async () => {
      fireEvent.keyDown(handle, { code: 'Space', key: ' ' })
    })
    expect(handle).toHaveAttribute('aria-pressed', 'true')
    // живая область скринридера объявляет, что происходит с карточкой
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Иванов/))
    await nextTick()

    await act(async () => {
      fireEvent.keyDown(handle, {
        code: from === 0 ? 'ArrowRight' : 'ArrowLeft',
        key: from === 0 ? 'ArrowRight' : 'ArrowLeft',
      })
    })
    expect(teamIndexOf(ivan!.id)).toBe(from)
    // пока не поставили: карточка визуально уехала к центру соседней команды (шаг раскладки — 320 px)
    const movedChip = document.querySelector<HTMLElement>(`[data-participant-id="${ivan!.id}"]`)
    expect(movedChip?.style.transform).toBe(`translate3d(${from === 0 ? '' : '-'}320px, 0px, 0)`)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/перемещается/))

    await act(async () => {
      fireEvent.keyDown(handle, { code: 'Space', key: ' ' })
    })

    expect(teamIndexOf(ivan!.id)).toBe(1 - from)
    // перенос завершён: ни одна ручка больше не «зажата»
    expect(document.querySelector('[aria-pressed="true"]')).toBeNull()
    expect(await screen.findByText(/Иванов перенесён/)).toBeInTheDocument()
    // никто не потерялся и не задублировался
    expect(result().teams.flatMap((team) => team.memberIds)).toHaveLength(4)
  })

  it('клавиатура без code (экранная, виртуальная): пробел и стрелки всё равно работают', async () => {
    // dnd-kit различает клавиши только по code — без поправки такой перенос не заводился
    const [ivan] = await twoEvenTeams()
    const from = teamIndexOf(ivan!.id)
    mockLayout()

    const handle = screen.getByRole('button', { name: /^Перенести Иванов/ })
    handle.focus()
    await act(async () => {
      fireEvent.keyDown(handle, { key: ' ', code: '' })
    })
    expect(handle).toHaveAttribute('aria-pressed', 'true')
    await nextTick()
    await act(async () => {
      fireEvent.keyDown(handle, { key: from === 0 ? 'ArrowRight' : 'ArrowLeft', code: '' })
    })
    await act(async () => {
      fireEvent.keyDown(handle, { key: ' ', code: '' })
    })

    expect(teamIndexOf(ivan!.id)).toBe(1 - from)
    expect(result().teams.flatMap((team) => team.memberIds)).toHaveLength(4)
  })

  it('Escape отменяет перенос: участник остаётся на месте', async () => {
    const [ivan] = await twoEvenTeams()
    const from = teamIndexOf(ivan!.id)
    mockLayout()

    const handle = screen.getByRole('button', { name: /^Перенести Иванов/ })
    handle.focus()
    await act(async () => {
      fireEvent.keyDown(handle, { code: 'Space', key: ' ' })
    })
    // живая область скринридера объявляет, что происходит с карточкой
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Иванов/))
    await nextTick()
    await act(async () => {
      fireEvent.keyDown(handle, {
        code: from === 0 ? 'ArrowRight' : 'ArrowLeft',
        key: from === 0 ? 'ArrowRight' : 'ArrowLeft',
      })
    })
    await act(async () => {
      fireEvent.keyDown(handle, { code: 'Escape', key: 'Escape' })
    })

    expect(teamIndexOf(ivan!.id)).toBe(from)
    expect(await screen.findByText('Перенос Иванов отменён')).toBeInTheDocument()
  })
})
