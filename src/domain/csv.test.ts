import { describe, expect, it } from 'vitest'
import { FALLBACK_POSITION, parseParticipantsCsv, parsePositionValue } from './csv'

describe('parsePositionValue', () => {
  it.each([
    ['Программист', 'programmer'],
    ['програмист', 'programmer'],
    ['Инженер программист', 'engineer'],
    ['инженер-программист', 'engineer'],
    ['инженер програмист', 'engineer'],
    ['Старший инженер программист', 'senior-engineer'],
    ['старший инженер-програмист', 'senior-engineer'],
    ['Ведущий инженер программист', 'lead-engineer'],
    ['Главный инженер программист', 'chief-engineer'],
    ['  главный   инженер-программист  ', 'chief-engineer'],
  ])('распознаёт «%s» как %s', (raw, expected) => {
    expect(parsePositionValue(raw)).toBe(expected)
  })

  it.each([
    ['', 'пустая строка'],
    ['шофёр', 'не уровень'],
    ['главный', 'неполное название'],
    ['директор', 'другой ранг'],
  ])('не распознаёт «%s» (%s)', (raw) => {
    expect(parsePositionValue(raw)).toBeNull()
  })

  it('распознаёт пользовательский ранг по названию (без учёта регистра)', () => {
    const custom = [
      { id: 'c1', label: 'Тимлид', short: 'ТИМ', weight: 7 },
      { id: 'c2', label: 'QA', short: 'QA', weight: 2 },
    ]
    expect(parsePositionValue('Тимлид', custom)).toBe('c1')
    expect(parsePositionValue('  тимлид  ', custom)).toBe('c1')
    expect(parsePositionValue('qa', custom)).toBe('c2')
    // встроенные по-прежнему работают
    expect(parsePositionValue('Инженер программист', custom)).toBe('engineer')
    // неизвестная — null
    expect(parsePositionValue('DevOps', custom)).toBeNull()
  })
})

describe('parseParticipantsCsv', () => {
  it('парсит строки «ФИО;Ранг»', () => {
    const result = parseParticipantsCsv(
      'Иванов Иван;ведущий инженер программист\nПетров Пётр;главный инженер программист',
    )
    expect(result.rows).toEqual([
      { fullName: 'Иванов Иван', position: 'lead-engineer' },
      { fullName: 'Петров Пётр', position: 'chief-engineer' },
    ])
    expect(result.unrecognizedRanks).toEqual([])
  })

  it('поддерживает запятую как разделитель', () => {
    const result = parseParticipantsCsv('Иванов Иван,ведущий инженер программист')
    expect(result.rows[0]).toEqual({ fullName: 'Иванов Иван', position: 'lead-engineer' })
  })

  it('пропускает строку заголовка («Ранг» и старый «Должность»)', () => {
    const modern = parseParticipantsCsv('ФИО;Ранг\nИванов Иван;программист')
    expect(modern.rows).toHaveLength(1)
    expect(modern.rows[0]!.fullName).toBe('Иванов Иван')

    const legacy = parseParticipantsCsv('ФИО;Должность\nИванов Иван;программист')
    expect(legacy.rows).toHaveLength(1)
  })

  it('запятая в ФИО не мешает при разделителе «;»', () => {
    const result = parseParticipantsCsv('Иванов, Иван;старший инженер программист')
    expect(result.rows[0]!.fullName).toBe('Иванов, Иван')
  })

  it('обрабатывает CRLF и пустые строки', () => {
    const result = parseParticipantsCsv('\r\nИванов Иван;программист\r\n\r\nПетр;инженер программист\r\n')
    expect(result.rows).toHaveLength(2)
  })

  it('ранг можно опустить — ставится дефолт без предупреждения', () => {
    const result = parseParticipantsCsv('Иванов Иван')
    expect(result.rows[0]).toEqual({ fullName: 'Иванов Иван', position: FALLBACK_POSITION })
    expect(result.unrecognizedRanks).toEqual([])
  })

  it('нераспознанный ранг собирается в unrecognizedRanks (вес неизвестен без колонки)', () => {
    const result = parseParticipantsCsv('Иванов Иван;шофёр\nПетров Пётр;главный инженер программист')
    expect(result.rows[0]).toEqual({ fullName: 'Иванов Иван', position: FALLBACK_POSITION })
    expect(result.unrecognizedRanks).toEqual([{ label: 'шофёр', weight: null }])
    expect(result.rows).toHaveLength(2)
  })

  it('нераспознанные ранги не дублируются (без учёта регистра и ё)', () => {
    const result = parseParticipantsCsv('Иванов;Шофёр\nПетров;шофёр\nСидоров;Шофер')
    expect(result.unrecognizedRanks).toEqual([{ label: 'Шофёр', weight: null }])
    expect(result.rows).toHaveLength(3)
  })

  it('читает формат собственного экспорта «Команда;ФИО;Ранг;Прозвище;Вес»', () => {
    const result = parseParticipantsCsv(
      'Команда;ФИО;Ранг;Прозвище;Вес\r\n' +
        'Команда 1;Иванов Иван;Ведущий инженер программист;Дикая утка;4\r\n' +
        'Команда 2;Петров Пётр;Шофёр;Задумчивый медведь;7',
    )
    expect(result.rows).toEqual([
      { fullName: 'Иванов Иван', position: 'lead-engineer', nickname: 'Дикая утка' },
      { fullName: 'Петров Пётр', position: FALLBACK_POSITION, nickname: 'Задумчивый медведь' },
    ])
    expect(result.unrecognizedRanks).toEqual([{ label: 'Шофёр', weight: 7 }])
    expect(result.skippedLines).toBe(0)
  })

  it('вес нового ранга: запятая как десятичный разделитель и мусор игнорируются', () => {
    const result = parseParticipantsCsv(
      'ФИО;Ранг;Вес\nИванов;Шофёр;4,5\nПетров;Директор;abc\nСидоров;Грузчик;',
    )
    expect(result.unrecognizedRanks).toEqual([
      { label: 'Шофёр', weight: 4.5 },
      { label: 'Директор', weight: null },
      { label: 'Грузчик', weight: null },
    ])
  })

  it('срезает BOM в начале файла (экспорт добавляет его для Excel)', () => {
    const result = parseParticipantsCsv('\uFEFFФИО;Ранг\nИванов Иван;инженер программист')
    expect(result.rows).toEqual([{ fullName: 'Иванов Иван', position: 'engineer' }])
  })

  it('кавычки по RFC: разделитель и кавычки внутри ячейки', () => {
    const result = parseParticipantsCsv('ФИО;Ранг\n"Иванов; ""странный""";старший инженер программист')
    expect(result.rows[0]).toEqual({ fullName: 'Иванов; "странный"', position: 'senior-engineer' })
  })

  it('строка без ФИО считается пропущенной', () => {
    const result = parseParticipantsCsv(';инженер программист')
    expect(result.rows).toHaveLength(0)
    expect(result.skippedLines).toBe(1)
  })

  it('пустой файл даёт пустой результат', () => {
    const result = parseParticipantsCsv('   \n\n')
    expect(result.rows).toHaveLength(0)
    expect(result.skippedLines).toBe(0)
  })
})
