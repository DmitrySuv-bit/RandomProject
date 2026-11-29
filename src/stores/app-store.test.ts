import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GOD_POSITION_ID,
  POSITION_IDS,
  resolveParticipantPositions,
  resolvePositions,
} from '@/domain/positions'
import { participantsToCsv } from '@/domain/export'
import { countPositionUsage, describeRule } from '@/domain/rules'
import { DEFAULT_SETTINGS, useAppStore } from './app-store'

function resetState() {
  useAppStore.setState({
    participants: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    result: null,
  })
}

beforeEach(resetState)

describe('участники', () => {
  it('addParticipant добавляет участника и обрезает пробелы', () => {
    const id = useAppStore.getState().addParticipant({
      fullName: '  Иванов Иван  ',
      position: 'lead-engineer',
    })
    expect(id).toBeTruthy()
    const participant = useAppStore.getState().participants[0]!
    expect(participant.fullName).toBe('Иванов Иван')
    expect(participant.position).toBe('lead-engineer')
    // прозвище сгенерировано автоматически: «Прилагательное животное»
    expect(participant.nickname).toMatch(/^[А-ЯЁ][а-яё]+ [а-яё]+$/)
    expect(participant.id).toBe(id)
  })

  it('addParticipant сохраняет переданное прозвище', () => {
    const id = useAppStore
      .getState()
      .addParticipant({ fullName: 'Иванов Иван', position: 'programmer', nickname: ' Дикая утка ' })
    const participant = useAppStore.getState().participants[0]!
    expect(participant.id).toBe(id)
    expect(participant.nickname).toBe('Дикая утка')
  })

  it('addParticipants выдаёт уникальные автопрозвища', () => {
    const items = Array.from({ length: 20 }, (_, i) => ({
      fullName: `Участник ${i + 1}`,
      position: 'lead-engineer' as const,
    }))
    useAppStore.getState().addParticipants(items)
    const nicknames = useAppStore.getState().participants.map((p) => p.nickname)
    expect(new Set(nicknames).size).toBe(20)
  })

  it('addParticipant игнорирует пустое имя', () => {
    expect(
      useAppStore.getState().addParticipant({ fullName: '   ', position: 'programmer' }),
    ).toBeUndefined()
    expect(useAppStore.getState().participants).toHaveLength(0)
  })

  it('addParticipants пропускает пустые имена', () => {
    const added = useAppStore.getState().addParticipants([
      { fullName: 'А', position: 'programmer' },
      { fullName: '  ', position: 'engineer' },
      { fullName: 'Б', position: 'chief-engineer' },
    ])
    expect(added).toBe(2)
    expect(useAppStore.getState().participants).toHaveLength(2)
  })

  it('removeParticipant удаляет связанные правила и вычищает участника из результата', () => {
    const { addParticipant, addRule, setResult, removeParticipant } = useAppStore.getState()
    const a = addParticipant({ fullName: 'А', position: 'programmer' })!
    const b = addParticipant({ fullName: 'Б', position: 'programmer' })!
    addRule({ type: 'together', a, b })
    addRule({ type: 'level-cap', position: 'programmer', maxPerTeam: 2 })
    setResult({
      teams: [{ id: 't1', name: 'Команда 1', memberIds: [a, b] }],
      createdAt: 0,
    })

    removeParticipant(a)

    const state = useAppStore.getState()
    expect(state.participants.map((p) => p.id)).toEqual([b])
    // парное правило удалено вместе с участником, level-cap остался
    expect(state.settings.rules).toHaveLength(1)
    expect(state.settings.rules[0]!.type).toBe('level-cap')
    expect(state.result?.teams[0]!.memberIds).toEqual([b])
  })

  it('updateParticipant меняет поля', () => {
    const id = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    useAppStore
      .getState()
      .updateParticipant(id, { nickname: 'Дикая утка', position: 'chief-engineer' })
    const participant = useAppStore.getState().participants[0]!
    expect(participant.nickname).toBe('Дикая утка')
    expect(participant.position).toBe('chief-engineer')
  })

  it('regenerateNickname даёт новое прозвище без конфликтов с другими', () => {
    const ids = [1, 2, 3].map((i) =>
      useAppStore.getState().addParticipant({ fullName: `Участник ${i}`, position: 'programmer' })!,
    )
    const others = useAppStore
      .getState()
      .participants.filter((p) => p.id !== ids[0])
      .map((p) => p.nickname)

    useAppStore.getState().regenerateNickname(ids[0])

    const updated = useAppStore.getState().participants.find((p) => p.id === ids[0])!
    expect(updated.nickname).toMatch(/^[А-ЯЁ][а-яё]+ [а-яё]+$/)
    expect(others).not.toContain(updated.nickname)
  })

  it('regenerateAllNicknames делает все прозвища уникальными', () => {
    useAppStore.getState().addParticipants(
      Array.from({ length: 25 }, (_, i) => ({
        fullName: `Участник ${i}`,
        position: 'senior-engineer',
      })),
    )
    useAppStore.getState().regenerateAllNicknames()

    const nicknames = useAppStore.getState().participants.map((p) => p.nickname)
    expect(new Set(nicknames).size).toBe(25)
    for (const nickname of nicknames) {
      expect(nickname).toMatch(/^[А-ЯЁ][а-яё]+ [а-яё]+$/)
    }
  })
})

describe('галочка участия', () => {
  const includedOf = (id: string): boolean | undefined =>
    useAppStore.getState().participants.find((p) => p.id === id)?.included

  it('новый участник участвует в распределении по умолчанию, если не задано иное', () => {
    const { addParticipant } = useAppStore.getState()
    const a = addParticipant({ fullName: 'А', position: 'programmer' })!
    const b = addParticipant({ fullName: 'Б', position: 'programmer', included: false })!
    expect(includedOf(a)).toBe(true)
    expect(includedOf(b)).toBe(false)
  })

  it('массовое добавление и импорт CSV тоже учитывают флаг (по умолчанию — участвует)', () => {
    useAppStore.getState().addParticipants([
      { fullName: 'А', position: 'programmer' },
      { fullName: 'Б', position: 'programmer', included: false },
    ])
    useAppStore.getState().importParticipantsCsv('В;программист\nГ;главный инженер программист')
    expect(useAppStore.getState().participants.map((p) => p.included)).toEqual([
      true,
      false,
      true,
      true,
    ])
  })

  it('setParticipantIncluded снимает и возвращает галочку', () => {
    const id = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!

    useAppStore.getState().setParticipantIncluded(id, false)
    expect(includedOf(id)).toBe(false)

    useAppStore.getState().setParticipantIncluded(id, true)
    expect(includedOf(id)).toBe(true)
  })

  it('setParticipantIncluded игнорирует неизвестного участника и повторное значение', () => {
    const id = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!

    const before = useAppStore.getState()
    useAppStore.getState().setParticipantIncluded(id, true)
    useAppStore.getState().setParticipantIncluded('ghost', false)
    expect(useAppStore.getState()).toBe(before)
  })

  it('setAllParticipantsIncluded переключает всех сразу', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    const b = useAppStore.getState().addParticipant({ fullName: 'Б', position: 'programmer' })!
    useAppStore.getState().setParticipantIncluded(a, false)

    useAppStore.getState().setAllParticipantsIncluded(false)
    expect([includedOf(a), includedOf(b)]).toEqual([false, false])

    useAppStore.getState().setAllParticipantsIncluded(true)
    expect([includedOf(a), includedOf(b)]).toEqual([true, true])
  })

  it('снятая галочка не трогает готовый результат — он устаревает, но остаётся на месте', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    useAppStore.getState().setResult({
      teams: [
        { id: 't1', name: 'Команда 1', memberIds: [a] },
        { id: 't2', name: 'Команда 2', memberIds: [] },
      ],
      createdAt: 0,
    })

    useAppStore.getState().setParticipantIncluded(a, false)

    expect(useAppStore.getState().result?.teams[0]!.memberIds).toEqual([a])
  })

  it('галочка переживает сохранение в localStorage', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    useAppStore.getState().setParticipantIncluded(a, false)
    const raw = JSON.parse(localStorage.getItem('random-team-data')!)
    expect(raw.state.participants[0]).toMatchObject({ id: a, included: false })
  })

  it('участники из старого сохранения без поля included считаются участвующими', async () => {
    // сохранённые данные времён до появления галочки участия
    localStorage.setItem(
      'random-team-data',
      JSON.stringify({
        state: {
          participants: [
            { id: 'p1', fullName: 'Иванов', position: 'programmer', nickname: 'Дикая утка' },
            {
              id: 'p2',
              fullName: 'Петров',
              position: 'programmer',
              nickname: 'Пёс',
              included: false,
            },
          ],
          settings: structuredClone(DEFAULT_SETTINGS),
          result: null,
        },
      }),
    )

    vi.resetModules()
    const { useAppStore: freshStore } = await import('./app-store')

    // отсутствующий флаг восстанавливается как «участвует», сохранённое значение не трогается
    expect(freshStore.getState().participants.map((p) => p.included)).toEqual([true, false])
  })
})

describe('редактирование ФИО и прозвища', () => {
  const person = (id: string) => useAppStore.getState().participants.find((p) => p.id === id)

  it('renameParticipant меняет ФИО и обрезает пробелы', () => {
    const id = useAppStore
      .getState()
      .addParticipant({ fullName: 'Иванов', position: 'programmer' })!

    useAppStore.getState().renameParticipant(id, '  Иванов Иван Иванович  ')

    expect(person(id)?.fullName).toBe('Иванов Иван Иванович')
  })

  it('setParticipantNickname меняет прозвище и обрезает пробелы', () => {
    const id = useAppStore
      .getState()
      .addParticipant({ fullName: 'Иванов', position: 'programmer' })!

    useAppStore.getState().setParticipantNickname(id, ' Дикая утка ')

    expect(person(id)?.nickname).toBe('Дикая утка')
  })

  it('пустое значение не сохраняется — участник не остаётся без ФИО или прозвища', () => {
    const id = useAppStore
      .getState()
      .addParticipant({ fullName: 'Иванов', position: 'programmer', nickname: 'Пёс' })!

    useAppStore.getState().renameParticipant(id, '   ')
    useAppStore.getState().setParticipantNickname(id, '')

    expect(person(id)).toMatchObject({ fullName: 'Иванов', nickname: 'Пёс' })
  })

  it('прежнее значение и неизвестный id оставляют состояние нетронутым', () => {
    const id = useAppStore
      .getState()
      .addParticipant({ fullName: 'Иванов', position: 'programmer', nickname: 'Пёс' })!
    const before = useAppStore.getState()

    useAppStore.getState().renameParticipant(id, 'Иванов')
    useAppStore.getState().setParticipantNickname(id, 'Пёс')
    useAppStore.getState().renameParticipant('ghost', 'Призрак')
    useAppStore.getState().setParticipantNickname('ghost', 'Призрак')

    expect(useAppStore.getState()).toBe(before)
  })

  it('переименование сохраняет правила: ссылки идут по id, в описании — новое имя', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    const b = useAppStore.getState().addParticipant({ fullName: 'Б', position: 'programmer' })!
    const ruleId = useAppStore.getState().addRule({ type: 'together', a, b })!

    useAppStore.getState().renameParticipant(a, 'Антон')

    const rule = useAppStore.getState().settings.rules[0]!
    expect(rule).toMatchObject({ id: ruleId, type: 'together', a, b })
    expect(describeRule(rule, (id) => person(id))).toBe('«Антон» и «Б» — в одной команде')
  })

  it('правки переживают сохранение в localStorage', () => {
    const id = useAppStore
      .getState()
      .addParticipant({ fullName: 'Иванов', position: 'programmer' })!
    useAppStore.getState().renameParticipant(id, 'Иванов Иван')
    useAppStore.getState().setParticipantNickname(id, 'Дикая утка')

    const raw = JSON.parse(localStorage.getItem('random-team-data')!)
    expect(raw.state.participants[0]).toMatchObject({
      id,
      fullName: 'Иванов Иван',
      nickname: 'Дикая утка',
    })
  })
})

describe('настройки', () => {
  it('setTeamCount ограничивает значение', () => {
    useAppStore.getState().setTeamCount(999)
    expect(useAppStore.getState().settings.teamCount).toBe(50)
    useAppStore.getState().setTeamCount(0)
    expect(useAppStore.getState().settings.teamCount).toBe(1)
  })

  it('setTeamName задаёт название и дополняет массив до количества команд', () => {
    useAppStore.getState().setTeamCount(3)
    useAppStore.getState().setTeamName(2, 'Красные')
    expect(useAppStore.getState().settings.teamNames).toEqual(['', '', 'Красные'])
    useAppStore.getState().setTeamName(0, 'Синие')
    expect(useAppStore.getState().settings.teamNames).toEqual(['Синие', '', 'Красные'])
  })

  it('setTeamName переименовывает команду в готовом результате на лету', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    useAppStore.getState().setResult({
      teams: [
        { id: 't1', name: 'Команда 1', memberIds: [a] },
        { id: 't2', name: 'Команда 2', memberIds: [] },
      ],
      createdAt: 0,
    })

    useAppStore.getState().setTeamName(1, 'Зелёные')

    expect(useAppStore.getState().result?.teams[1]!.name).toBe('Зелёные')
    expect(useAppStore.getState().result?.teams[0]!.name).toBe('Команда 1')
  })

  it('setTeamCount синхронизирует длину массива названий', () => {
    useAppStore.getState().setTeamCount(3)
    useAppStore.getState().setTeamName(1, 'Красные')
    useAppStore.getState().setTeamCount(2)
    expect(useAppStore.getState().settings.teamNames).toEqual(['', 'Красные'])
    useAppStore.getState().setTeamCount(3)
    expect(useAppStore.getState().settings.teamNames).toEqual(['', 'Красные', ''])
  })

  it('setSizeLimits сортирует пару и ограничивает', () => {
    useAppStore.getState().setSizeLimits(10, 2)
    const { minSize, maxSize } = useAppStore.getState().settings
    expect(minSize).toBe(2)
    expect(maxSize).toBe(10)
  })

  it('setWeight обновляет вес ранга', () => {
    useAppStore.getState().setWeight('chief-engineer', 7)
    expect(useAppStore.getState().settings.weights['chief-engineer']).toBe(7)
  })
})

describe('пользовательские ранги', () => {
  it('addCustomPosition создаёт ранг и режет пробелы', () => {
    const id = useAppStore.getState().addCustomPosition('  Тимлид  ', 7)
    expect(id).toBeTruthy()
    const position = useAppStore.getState().settings.customPositions[0]!
    expect(position.id).toBe(id)
    expect(position.label).toBe('Тимлид')
    expect(position.short).toBe('ТИМ')
    expect(position.weight).toBe(7)
  })

  it('addCustomPosition отклоняет дубль названия (встроенного или своего)', () => {
    expect(useAppStore.getState().addCustomPosition('  инженер программист ', 5)).toBeUndefined()
    useAppStore.getState().addCustomPosition('Тимлид', 7)
    expect(useAppStore.getState().addCustomPosition('тимлид', 9)).toBeUndefined()
    expect(useAppStore.getState().settings.customPositions).toHaveLength(1)
  })

  it('addCustomPosition ограничивает вес', () => {
    useAppStore.getState().addCustomPosition('QA', 999)
    expect(useAppStore.getState().settings.customPositions[0]!.weight).toBe(99)
  })

  it('setCustomPositionWeight меняет вес', () => {
    const id = useAppStore.getState().addCustomPosition('QA', 2)!
    useAppStore.getState().setCustomPositionWeight(id, 5)
    expect(useAppStore.getState().settings.customPositions[0]!.weight).toBe(5)
  })

  it('removeCustomPosition не даёт удалить ранг, используемый участником или правилом', () => {
    const id = useAppStore.getState().addCustomPosition('Тимлид', 7)!
    useAppStore.getState().addParticipant({ fullName: 'А', position: id })
    expect(useAppStore.getState().removeCustomPosition(id)).toBe(false)
    expect(useAppStore.getState().settings.customPositions).toHaveLength(1)

    // ранг свободен после смены — удаление проходит
    const person = useAppStore.getState().participants[0]!
    useAppStore.getState().updateParticipant(person.id, { position: 'chief-engineer' })
    expect(useAppStore.getState().removeCustomPosition(id)).toBe(true)
    expect(useAppStore.getState().settings.customPositions).toHaveLength(0)
  })
})

describe('удаление дефолтных рангов', () => {
  it('removeBuiltinPosition удаляет свободный дефолтный ранг, но блокирует используемый', () => {
    const personId = useAppStore
      .getState()
      .addParticipant({ fullName: 'А', position: 'programmer' })!
    useAppStore.getState().addRule({ type: 'level-cap', position: 'chief-engineer', maxPerTeam: 1 })

    expect(useAppStore.getState().removeBuiltinPosition('programmer')).toBe(false)
    expect(useAppStore.getState().removeBuiltinPosition('chief-engineer')).toBe(false)
    expect(useAppStore.getState().removeBuiltinPosition('senior-engineer')).toBe(true)
    expect(useAppStore.getState().settings.removedBuiltinPositions).toEqual(['senior-engineer'])

    // После смены ранга у участника его прежний дефолтный ранг можно удалить
    useAppStore.getState().updateParticipant(personId, { position: 'engineer' })
    expect(useAppStore.getState().removeBuiltinPosition('programmer')).toBe(true)
  })

  it('удалённый дефолтный ранг можно вернуть только как свой — с тем же названием', () => {
    useAppStore.getState().setWeight('engineer', 9)
    useAppStore.getState().removeBuiltinPosition('programmer')

    const id = useAppStore.getState().addCustomPosition('Программист', 1)

    expect(id).toBeTruthy()
    const { settings } = useAppStore.getState()
    expect(settings.removedBuiltinPositions).toEqual(['programmer'])
    expect(settings.customPositions).toHaveLength(1)
    expect(settings.customPositions[0]).toMatchObject({ id, label: 'Программист', weight: 1 })
    // в списке один «Программист» — уже как свой ранг
    expect(resolvePositions(settings).filter((p) => p.label === 'Программист')).toEqual([
      { id, label: 'Программист', short: 'ПРО', weight: 1, builtin: false },
    ])
    // веса остальных дефолтных рангов не трогаются
    expect(settings.weights['engineer']).toBe(9)
  })

  it('при удалении всех рангов участнику доступен скрытый God с весом 100', () => {
    for (const id of POSITION_IDS) {
      expect(useAppStore.getState().removeBuiltinPosition(id)).toBe(true)
    }

    const { settings } = useAppStore.getState()
    expect(resolvePositions(settings)).toEqual([])
    expect(resolveParticipantPositions(settings)).toEqual([
      { id: GOD_POSITION_ID, label: 'God', short: 'GOD', weight: 100, builtin: false },
    ])

    const id = useAppStore.getState().addParticipant({ fullName: 'Бог', position: GOD_POSITION_ID })
    expect(id).toBeTruthy()
    expect(useAppStore.getState().participants[0]!.position).toBe(GOD_POSITION_ID)
  })

  it('импорт CSV при удалённых рангах ставит God участнику без ранга', () => {
    for (const id of POSITION_IDS) {
      useAppStore.getState().removeBuiltinPosition(id)
    }

    useAppStore.getState().importParticipantsCsv('Иванов')
    expect(useAppStore.getState().participants[0]!.position).toBe(GOD_POSITION_ID)
  })
})

describe('импорт CSV с рангами', () => {
  it('нераспознанный ранг становится пользовательским с весом Программист', () => {
    const summary = useAppStore
      .getState()
      .importParticipantsCsv(
        'Иванов;Шофёр\nПетров;главный инженер программист\n;старший инженер программист',
      )
    expect(summary).toEqual({ added: 2, createdRanks: ['Шофёр'], skipped: 1 })

    const state = useAppStore.getState()
    const custom = state.settings.customPositions
    expect(custom).toHaveLength(1)
    expect(custom[0]).toMatchObject({
      label: 'Шофёр',
      short: 'ШОФ',
      weight: DEFAULT_SETTINGS.weights['programmer'],
    })
    // участник получил созданный ранг, а не дефолт
    expect(state.participants[0]).toMatchObject({ fullName: 'Иванов', position: custom[0]!.id })
    expect(state.participants[1]).toMatchObject({ fullName: 'Петров', position: 'chief-engineer' })
  })

  it('вес нового ранга берётся из колонки «Вес» файла', () => {
    const summary = useAppStore
      .getState()
      .importParticipantsCsv('Команда;ФИО;Ранг;Прозвище;Вес\nКоманда 1;Иванов;Тимлид;Пёс;7')
    expect(summary.createdRanks).toEqual(['Тимлид'])

    const state = useAppStore.getState()
    const custom = state.settings.customPositions[0]!
    expect(custom).toMatchObject({ label: 'Тимлид', weight: 7 })
    expect(state.participants[0]!.position).toBe(custom.id)
  })

  it('вес из файла округляется и ограничивается диапазоном 0–99', () => {
    useAppStore
      .getState()
      .importParticipantsCsv('ФИО;Ранг;Вес\nИванов;Шофёр;999\nПетров;Грузчик;0,5')
    const weights = useAppStore.getState().settings.customPositions.map((p) => [p.label, p.weight])
    expect(weights).toEqual([
      ['Шофёр', 99],
      ['Грузчик', 1], // 0,5 округляется до 1
    ])
  })

  it('существующий пользовательский ранг не дублируется', () => {
    const existingId = useAppStore.getState().addCustomPosition('Тимлид', 5)!
    const summary = useAppStore.getState().importParticipantsCsv('Иванов;тимлид\nПетров;Директор')
    expect(summary.createdRanks).toEqual(['Директор'])

    const state = useAppStore.getState()
    expect(state.settings.customPositions.map((p) => p.label)).toEqual(['Тимлид', 'Директор'])
    expect(state.participants[0]!.position).toBe(existingId)
  })

  it('повторный импорт того же файла не плодит ранги', () => {
    useAppStore.getState().importParticipantsCsv('Иванов;Шофёр')
    const summary = useAppStore.getState().importParticipantsCsv('Иванов;Шофёр')
    expect(summary.createdRanks).toEqual([])
    expect(useAppStore.getState().settings.customPositions).toHaveLength(1)
  })
})

describe('правила', () => {
  it('addRule не даёт правило на самого себя', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    expect(useAppStore.getState().addRule({ type: 'together', a, b: a })).toBeUndefined()
    expect(useAppStore.getState().settings.rules).toHaveLength(0)
  })

  it('addRule не дублирует парные правила (пары симметричны)', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    const b = useAppStore.getState().addParticipant({ fullName: 'Б', position: 'programmer' })!
    useAppStore.getState().addRule({ type: 'separate', a, b })
    expect(useAppStore.getState().addRule({ type: 'separate', a: b, b: a })).toBeUndefined()
    expect(useAppStore.getState().settings.rules).toHaveLength(1)
  })

  it('toggleRule переключает enabled', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    const b = useAppStore.getState().addParticipant({ fullName: 'Б', position: 'programmer' })!
    const ruleId = useAppStore.getState().addRule({ type: 'together', a, b })!

    useAppStore.getState().toggleRule(ruleId)
    expect(useAppStore.getState().settings.rules[0]!.enabled).toBe(false)

    useAppStore.getState().toggleRule(ruleId)
    expect(useAppStore.getState().settings.rules[0]!.enabled).toBe(true)
  })

  it('addRule сохраняет приоритет: строгое правило хранится без поля priority', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    const b = useAppStore.getState().addParticipant({ fullName: 'Б', position: 'programmer' })!
    useAppStore.getState().addRule({ type: 'together', a, b })
    useAppStore.getState().addRule({ type: 'separate', a, b, priority: 'soft' })

    const [strict, soft] = useAppStore.getState().settings.rules
    expect(strict!.priority).toBeUndefined()
    expect(soft!.priority).toBe('soft')
  })

  it('setRulePriority переключает строгое ↔ желательное', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    const b = useAppStore.getState().addParticipant({ fullName: 'Б', position: 'programmer' })!
    const ruleId = useAppStore.getState().addRule({ type: 'together', a, b })!

    useAppStore.getState().setRulePriority(ruleId, 'soft')
    expect(useAppStore.getState().settings.rules[0]!.priority).toBe('soft')

    // возврат к строгому не оставляет лишнего поля
    useAppStore.getState().setRulePriority(ruleId, 'strict')
    expect(useAppStore.getState().settings.rules[0]!.priority).toBeUndefined()
  })
})

describe('результат', () => {
  it('moveParticipant переносит участника в другую команду', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    useAppStore.getState().setResult({
      teams: [
        { id: 't1', name: 'Команда 1', memberIds: [a] },
        { id: 't2', name: 'Команда 2', memberIds: [] },
      ],
      createdAt: 0,
    })

    useAppStore.getState().moveParticipant(a, 't2')

    expect(useAppStore.getState().result?.teams[0]!.memberIds).toEqual([])
    expect(useAppStore.getState().result?.teams[1]!.memberIds).toEqual([a])
  })

  it('moveParticipant безопасен без результата', () => {
    const a = useAppStore.getState().addParticipant({ fullName: 'А', position: 'programmer' })!
    expect(() => useAppStore.getState().moveParticipant(a, 't1')).not.toThrow()
  })

  /** Готовый результат: t1 = [a, b, c], t2 = [d, e] */
  function twoTeamsResult(): void {
    useAppStore.getState().setResult({
      teams: [
        { id: 't1', name: 'Команда 1', memberIds: ['a', 'b', 'c'] },
        { id: 't2', name: 'Команда 2', memberIds: ['d', 'e'] },
      ],
      createdAt: 0,
    })
  }

  const memberIds = () => useAppStore.getState().result!.teams.map((team) => team.memberIds)

  it('moveParticipant вставляет в другую команду на указанное место, а не в конец', () => {
    twoTeamsResult()

    useAppStore.getState().moveParticipant('a', 't2', 1)

    expect(memberIds()).toEqual([
      ['b', 'c'],
      ['d', 'a', 'e'],
    ])
  })

  it('без индекса и за пределами списка — в конец, отрицательный индекс — в начало', () => {
    twoTeamsResult()
    const { moveParticipant } = useAppStore.getState()

    moveParticipant('a', 't2')
    expect(memberIds()).toEqual([
      ['b', 'c'],
      ['d', 'e', 'a'],
    ])

    moveParticipant('a', 't1', 99)
    expect(memberIds()).toEqual([
      ['b', 'c', 'a'],
      ['d', 'e'],
    ])

    moveParticipant('a', 't2', -5)
    expect(memberIds()).toEqual([
      ['b', 'c'],
      ['a', 'd', 'e'],
    ])
  })

  it('перестановка внутри команды: вниз, вверх и в конец', () => {
    twoTeamsResult()
    const { moveParticipant } = useAppStore.getState()

    // «перед индексом 2» — между b и c
    moveParticipant('a', 't1', 2)
    expect(memberIds()[0]).toEqual(['b', 'a', 'c'])

    moveParticipant('c', 't1', 0)
    expect(memberIds()[0]).toEqual(['c', 'b', 'a'])

    // индекс за пределами списка — в конец, даже если участник уже в этой команде
    moveParticipant('c', 't1', 3)
    expect(memberIds()[0]).toEqual(['b', 'a', 'c'])
  })

  it('перестановка на то же место и неизвестные команда или участник оставляют состояние нетронутым', () => {
    twoTeamsResult()
    const before = useAppStore.getState()

    useAppStore.getState().moveParticipant('b', 't1', 1) // b уже перед c
    useAppStore.getState().moveParticipant('c', 't1', 2) // c уже последний
    useAppStore.getState().moveParticipant('a', 'ghost')
    useAppStore.getState().moveParticipant('ghost', 't2')

    expect(useAppStore.getState()).toBe(before)
  })

  it('renameTeam переименовывает команду в результате и запоминает название в настройках', () => {
    useAppStore.getState().setResult({
      teams: [
        { id: 't1', name: 'Команда 1', memberIds: [] },
        { id: 't2', name: 'Команда 2', memberIds: [] },
      ],
      createdAt: 0,
    })

    useAppStore.getState().renameTeam('t2', '  Синие киты  ')

    expect(useAppStore.getState().result?.teams[1]!.name).toBe('Синие киты')
    expect(useAppStore.getState().settings.teamNames).toEqual(['', 'Синие киты'])
  })

  it('renameTeam с пустым именем даёт сгенерированное название', () => {
    useAppStore.getState().setResult({
      teams: [{ id: 't1', name: 'Старое', memberIds: [] }],
      createdAt: 0,
    })

    useAppStore.getState().renameTeam('t1', '   ')

    // «Прилагательное животные», например «Дикие выдры»
    expect(useAppStore.getState().result?.teams[0]!.name).toMatch(/^[А-ЯЁ][а-яё]+ [а-яё]+$/)
    // в настройках слот остаётся «авто» — пустым
    expect(useAppStore.getState().settings.teamNames).toEqual(['', ''])
  })

  it('generateTeamNames перегенерирует все названия, включая кастомные, и синхронизирует результат', () => {
    useAppStore.getState().setTeamCount(3)
    useAppStore.getState().setTeamName(1, 'Орлы')
    useAppStore.getState().setResult({
      teams: [
        { id: 't1', name: 'Старое 1', memberIds: [] },
        { id: 't2', name: 'Орлы', memberIds: [] },
        { id: 't3', name: 'Старое 3', memberIds: [] },
      ],
      createdAt: 0,
    })

    useAppStore.getState().generateTeamNames()

    const names = useAppStore.getState().settings.teamNames
    // все три слота перегенерированы, включая бывший кастомный «Орлы»
    for (const name of names) expect(name).toMatch(/^[А-ЯЁ][а-яё]+ [а-яё]+$/)
    expect(new Set(names).size).toBe(3)

    const resultNames = useAppStore.getState().result?.teams.map((t) => t.name)
    expect(resultNames).toEqual(names)
  })

  it('renameTeam игнорирует неизвестную команду', () => {
    useAppStore.getState().setResult({
      teams: [{ id: 't1', name: 'Команда 1', memberIds: [] }],
      createdAt: 0,
    })

    expect(() => useAppStore.getState().renameTeam('ghost', 'X')).not.toThrow()
    expect(useAppStore.getState().result?.teams[0]!.name).toBe('Команда 1')
  })
})

describe('автосохранение', () => {
  it('persist пишет участников в localStorage под ключом random-team-data', () => {
    useAppStore.getState().addParticipant({ fullName: 'Иванов Иван', position: 'senior-engineer' })
    const raw = localStorage.getItem('random-team-data')
    expect(raw).toBeTruthy()
    expect(JSON.parse(raw!).state.participants).toHaveLength(1)
  })

  it('старые данные без teamNames получают массив названий по умолчанию', async () => {
    // сохранённые настройки времён до появления teamNames (version 1)
    localStorage.setItem(
      'random-team-data',
      JSON.stringify({
        state: {
          participants: [],
          settings: { ...structuredClone(DEFAULT_SETTINGS), teamNames: undefined },
          result: null,
        },
      }),
    )

    vi.resetModules()
    const { useAppStore: freshStore } = await import('./app-store')

    expect(freshStore.getState().settings.teamCount).toBe(DEFAULT_SETTINGS.teamCount)
    expect(Array.isArray(freshStore.getState().settings.teamNames)).toBe(true)
    expect(freshStore.getState().settings.teamNames).toEqual([])
  })

  it('в старом сохранении результат лежал вместе с отчётом — после восстановления отчёта в сторе нет', async () => {
    localStorage.setItem(
      'random-team-data',
      JSON.stringify({
        state: {
          participants: [],
          settings: structuredClone(DEFAULT_SETTINGS),
          result: {
            teams: [{ id: 't1', name: 'Команда 1', memberIds: [] }],
            report: { ruleResults: [], balance: [], spread: 0 },
            createdAt: 5,
          },
        },
      }),
    )

    vi.resetModules()
    const { useAppStore: freshStore } = await import('./app-store')

    const result = freshStore.getState().result
    expect(result).toEqual({
      teams: [{ id: 't1', name: 'Команда 1', memberIds: [] }],
      createdAt: 5,
    })
    expect(result).not.toHaveProperty('report')
  })
})

describe('resetAll', () => {
  it('сбрасывает всё к дефолтам', () => {
    const state = useAppStore.getState()
    state.addParticipant({ fullName: 'А', position: 'programmer' })
    state.setTeamCount(5)
    state.setResult({
      teams: [{ id: 't1', name: 'Команда 1', memberIds: [] }],
      createdAt: 0,
    })

    useAppStore.getState().resetAll()

    const after = useAppStore.getState()
    expect(after.participants).toHaveLength(0)
    expect(after.settings.teamCount).toBe(DEFAULT_SETTINGS.teamCount)
    expect(after.result).toBeNull()
  })
})

describe('runDistribution', () => {
  const addSix = (): void => {
    useAppStore.getState().addParticipants(
      Array.from({ length: 6 }, (_, i) => ({
        fullName: `У${i}`,
        position: 'programmer' as const,
      })),
    )
  }

  it('сохраняет составы без отчёта и запоминает выпавшие названия команд', () => {
    useAppStore.getState().setTeamCount(2)
    addSix()

    const result = useAppStore.getState().runDistribution()

    const state = useAppStore.getState()
    // отчёт есть у возвращённого значения…
    expect(result.report.balance).toHaveLength(2)
    // …но не в сторе: интерфейс пересчитывает его сам после каждого переноса
    expect(state.result).not.toHaveProperty('report')
    expect(state.result?.teams.map((t) => t.name)).toEqual(result.teams.map((t) => t.name))
    // названия запомнены в настройках — их видят конструктор правил и закрепления
    expect(state.settings.teamNames).toEqual(result.teams.map((t) => t.name))
    for (const name of state.settings.teamNames) expect(name).toMatch(/^[А-ЯЁ][а-яё]+ [а-яё]+$/)
  })

  it('своё название команды остаётся на своём месте при перераспределении', () => {
    useAppStore.getState().setTeamCount(2)
    useAppStore.getState().setTeamName(1, 'Орлы')
    addSix()

    useAppStore.getState().runDistribution()

    expect(useAppStore.getState().result?.teams[1]?.name).toBe('Орлы')
    expect(useAppStore.getState().settings.teamNames[1]).toBe('Орлы')
  })

  it('отчёт не попадает в localStorage', () => {
    addSix()
    useAppStore.getState().runDistribution()

    const raw = JSON.parse(localStorage.getItem('random-team-data')!)
    expect(raw.state.result.teams).toHaveLength(2)
    expect(raw.state.result).not.toHaveProperty('report')
  })

  it('бросает ошибку на невалидном входе и ничего не портит', () => {
    addSix()
    useAppStore.getState().setTeamCount(50)

    expect(() => useAppStore.getState().runDistribution()).toThrow()
    expect(useAppStore.getState().result).toBeNull()
  })
})

describe('отмена массовых действий', () => {
  it('restoreNicknames возвращает прежние прозвища', () => {
    useAppStore.getState().addParticipants([
      { fullName: 'А', position: 'programmer', nickname: 'Кот А' },
      { fullName: 'Б', position: 'programmer', nickname: 'Кот Б' },
    ])
    const before = useAppStore.getState().participants
    const snapshot = before.map((p) => ({ id: p.id, nickname: p.nickname }))

    useAppStore.getState().regenerateAllNicknames()
    expect(useAppStore.getState().participants.map((p) => p.nickname)).not.toEqual([
      'Кот А',
      'Кот Б',
    ])

    useAppStore.getState().restoreNicknames(snapshot)

    expect(useAppStore.getState().participants.map((p) => p.nickname)).toEqual(['Кот А', 'Кот Б'])
  })

  it('restoreNicknames не трогает добавленных после снимка и игнорирует нетронутое состояние', () => {
    const first = useAppStore
      .getState()
      .addParticipant({ fullName: 'А', position: 'programmer', nickname: 'Кот А' })!
    const snapshot = [{ id: first, nickname: 'Кот А' }]
    useAppStore
      .getState()
      .addParticipant({ fullName: 'Б', position: 'programmer', nickname: 'Кот Б' })

    const before = useAppStore.getState()
    useAppStore.getState().restoreNicknames(snapshot)
    expect(useAppStore.getState()).toBe(before)

    // изменили прозвище уже после снимка — отменяются только участники из снимка
    useAppStore.getState().renameParticipant(first, 'Антон')
    useAppStore.getState().regenerateAllNicknames()
    useAppStore.getState().restoreNicknames(snapshot)

    const after = useAppStore.getState().participants
    expect(after.find((p) => p.id === first)?.nickname).toBe('Кот А')
    expect(after.find((p) => p.id === first)?.fullName).toBe('Антон')
    expect(after.find((p) => p.fullName === 'Б')?.nickname).not.toBe('Кот Б')
  })

  it('restoreTeamNames возвращает прежние названия в настройки и результат', () => {
    useAppStore.getState().setTeamCount(2)
    useAppStore.getState().setResult({
      teams: [
        { id: 't1', name: 'Команда 1', memberIds: [] },
        { id: 't2', name: 'Команда 2', memberIds: [] },
      ],
      createdAt: 0,
    })
    const before = useAppStore.getState()
    const teamNames = [...before.settings.teamNames]
    const resultNames = before.result!.teams.map((team) => team.name)

    useAppStore.getState().generateTeamNames()
    expect(useAppStore.getState().result?.teams.map((team) => team.name)).not.toEqual(resultNames)

    useAppStore.getState().restoreTeamNames(teamNames, resultNames)

    expect(useAppStore.getState().settings.teamNames).toEqual(['', ''])
    expect(useAppStore.getState().result?.teams.map((team) => team.name)).toEqual([
      'Команда 1',
      'Команда 2',
    ])
  })
})

describe('занятость ранга', () => {
  const usage = (id: string): number => {
    const state = useAppStore.getState()
    return countPositionUsage(state.participants, state.settings.rules, id)
  }

  it('ранг, занятый «минимумом» или наставничеством, удалить нельзя — и подсчёт занятости это видит', () => {
    const qa = useAppStore.getState().addCustomPosition('QA', 3)!
    const lead = useAppStore.getState().addCustomPosition('Ведущий', 4)!
    useAppStore.getState().addRule({ type: 'level-min', position: qa, minPerTeam: 1 })
    useAppStore
      .getState()
      .addRule({ type: 'mentor', juniorPosition: 'programmer', mentorPosition: lead })

    // раньше карточка весов учитывала только «лимит»: кнопка удаления была активна, а стор молча отказывал
    expect(usage(qa)).toBe(1)
    expect(usage(lead)).toBe(1)
    expect(useAppStore.getState().removeCustomPosition(qa)).toBe(false)
    expect(useAppStore.getState().removeCustomPosition(lead)).toBe(false)

    // свободный ранг удаляется — подсчёт с этим согласован
    const free = useAppStore.getState().addCustomPosition('Свободный', 1)!
    expect(usage(free)).toBe(0)
    expect(useAppStore.getState().removeCustomPosition(free)).toBe(true)
  })

  it('лимит по списку рангов занимает и не первые ранги из списка', () => {
    useAppStore.getState().addRule({
      type: 'level-cap',
      position: 'programmer',
      positions: ['programmer', 'senior-engineer'],
      maxPerTeam: 2,
    })

    expect(usage('senior-engineer')).toBe(1)
    expect(useAppStore.getState().removeBuiltinPosition('senior-engineer')).toBe(false)
    expect(useAppStore.getState().removeBuiltinPosition('engineer')).toBe(true)
  })
})

describe('резервная копия списка участников', () => {
  it('файл с колонкой «Участвует» возвращается импортом вместе с галочками', () => {
    const a = useAppStore
      .getState()
      .addParticipant({ fullName: 'Иванов', position: 'lead-engineer' })!
    useAppStore.getState().addParticipant({ fullName: 'Петров', position: 'programmer' })
    useAppStore.getState().setParticipantIncluded(a, false)
    const { participants, settings } = useAppStore.getState()
    const backup = participantsToCsv(participants, settings)

    useAppStore.getState().resetAll()
    const summary = useAppStore.getState().importParticipantsCsv(backup)

    expect(summary).toEqual({ added: 2, createdRanks: [], skipped: 0 })
    expect(useAppStore.getState().participants[0]).toMatchObject({
      fullName: 'Иванов',
      position: 'lead-engineer',
      included: false,
    })
    expect(useAppStore.getState().participants[1]?.included).toBe(true)
  })
})
