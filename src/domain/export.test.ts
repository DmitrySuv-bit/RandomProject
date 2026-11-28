import { describe, expect, it } from 'vitest'
import { parseParticipantsCsv } from './csv'
import { backupFileName, csvFileName, participantsToCsv, teamsToCsv } from './export'
import type { Participant, Settings, TeamsSnapshot } from './types'
import { DEFAULT_SETTINGS } from '@/stores/app-store'

function setup(): { result: TeamsSnapshot; participants: Participant[]; settings: Settings } {
  const participants: Participant[] = [
    {
      id: 'p1',
      fullName: 'Иванов Иван',
      position: 'chief-engineer',
      nickname: 'Дикая утка',
      included: true,
    },
    {
      id: 'p2',
      fullName: 'Петров Пётр',
      position: 'programmer',
      nickname: 'Задумчивый медведь',
      included: true,
    },
    {
      id: 'p3',
      fullName: 'Семёнова Анна',
      position: 'lead-engineer',
      nickname: 'Неопознанный енот',
      included: true,
    },
  ]
  const result: TeamsSnapshot = {
    teams: [
      { id: 't1', name: 'Команда 1', memberIds: ['p1', 'p2'] },
      { id: 't2', name: 'Команда 2', memberIds: ['p3'] },
    ],
    createdAt: 0,
  }
  const settings: Settings = { ...structuredClone(DEFAULT_SETTINGS), teamCount: 2 }
  return { result, participants, settings }
}

describe('teamsToCsv', () => {
  it('выдаёт заголовок и строку на каждого участника в порядке команд', () => {
    const { result, participants, settings } = setup()
    const lines = teamsToCsv(result, participants, settings).split('\r\n')

    expect(lines[0]).toBe('Команда;ФИО;Ранг;Прозвище;Вес')
    expect(lines[1]).toBe('Команда 1;Иванов Иван;Главный инженер программист;Дикая утка;5')
    expect(lines[2]).toBe('Команда 1;Петров Пётр;Программист;Задумчивый медведь;1')
    expect(lines[3]).toBe('Команда 2;Семёнова Анна;Ведущий инженер программист;Неопознанный енот;4')
    expect(lines).toHaveLength(4)
  })

  it('использует настраиваемые веса', () => {
    const { result, participants } = setup()
    const settings = setup().settings
    settings.weights['programmer'] = 2
    const lines = teamsToCsv(result, participants, settings).split('\r\n')
    expect(lines[2]).toContain(';2')
  })

  it('экранирует точку с запятой и кавычки в ФИО', () => {
    const { result, settings } = setup()
    const participants: Participant[] = [
      {
        id: 'p1',
        fullName: 'Иванов; "странный"',
        position: 'programmer',
        nickname: 'Пёс',
        included: true,
      },
    ]
    const csv = teamsToCsv(
      { ...result, teams: [{ id: 't1', name: 'Команда 1', memberIds: ['p1'] }] },
      participants,
      settings,
    )
    expect(csv.split('\r\n')[1]).toBe('Команда 1;"Иванов; ""странный""";Программист;Пёс;1')
  })

  it('пропускает неизвестных участников без падения', () => {
    const { result, participants, settings } = setup()
    const broken: TeamsSnapshot = {
      ...result,
      teams: [{ id: 't1', name: 'Команда 1', memberIds: ['ghost'] }],
    }
    const lines = teamsToCsv(broken, participants, settings).split('\r\n')
    expect(lines).toHaveLength(1)
  })

  it('участник со снятой галочкой в файл не попадает — его нет в команде', () => {
    const { settings } = setup()
    const participants: Participant[] = [
      { id: 'p1', fullName: 'Иванов', position: 'programmer', nickname: 'Пёс', included: true },
      { id: 'p2', fullName: 'Петров', position: 'programmer', nickname: 'Кот', included: false },
    ]
    const result: TeamsSnapshot = {
      teams: [{ id: 't1', name: 'Команда 1', memberIds: ['p1', 'p2'] }],
      createdAt: 0,
    }
    // на экране Пётр ещё в команде (затемнён, «не участвует») — до перераспределения
    expect(teamsToCsv(result, participants, settings).split('\r\n')).toEqual([
      'Команда;ФИО;Ранг;Прозвище;Вес',
      'Команда 1;Иванов;Программист;Пёс;1',
    ])
  })

  it('текст, похожий на формулу, получает апостроф — Excel не выполнит его', () => {
    const { result, settings } = setup()
    const participants: Participant[] = [
      {
        id: 'p1',
        fullName: '=СУММ(1;2)',
        position: 'programmer',
        nickname: '@cmd',
        included: true,
      },
    ]
    const csv = teamsToCsv(
      { ...result, teams: [{ id: 't1', name: '+7 команда', memberIds: ['p1'] }] },
      participants,
      settings,
    )
    expect(csv.split('\r\n')[1]).toBe(`'+7 команда;"'=СУММ(1;2)";Программист;'@cmd;1`)
  })

  it('обычный дефис в середине текста апострофом не портится', () => {
    const { result, settings } = setup()
    const participants: Participant[] = [
      {
        id: 'p1',
        fullName: 'Иванов-Петров',
        position: 'programmer',
        nickname: 'Пёс-котов',
        included: true,
      },
    ]
    const csv = teamsToCsv(
      { ...result, teams: [{ id: 't1', name: 'Команда-1', memberIds: ['p1'] }] },
      participants,
      settings,
    )
    expect(csv.split('\r\n')[1]).toBe('Команда-1;Иванов-Петров;Программист;Пёс-котов;1')
  })
})

describe('participantsToCsv — резервная копия списка участников', () => {
  it('выдаёт всех участников с флагом участия и читается обычным импортом', () => {
    const settings = setup().settings
    settings.customPositions = [{ id: 'c1', label: 'Тимлид', short: 'ТИМ', weight: 7 }]
    const participants: Participant[] = [
      { id: 'p1', fullName: 'Иванов', position: 'programmer', nickname: 'Пёс', included: true },
      { id: 'p2', fullName: 'Петров', position: 'c1', nickname: 'Кот', included: false },
    ]

    const csv = participantsToCsv(participants, settings)
    expect(csv.split('\r\n')).toEqual([
      'ФИО;Ранг;Прозвище;Вес;Участвует',
      'Иванов;Программист;Пёс;1;да',
      'Петров;Тимлид;Кот;7;нет',
    ])

    // в другом браузере своих рангов нет: импорт воссоздаст «Тимлид» по названию и весу,
    // а галочку участия возьмёт из последней колонки
    const parsed = parseParticipantsCsv(csv)
    expect(parsed.unrecognizedRanks).toEqual([{ label: 'Тимлид', weight: 7 }])
    expect(parsed.rows.map((row) => [row.fullName, row.included])).toEqual([
      ['Иванов', true],
      ['Петров', false],
    ])
  })
})

describe('round-trip: экспорт → импорт', () => {
  it('собственный экспорт читается импортом участников', () => {
    const { result, participants, settings } = setup()
    const csv = teamsToCsv(result, participants, settings)
    const parsed = parseParticipantsCsv(csv, settings.customPositions)
    expect(parsed.rows).toEqual([
      { fullName: 'Иванов Иван', position: 'chief-engineer', nickname: 'Дикая утка' },
      { fullName: 'Петров Пётр', position: 'programmer', nickname: 'Задумчивый медведь' },
      { fullName: 'Семёнова Анна', position: 'lead-engineer', nickname: 'Неопознанный енот' },
    ])
    expect(parsed.unrecognizedRanks).toEqual([])
    expect(parsed.skippedLines).toBe(0)
  })

  it('ФИО с точкой с запятой и кавычками переживает экспорт и импорт', () => {
    const { result, settings } = setup()
    const participants: Participant[] = [
      {
        id: 'p1',
        fullName: 'Иванов; "странный"',
        position: 'programmer',
        nickname: 'Пёс',
        included: true,
      },
    ]
    const csv = teamsToCsv(
      { ...result, teams: [{ id: 't1', name: 'Команда 1', memberIds: ['p1'] }] },
      participants,
      settings,
    )
    const parsed = parseParticipantsCsv(csv)
    expect(parsed.rows).toEqual([
      { fullName: 'Иванов; "странный"', position: 'programmer', nickname: 'Пёс' },
    ])
  })

  it('ранги «свои» тоже проходят круг: экспорт даёт название и вес, импорт узнаёт их', () => {
    const { result, settings } = setup()
    settings.customPositions = [{ id: 'c1', label: 'Тимлид', short: 'ТИМ', weight: 7 }]
    const participants: Participant[] = [
      { id: 'p1', fullName: 'Иванов Иван', position: 'c1', nickname: 'Пёс', included: true },
    ]
    const csv = teamsToCsv(
      { ...result, teams: [{ id: 't1', name: 'Команда 1', memberIds: ['p1'] }] },
      participants,
      settings,
    )
    // в другом браузере списка своих рангов нет — импорт узнает название и вес из файла
    const parsed = parseParticipantsCsv(csv)
    expect(parsed.unrecognizedRanks).toEqual([{ label: 'Тимлид', weight: 7 }])
    expect(parsed.rows).toEqual([
      { fullName: 'Иванов Иван', position: 'programmer', nickname: 'Пёс' },
    ])
  })
})

describe('имена файлов', () => {
  it('файл команд — с датой и временем', () => {
    expect(csvFileName(new Date(2026, 10, 18, 9, 5))).toBe('команды-2026-11-18-09-05.csv')
  })

  it('резервная копия — с той же меткой времени и своим словом', () => {
    expect(backupFileName(new Date(2026, 10, 18, 9, 5))).toBe('участники-2026-11-18-09-05.csv')
  })
})
