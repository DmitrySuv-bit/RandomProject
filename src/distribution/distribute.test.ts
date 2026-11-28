import { describe, expect, it } from 'vitest'
import { distribute, impossibleRuleReasons } from './distribute'
import { computeReport } from './report'
import { validateDistributionInput } from './validate'
import { distributionSignature } from '@/domain/distribution-signature'
import { uid } from '@/domain/id'
import type { Position } from '@/domain/positions'
import type { DistributionResult, LevelCapRule, Participant, Settings } from '@/domain/types'
import { DEFAULT_SETTINGS } from '@/stores/app-store'

function makeParticipants(defs: ReadonlyArray<[string, Position | number]>): Participant[] {
  // Position — конкретный ранг; number — вес (ранг подбирается под вес 1–5)
  const byWeight: Record<number, Position> = {
    1: 'programmer',
    2: 'engineer',
    3: 'senior-engineer',
    4: 'lead-engineer',
    5: 'chief-engineer',
  }
  return defs.map(([fullName, positionOrWeight]) => ({
    id: uid(),
    fullName,
    position: typeof positionOrWeight === 'number' ? byWeight[positionOrWeight]! : positionOrWeight,
    nickname: '',
    included: true,
  }))
}

function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return { ...structuredClone(DEFAULT_SETTINGS), ...overrides }
}

const SEED = 42

describe('distribute — базовые свойства', () => {
  it('каждый участник ровно в одной команде', () => {
    const participants = makeParticipants([
      ['А', 1],
      ['Б', 2],
      ['В', 3],
      ['Г', 4],
      ['Д', 5],
      ['Е', 5],
      ['Ж', 1],
      ['З', 2],
      ['И', 3],
      ['К', 4],
      ['Л', 5],
      ['М', 5],
      ['Н', 1],
      ['О', 2],
      ['П', 3],
      ['Р', 4],
      ['С', 5],
      ['Т', 5],
      ['У', 1],
      ['Ф', 2],
      ['Х', 3],
      ['Ц', 4],
      ['Ч', 5],
    ])
    const result = distribute(participants, makeSettings({ teamCount: 4 }), { seed: SEED })

    expect(result.teams).toHaveLength(4)
    const all = result.teams.flatMap((team) => team.memberIds)
    expect(all).toHaveLength(23)
    expect(new Set(all).size).toBe(23)
    for (const participant of participants) {
      expect(all).toContain(participant.id)
    }
  })

  it('режим «поровну» даёт размеры floor/ceil от n/k', () => {
    const participants = makeParticipants(
      Array.from({ length: 23 }, (_, i) => [`У${i}`, 3] as const),
    )
    const result = distribute(participants, makeSettings({ teamCount: 4 }), { seed: SEED })

    const sizes = result.teams.map((team) => team.memberIds.length).sort((a, b) => a - b)
    expect(sizes).toEqual([5, 6, 6, 6])
  })

  it('режим «границы» держит размеры в min–max', () => {
    const participants = makeParticipants(
      Array.from({ length: 20 }, (_, i) => [`У${i}`, 3] as const),
    )
    const settings = makeSettings({ teamCount: 4, sizingMode: 'limits', minSize: 4, maxSize: 6 })
    const result = distribute(participants, settings, { seed: SEED })

    for (const team of result.teams) {
      expect(team.memberIds.length).toBeGreaterThanOrEqual(4)
      expect(team.memberIds.length).toBeLessThanOrEqual(6)
    }
  })

  it('одинаковый seed — одинаковое распределение', () => {
    const participants = makeParticipants(
      Array.from({ length: 18 }, (_, i) => [`У${i}`, 3] as const),
    )
    const a = distribute(participants, makeSettings({ teamCount: 3 }), { seed: 123 })
    const b = distribute(participants, makeSettings({ teamCount: 3 }), { seed: 123 })
    expect(a.teams.map((t) => t.memberIds)).toEqual(b.teams.map((t) => t.memberIds))
  })

  it('разные seed обычно дают разные составы', () => {
    const participants = makeParticipants(
      Array.from({ length: 24 }, (_, i) => [`У${i}`, 3] as const),
    )
    const a = distribute(participants, makeSettings({ teamCount: 4 }), { seed: 1 })
    const b = distribute(participants, makeSettings({ teamCount: 4 }), { seed: 2 })
    expect(JSON.stringify(a.teams.map((t) => t.memberIds))).not.toBe(
      JSON.stringify(b.teams.map((t) => t.memberIds)),
    )
  })

  it('бросает ошибку на невалидном входе', () => {
    expect(() => distribute([], makeSettings({ teamCount: 2 }), { seed: SEED })).toThrow()
    expect(() =>
      distribute(
        makeParticipants([
          ['А', 1],
          ['Б', 2],
        ]),
        makeSettings({ teamCount: 3 }),
        { seed: SEED },
      ),
    ).toThrow()
  })
})

describe('distribute — баланс', () => {
  it('равномерные веса делятся поровну', () => {
    // 8 участников с весом 4 → 2 команды по 4, суммы 16/16
    const participants = makeParticipants(
      Array.from({ length: 8 }, (_, i) => [`У${i}`, 4] as const),
    )
    const result = distribute(participants, makeSettings({ teamCount: 2 }), { seed: SEED })

    expect(result.report.spread).toBe(0)
    expect(result.report.balance.map((b) => b.totalWeight)).toEqual([16, 16])
    expect(result.report.balance.every((b) => b.count === 4)).toBe(true)
  })

  it('сильные и слабые перемешиваются: суммы весов близки', () => {
    // По 4 участника каждого веса → 2 команды; идеал — по 14 (сумма 28)
    const defs: Array<[string, number]> = []
    for (let weight = 1; weight <= 6; weight++) {
      for (let copy = 0; copy < 4; copy++) defs.push([`У${weight}-${copy}`, weight])
    }
    const participants = makeParticipants(defs)
    const result = distribute(participants, makeSettings({ teamCount: 2 }), { seed: SEED })

    expect(result.report.spread).toBeLessThanOrEqual(1)
    expect(result.report.balance.map((b) => b.count)).toEqual([12, 12])
  })

  it('баланс сходится на больших весах', () => {
    const defs: Array<[string, number]> = []
    for (let weight = 1; weight <= 6; weight++) {
      for (let copy = 0; copy < 5; copy++) defs.push([`У${weight}-${copy}`, weight])
    }
    const participants = makeParticipants(defs) // сумма 105
    const result = distribute(participants, makeSettings({ teamCount: 3 }), { seed: SEED })
    // идеал 35/35/35
    expect(result.report.spread).toBeLessThanOrEqual(2)
  })
})

describe('distribute — правила', () => {
  it('«вместе» выполняется', () => {
    const participants = makeParticipants(
      Array.from({ length: 10 }, (_, i) => [`У${i}`, 3] as const),
    )
    const [a, b] = participants
    const settings = makeSettings({
      teamCount: 2,
      rules: [{ type: 'together', id: uid(), enabled: true, a: a!.id, b: b!.id }],
    })
    const result = distribute(participants, settings, { seed: SEED })

    const teamOf = new Map(
      result.teams.flatMap((t) => t.memberIds.map((id) => [id, t.id] as const)),
    )
    expect(teamOf.get(a!.id)).toBe(teamOf.get(b!.id))
    expect(result.report.ruleResults[0]?.ok).toBe(true)
  })

  it('«раздельно» выполняется', () => {
    const participants = makeParticipants(
      Array.from({ length: 10 }, (_, i) => [`У${i}`, 3] as const),
    )
    const [a, b] = participants
    const settings = makeSettings({
      teamCount: 2,
      rules: [{ type: 'separate', id: uid(), enabled: true, a: a!.id, b: b!.id }],
    })
    const result = distribute(participants, settings, { seed: SEED })

    const teamOf = new Map(
      result.teams.flatMap((t) => t.memberIds.map((id) => [id, t.id] as const)),
    )
    expect(teamOf.get(a!.id)).not.toBe(teamOf.get(b!.id))
    expect(result.report.ruleResults[0]?.ok).toBe(true)
  })

  it('лимит ранга выполняется', () => {
    // 6 × chief-engineer, 3 команды, лимит 2 → ровно по 2
    const participants = makeParticipants([
      ['С1', 'chief-engineer'],
      ['С2', 'chief-engineer'],
      ['С3', 'chief-engineer'],
      ['С4', 'chief-engineer'],
      ['С5', 'chief-engineer'],
      ['С6', 'chief-engineer'],
      ['М1', 'programmer'],
      ['М2', 'programmer'],
      ['М3', 'programmer'],
    ])
    const cap: LevelCapRule = {
      type: 'level-cap',
      id: uid(),
      enabled: true,
      position: 'chief-engineer',
      maxPerTeam: 2,
    }
    const result = distribute(participants, makeSettings({ teamCount: 3, rules: [cap] }), {
      seed: SEED,
    })

    for (const team of result.teams) {
      const chiefs = team.memberIds.filter(
        (id) => participants.find((p) => p.id === id)?.position === 'chief-engineer',
      )
      expect(chiefs.length).toBeLessThanOrEqual(2)
    }
    expect(result.report.ruleResults[0]?.ok).toBe(true)
  })

  it('выключенные правила не влияют', () => {
    const participants = makeParticipants(
      Array.from({ length: 10 }, (_, i) => [`У${i}`, 3] as const),
    )
    const [a, b] = participants
    const settings = makeSettings({
      teamCount: 2,
      rules: [{ type: 'together', id: uid(), enabled: false, a: a!.id, b: b!.id }],
    })
    const result = distribute(participants, settings, { seed: SEED })
    expect(result.report.ruleResults).toHaveLength(0)
  })
})

describe('distribute — невыполнимые правила (best effort)', () => {
  it('строгая группа «вместе» больше команды — остаётся вместе даже сверх лимита размера', () => {
    // 8 участников, 4 команды по 2 → цепочка «вместе» из 3 человек не помещается,
    // но строгое правило важнее размера команд: одна команда станет втрое больше другой
    const participants = makeParticipants(
      Array.from({ length: 8 }, (_, i) => [`У${i}`, 3] as const),
    )
    const [a, b, c] = participants
    const settings = makeSettings({
      teamCount: 4,
      rules: [
        { type: 'together', id: uid(), enabled: true, a: a!.id, b: b!.id },
        { type: 'together', id: uid(), enabled: true, a: b!.id, b: c!.id },
      ],
    })
    const result = distribute(participants, settings, { seed: SEED })

    // все распределены, никто не потерян
    const all = result.teams.flatMap((t) => t.memberIds)
    expect(new Set(all).size).toBe(8)

    // оба правила выполнены: трое в одной команде
    expect(result.report.ruleResults.map((r) => r.ok)).toEqual([true, true])
    const teams = new Set(
      [a!, b!, c!].map((p) => result.teams.findIndex((t) => t.memberIds.includes(p.id))),
    )
    expect(teams.size).toBe(1)

    // размер команд принесли в жертву правилу: 3/2/2/1 вместо 2/2/2/2
    expect(result.teams.map((t) => t.memberIds.length).sort((x, y) => x - y)).toEqual([1, 2, 2, 3])
  })

  it('желательная группа «вместе» больше команды — лишняя связь рвётся, её правило помечено невыполнимым', () => {
    // та же цепочка из 3 при командах по 2, но правила желательные: размер команд важнее.
    // Первая связь (a, b) помещается и выполняется, вторая уже не влезает — уступает она,
    // а не вся группа целиком
    const participants = makeParticipants(
      Array.from({ length: 8 }, (_, i) => [`У${i}`, 3] as const),
    )
    const [a, b, c] = participants
    const settings = makeSettings({
      teamCount: 4,
      rules: [
        { type: 'together', id: uid(), enabled: true, priority: 'soft', a: a!.id, b: b!.id },
        { type: 'together', id: uid(), enabled: true, priority: 'soft', a: b!.id, b: c!.id },
      ],
    })
    const result = distribute(participants, settings, { seed: SEED })

    // все распределены, размеры по правилу «поровну»
    expect(new Set(result.teams.flatMap((t) => t.memberIds)).size).toBe(8)
    expect(result.teams.map((t) => t.memberIds.length)).toEqual([2, 2, 2, 2])

    // первая связь выполнена, вторая помечена невыполнимой с понятной причиной
    expect(result.report.ruleResults.map((r) => r.ok)).toEqual([true, false])
    expect(result.report.ruleResults[1]?.message).toContain('не помещается')
    const teamOf = (p: Participant): number =>
      result.teams.findIndex((t) => t.memberIds.includes(p.id))
    expect(teamOf(a!)).toBe(teamOf(b!))
    expect(teamOf(c!)).not.toBe(teamOf(b!))
  })

  it('причина «не помещается» видна и в живом отчёте, который считает страница результата', () => {
    const participants = makeParticipants(
      Array.from({ length: 8 }, (_, i) => [`У${i}`, 3] as const),
    )
    const [a, b, c] = participants
    const settings = makeSettings({
      teamCount: 4,
      rules: [
        { type: 'together', id: uid(), enabled: true, priority: 'soft', a: a!.id, b: b!.id },
        { type: 'together', id: uid(), enabled: true, priority: 'soft', a: b!.id, b: c!.id },
      ],
    })
    const result = distribute(participants, settings, { seed: SEED })

    // без причин живой отчёт показывает только факт нарушения…
    const plain = computeReport(result.teams, participants, settings).ruleResults[1]!
    expect(plain.ok).toBe(false)
    expect(plain.message).not.toContain('не помещается')
    // …а с ними — объяснение
    const reasons = impossibleRuleReasons(participants, settings)
    expect(
      computeReport(result.teams, participants, settings, reasons).ruleResults[1]!.message,
    ).toContain('не помещается')
  })

  it('«раздельно» конфликтует с «вместе» — помечено невыполнимым', () => {
    const participants = makeParticipants(
      Array.from({ length: 8 }, (_, i) => [`У${i}`, 3] as const),
    )
    const [a, b] = participants
    const settings = makeSettings({
      teamCount: 2,
      rules: [
        { type: 'together', id: uid(), enabled: true, a: a!.id, b: b!.id },
        { type: 'separate', id: uid(), enabled: true, a: a!.id, b: b!.id },
      ],
    })
    const result = distribute(participants, settings, { seed: SEED })

    const byType = new Map(
      result.report.ruleResults.map((r) => [
        r.label.includes('разных') ? 'separate' : 'together',
        r,
      ]),
    )
    expect(byType.get('together')?.ok).toBe(true)
    expect(byType.get('separate')?.ok).toBe(false)
    expect(byType.get('separate')?.message).toContain('объединены')
  })

  it('лимит внутри связанной группы — помечен невыполнимым', () => {
    // Три chief-engineer связаны «вместе» + лимит 1 → невыполнимо
    const participants = makeParticipants([
      ['С1', 'chief-engineer'],
      ['С2', 'chief-engineer'],
      ['С3', 'chief-engineer'],
      ['М1', 'programmer'],
      ['М2', 'programmer'],
      ['М3', 'programmer'],
      ['М4', 'programmer'],
      ['М5', 'programmer'],
      ['М6', 'programmer'],
    ])
    const [s1, s2] = participants
    const settings = makeSettings({
      teamCount: 3,
      rules: [
        { type: 'together', id: uid(), enabled: true, a: s1!.id, b: s2!.id },
        { type: 'level-cap', id: uid(), enabled: true, position: 'chief-engineer', maxPerTeam: 1 },
      ],
    })
    const result = distribute(participants, settings, { seed: SEED })

    const capResult = result.report.ruleResults.find((r) =>
      r.label.includes('Главный инженер программист'),
    )
    expect(capResult?.ok).toBe(false)
    expect(capResult?.message).toContain('связанной группе')
  })
})

describe('distribute — галочка участия', () => {
  /** `total` участников одного веса, первые `excluded` сняты с галочки */
  function makeWithExcluded(total: number, excluded: number): Participant[] {
    const participants = makeParticipants(
      Array.from({ length: total }, (_, i) => [`У${i}`, 3] as const),
    )
    return participants.map((p, i) => (i < excluded ? { ...p, included: false } : p))
  }

  it('в команды попадают только участвующие; размеры и веса считаются по ним', () => {
    const participants = makeWithExcluded(24, 4) // участвуют 20 → 4 команды по 5
    const result = distribute(participants, makeSettings({ teamCount: 4 }), { seed: SEED })

    const all = result.teams.flatMap((team) => team.memberIds)
    expect(all).toHaveLength(20)
    for (const participant of participants) {
      expect(all.includes(participant.id)).toBe(participant.included)
    }
    expect(result.teams.map((team) => team.memberIds.length)).toEqual([5, 5, 5, 5])
    // суммарный вес — только участвующих: 20 × 3
    expect(result.report.balance.reduce((sum, b) => sum + b.totalWeight, 0)).toBe(60)
  })

  it('исключённый не влияет на раскладку: как будто его нет в списке', () => {
    const active = makeParticipants(Array.from({ length: 12 }, (_, i) => [`У${i}`, (i % 5) + 1]))
    const bystanders = makeParticipants(
      Array.from({ length: 3 }, (_, i) => [`Запасной ${i}`, 5]),
    ).map((p) => ({ ...p, included: false }))
    const settings = makeSettings({ teamCount: 3 })

    const withBystanders = distribute([...active, ...bystanders], settings, { seed: SEED })
    const only = distribute(active, settings, { seed: SEED })

    expect(withBystanders.teams.map((team) => team.memberIds)).toEqual(
      only.teams.map((team) => team.memberIds),
    )
  })

  it('смена галочки меняет подпись входа', () => {
    const participants = makeParticipants(
      Array.from({ length: 8 }, (_, i) => [`У${i}`, 3] as const),
    )
    const settings = makeSettings({ teamCount: 2 })
    const result = distribute(participants, settings, { seed: SEED })

    expect(result.sourceSignature).toBe(distributionSignature(participants, settings))
    const excluded = participants.map((p, i) => (i === 0 ? { ...p, included: false } : p))
    expect(result.sourceSignature).not.toBe(distributionSignature(excluded, settings))
  })

  it('«вместе» с исключённым — правило помечено и названа причина', () => {
    const participants = makeWithExcluded(8, 1)
    const [excluded, partner] = participants
    const settings = makeSettings({
      teamCount: 2,
      rules: [{ type: 'together', id: uid(), enabled: true, a: partner!.id, b: excluded!.id }],
    })
    const result = distribute(participants, settings, { seed: SEED })

    const ruleResult = result.report.ruleResults[0]!
    expect(ruleResult.ok).toBe(false)
    // имя исключённого разрешается по полному списку, а не превращается в «удалённый участник»
    expect(ruleResult.label).toBe(`«У1» и «У0» — в одной команде`)
    expect(ruleResult.message).toBe('«У0» не участвует в распределении')
  })

  it('«вместе», где исключены оба, — причина во множественном числе', () => {
    const participants = makeWithExcluded(8, 2)
    const [first, second] = participants
    const settings = makeSettings({
      teamCount: 2,
      rules: [{ type: 'together', id: uid(), enabled: true, a: first!.id, b: second!.id }],
    })
    const result = distribute(participants, settings, { seed: SEED })

    expect(result.report.ruleResults[0]?.message).toBe('«У0» и «У1» не участвуют в распределении')
  })

  it('«вместе» через исключённого не стягивает остальных в одну группу', () => {
    // вместе(А, Х) и вместе(Х, Б), где Х исключён: А и Б ничего не связывает —
    // раскладка должна совпадать с раскладкой вовсе без правил
    const participants = makeWithExcluded(12, 1)
    const [excluded, a, b] = participants
    const rules = [
      { type: 'together' as const, id: uid(), enabled: true, a: a!.id, b: excluded!.id },
      { type: 'together' as const, id: uid(), enabled: true, a: excluded!.id, b: b!.id },
    ]

    const withRules = distribute(participants, makeSettings({ teamCount: 2, rules }), {
      seed: SEED,
    })
    const withoutRules = distribute(participants, makeSettings({ teamCount: 2 }), { seed: SEED })

    expect(withRules.teams.map((team) => team.memberIds)).toEqual(
      withoutRules.teams.map((team) => team.memberIds),
    )
    expect(withRules.report.ruleResults.map((r) => r.ok)).toEqual([false, false])
  })

  it('«раздельно» с исключённым формально выполнено — они в разных командах', () => {
    const participants = makeWithExcluded(8, 1)
    const [excluded, partner] = participants
    const settings = makeSettings({
      teamCount: 2,
      rules: [{ type: 'separate', id: uid(), enabled: true, a: partner!.id, b: excluded!.id }],
    })
    const result = distribute(participants, settings, { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
  })
})

describe('distribute — отчёт', () => {
  it('баланс считает количество, сумму и средний вес', () => {
    const participants = makeParticipants([
      ['А', 1],
      ['Б', 3],
      ['В', 5],
      ['Г', 1],
      ['Д', 3],
      ['Ф', 5],
    ])
    const result = distribute(participants, makeSettings({ teamCount: 2 }), { seed: SEED })

    expect(result.report.balance).toHaveLength(2)
    for (const balance of result.report.balance) {
      expect(balance.count).toBe(3)
      expect(balance.totalWeight).toBe(9)
      expect(balance.avgWeight).toBeCloseTo(3)
    }
    expect(result.report.spread).toBe(0)
  })

  it('команды без названий получают сгенерированные уникальные имена и уникальные id', () => {
    const participants = makeParticipants(
      Array.from({ length: 6 }, (_, i) => [`У${i}`, 3] as const),
    )
    const result = distribute(participants, makeSettings({ teamCount: 3 }), { seed: SEED })

    const names = result.teams.map((t) => t.name)
    // «Прилагательное животные», например «Огненные капибары»
    for (const name of names) expect(name).toMatch(/^[А-ЯЁ][а-яё]+ [а-яё]+$/)
    expect(new Set(names).size).toBe(3)
    expect(new Set(result.teams.map((t) => t.id)).size).toBe(3)
    expect(result.createdAt).toBeGreaterThan(0)

    // с тем же seed названия детерминированы
    const again = distribute(participants, makeSettings({ teamCount: 3 }), { seed: SEED })
    expect(again.teams.map((t) => t.name)).toEqual(names)
  })

  it('использует пользовательские названия; пустые и пробельные заменяются сгенерированными', () => {
    const participants = makeParticipants(
      Array.from({ length: 6 }, (_, i) => [`У${i}`, 3] as const),
    )
    const result = distribute(
      participants,
      makeSettings({ teamCount: 3, teamNames: ['Красные', '   ', 'Синие киты'] }),
      { seed: SEED },
    )

    const names = result.teams.map((t) => t.name)
    expect(names[0]).toBe('Красные')
    expect(names[2]).toBe('Синие киты')
    // вторая команда — сгенерированное название, не совпадающее с кастомными
    expect(names[1]).toMatch(/^[А-ЯЁ][а-яё]+ [а-яё]+$/)
    expect(new Set(names).size).toBe(3)
  })

  it('названия из настроек попадают в отчёт по балансу', () => {
    const participants = makeParticipants(
      Array.from({ length: 4 }, (_, i) => [`У${i}`, 3] as const),
    )
    const result = distribute(
      participants,
      makeSettings({ teamCount: 2, teamNames: ['Альфа', 'Бета'] }),
      {
        seed: SEED,
      },
    )

    expect(result.teams.map((t) => t.name)).toEqual(['Альфа', 'Бета'])
  })
})

describe('distribute — подпись входа', () => {
  it('подпись совпадает для того же входа и меняется при смене весов', () => {
    const participants = makeParticipants(
      Array.from({ length: 6 }, (_, i) => [`У${i}`, 3] as const),
    )
    const settings = makeSettings({ teamCount: 2 })
    const result = distribute(participants, settings, { seed: SEED })

    expect(result.sourceSignature).toBe(distributionSignature(participants, settings))

    const changed = makeSettings({
      teamCount: 2,
      weights: { ...settings.weights, 'chief-engineer': 9 },
    })
    expect(result.sourceSignature).not.toBe(distributionSignature(participants, changed))
  })

  it('переименование команд (teamNames) не меняет подпись', () => {
    const participants = makeParticipants(
      Array.from({ length: 6 }, (_, i) => [`У${i}`, 3] as const),
    )
    const result = distribute(
      participants,
      makeSettings({ teamCount: 2, teamNames: ['Альфа', 'Бета'] }),
      { seed: SEED },
    )

    expect(result.sourceSignature).toBe(
      distributionSignature(participants, makeSettings({ teamCount: 2 })),
    )
  })

  it('добавление или смена ранга участника меняет подпись', () => {
    const participants = makeParticipants(
      Array.from({ length: 4 }, (_, i) => [`У${i}`, 3] as const),
    )
    const settings = makeSettings({ teamCount: 2 })
    const result = distribute(participants, settings, { seed: SEED })

    const grown = [...participants, makeParticipants([['Новый', 2]])[0]!]
    expect(result.sourceSignature).not.toBe(distributionSignature(grown, settings))

    const repositioned = participants.map((p, i) =>
      i === 0 ? { ...p, position: 'chief-engineer' as const } : p,
    )
    expect(result.sourceSignature).not.toBe(distributionSignature(repositioned, settings))
  })

  it('переименование и смена прозвища не меняют подпись — состав команд от них не зависит', () => {
    const participants = makeParticipants(
      Array.from({ length: 6 }, (_, i) => [`У${i}`, 3] as const),
    )
    const settings = makeSettings({ teamCount: 2 })
    const result = distribute(participants, settings, { seed: SEED })

    const renamed = participants.map((p, i) =>
      i === 0 ? { ...p, fullName: 'Новое ФИО', nickname: 'Новый ёж' } : p,
    )
    expect(result.sourceSignature).toBe(distributionSignature(renamed, settings))
  })

  it('пользовательский ранг участвует в весах, балансе и подписи', () => {
    const lead = { id: 'lead', label: 'Тимлид', short: 'ТИМ', weight: 10 }
    const participants: Participant[] = [
      ...makeParticipants([
        ['А', 3],
        ['Б', 3],
      ]),
      { id: uid(), fullName: 'Лид', position: lead.id, nickname: '', included: true },
    ]
    const settings = makeSettings({ teamCount: 2, customPositions: [lead] })
    const result = distribute(participants, settings, { seed: SEED })

    // суммарный вес всех команд учитывает вес кастомного ранга
    const total = result.report.balance.reduce((sum, b) => sum + b.totalWeight, 0)
    expect(total).toBe(3 + 3 + 10)

    // смена веса кастомного ранга меняет подпись
    expect(result.sourceSignature).toBe(distributionSignature(participants, settings))
    const changed = makeSettings({
      teamCount: 2,
      customPositions: [{ ...lead, weight: 11 }],
    })
    expect(result.sourceSignature).not.toBe(distributionSignature(participants, changed))
  })

  it('скрытый ранг God участвует в распределении с весом 100', () => {
    const participants: Participant[] = [
      ...makeParticipants([
        ['А', 3],
        ['Б', 3],
      ]),
      { id: uid(), fullName: 'Бог', position: 'god', nickname: '', included: true },
    ]
    const settings = makeSettings({ teamCount: 2 })
    const result = distribute(participants, settings, { seed: SEED })

    const total = result.report.balance.reduce((sum, b) => sum + b.totalWeight, 0)
    expect(total).toBe(3 + 3 + 100)
  })
})

describe('distribute — новые правила размещения', () => {
  /** В какой команде (индекс) оказался участник */
  const teamIndexOf = (result: ReturnType<typeof distribute>, participantId: string): number =>
    result.teams.findIndex((team) => team.memberIds.includes(participantId))

  it('минимум ранга: в каждой команде есть нужное число участников ранга', () => {
    // 4 лидера и 8 обычных — по 2 лида на команду при 2 командах
    const participants = makeParticipants([
      ['Л1', 4],
      ['Л2', 4],
      ['Л3', 4],
      ['Л4', 4],
      ...Array.from({ length: 8 }, (_, i): [string, number] => [`О${i}`, 3]),
    ])
    const rules = [
      {
        type: 'level-min' as const,
        id: uid(),
        enabled: true,
        position: 'lead-engineer',
        minPerTeam: 2,
      },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
    for (const team of result.teams) {
      const leads = team.memberIds.filter(
        (id) => participants.find((p) => p.id === id)?.position === 'lead-engineer',
      )
      expect(leads).toHaveLength(2)
    }
  })

  it('минимум ранга на несколько рангов: учитывается сумма по выбранным', () => {
    // 3 «старших» (3) и 3 «ведущих» (4) = 6 сильных, по 3 на команду
    const participants = makeParticipants([
      ['С1', 3],
      ['С2', 3],
      ['С3', 3],
      ['В1', 4],
      ['В2', 4],
      ['В3', 4],
      ...Array.from({ length: 6 }, (_, i): [string, number] => [`О${i}`, 1]),
    ])
    const rules = [
      {
        type: 'level-min' as const,
        id: uid(),
        enabled: true,
        position: 'senior-engineer',
        positions: ['senior-engineer', 'lead-engineer'],
        minPerTeam: 3,
      },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
    const strong = new Set(['senior-engineer', 'lead-engineer'])
    for (const team of result.teams) {
      const count = team.memberIds.filter((id) =>
        strong.has(participants.find((p) => p.id === id)!.position),
      ).length
      expect(count).toBe(3)
    }
  })

  it('лимит на несколько рангов ограничивает суммарное число', () => {
    // 6 сильных (по 3 каждого вида) — при лимите 3 на команду сильные делятся поровну
    const participants = makeParticipants([
      ['С1', 3],
      ['С2', 3],
      ['С3', 3],
      ['В1', 4],
      ['В2', 4],
      ['В3', 4],
      ...Array.from({ length: 6 }, (_, i): [string, number] => [`О${i}`, 1]),
    ])
    const rules = [
      {
        type: 'level-cap' as const,
        id: uid(),
        enabled: true,
        position: 'senior-engineer',
        positions: ['senior-engineer', 'lead-engineer'],
        maxPerTeam: 3,
      },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
    const strong = new Set(['senior-engineer', 'lead-engineer'])
    for (const team of result.teams) {
      const count = team.memberIds.filter((id) =>
        strong.has(participants.find((p) => p.id === id)!.position),
      ).length
      expect(count).toBeLessThanOrEqual(3)
    }
  })

  it('закрепление: участник всегда в указанной команде, остальные раскладываются', () => {
    const participants = makeParticipants(
      Array.from({ length: 8 }, (_, i) => [`У${i}`, (i % 5) + 1] as const),
    )
    const [captain, ...rest] = participants
    const rules = [
      { type: 'pin' as const, id: uid(), enabled: true, participantId: captain!.id, teamIndex: 1 },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    expect(teamIndexOf(result, captain!.id)).toBe(1)
    expect(result.report.ruleResults[0]?.ok).toBe(true)
    // никто не потерялся
    const all = result.teams.flatMap((team) => team.memberIds)
    expect(all).toHaveLength(rest.length + 1)
  })

  it('закрепление за несуществующей командой блокирует распределение на этапе валидации', () => {
    const participants = makeParticipants(
      Array.from({ length: 4 }, (_, i) => [`У${i}`, 3] as const),
    )
    const rules = [
      {
        type: 'pin' as const,
        id: uid(),
        enabled: true,
        participantId: participants[0]!.id,
        teamIndex: 5,
      },
    ]

    // команда 6 не существует — валидация не пропускает такой вход
    const issues = validateDistributionInput(participants, makeSettings({ teamCount: 2, rules }))
    expect(issues).toHaveLength(1)
    expect(issues[0]?.message).toContain('команд всего 2')
    expect(() =>
      distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED }),
    ).toThrow()
  })

  it('группа «вместе»: три и более участников в одной команде', () => {
    const participants = makeParticipants(
      Array.from({ length: 8 }, (_, i) => [`У${i}`, 3] as const),
    )
    const group = participants.slice(0, 3).map((p) => p.id)
    const rules = [{ type: 'group-together' as const, id: uid(), enabled: true, memberIds: group }]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
    const teams = new Set(group.map((id) => teamIndexOf(result, id)))
    expect(teams.size).toBe(1)
  })

  it('группа «раздельно»: каждый в своей команде', () => {
    const participants = makeParticipants(
      Array.from({ length: 8 }, (_, i) => [`У${i}`, 3] as const),
    )
    const group = participants.slice(0, 3).map((p) => p.id)
    const rules = [{ type: 'group-separate' as const, id: uid(), enabled: true, memberIds: group }]
    const result = distribute(participants, makeSettings({ teamCount: 3, rules }), { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
    const teams = new Set(group.map((id) => teamIndexOf(result, id)))
    expect(teams.size).toBe(3)
  })

  it('строгая группа не разбивается ради размера команд, когда четверым тесно по трое', () => {
    // 24 участника, 8 команд по 3: четвёрка не помещается, но строгое правило важнее.
    // Раньше штраф за размер равнялся штрафу за правило, и группа молча разбивалась.
    const participants = makeParticipants(
      Array.from({ length: 24 }, (_, i): [string, number] => [`У${i}`, (i % 5) + 1]),
    )
    const group = participants.slice(0, 4).map((p) => p.id)
    const rules = [{ type: 'group-together' as const, id: uid(), enabled: true, memberIds: group }]
    const result = distribute(participants, makeSettings({ teamCount: 8, rules }), { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
    expect(new Set(group.map((id) => teamIndexOf(result, id))).size).toBe(1)
    // размером поступились: одна команда из четырёх и одна из двух
    expect(result.teams.map((t) => t.memberIds.length).sort((x, y) => x - y)).toEqual([
      2, 3, 3, 3, 3, 3, 3, 4,
    ])
  })

  it('то же в режиме «границы»: минимальный размер команды не перевешивает строгое правило', () => {
    const participants = makeParticipants(
      Array.from({ length: 24 }, (_, i): [string, number] => [`У${i}`, (i % 5) + 1]),
    )
    const group = participants.slice(0, 4).map((p) => p.id)
    const rules = [{ type: 'group-together' as const, id: uid(), enabled: true, memberIds: group }]
    const settings = makeSettings({
      teamCount: 8,
      sizingMode: 'limits',
      minSize: 3,
      maxSize: 10,
      rules,
    })
    const result = distribute(participants, settings, { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
    expect(new Set(group.map((id) => teamIndexOf(result, id))).size).toBe(1)
    expect(result.teams.map((t) => t.memberIds.length).sort((x, y) => x - y)).toEqual([
      2, 3, 3, 3, 3, 3, 3, 4,
    ])
  })

  it('наставничество: с каждым «младшим» в команде есть «старший»', () => {
    // 2 джуна и 2 сеньора, 2 команды — в каждой команде должен быть сеньор, если есть джун
    const participants = makeParticipants([
      ['Д1', 1],
      ['Д2', 1],
      ['С1', 3],
      ['С2', 3],
      ...Array.from({ length: 4 }, (_, i): [string, number] => [`О${i}`, 2]),
    ])
    const rules = [
      {
        type: 'mentor' as const,
        id: uid(),
        enabled: true,
        juniorPosition: 'programmer',
        mentorPosition: 'senior-engineer',
      },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
    for (const team of result.teams) {
      const positions = team.memberIds.map((id) => participants.find((p) => p.id === id)!.position)
      const hasJunior = positions.includes('programmer')
      const hasSenior = positions.includes('senior-engineer')
      if (hasJunior) expect(hasSenior).toBe(true)
    }
  })

  it('желательное правило уступает строгому, но помечается в отчёте', () => {
    // Строгое «вместе» требует пару в одной команде; желательное «раздельно» для той же пары — противоречие.
    const participants = makeParticipants(
      Array.from({ length: 8 }, (_, i) => [`У${i}`, 3] as const),
    )
    const [a, b] = participants
    const rules = [
      { type: 'together' as const, id: uid(), enabled: true, a: a!.id, b: b!.id },
      {
        type: 'separate' as const,
        id: uid(),
        enabled: true,
        priority: 'soft' as const,
        a: a!.id,
        b: b!.id,
      },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    // Вместе — выполнено (строгое), раздельно — нарушено, но помечено как мягкое
    const together = result.report.ruleResults.find((r) => r.label.includes('в одной команде'))!
    const separate = result.report.ruleResults.find((r) => r.label.includes('в разных командах'))!
    expect(together.ok).toBe(true)
    expect(separate.ok).toBe(false)
    expect(separate.soft).toBe(true)
    expect(together.soft).toBeFalsy()
  })

  it('желательное правило выполняется, если не мешает остальным', () => {
    // Желательный минимум ранга выполним — алгоритм его удовлетворит, т.к. штраф меньше, но не нулевой
    const participants = makeParticipants([
      ['Л1', 4],
      ['Л2', 4],
      ...Array.from({ length: 6 }, (_, i): [string, number] => [`О${i}`, 3]),
    ])
    const rules = [
      {
        type: 'level-min' as const,
        id: uid(),
        enabled: true,
        priority: 'soft' as const,
        position: 'lead-engineer',
        minPerTeam: 1,
      },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
    expect(result.report.ruleResults[0]?.soft).toBe(true)
    for (const team of result.teams) {
      expect(
        team.memberIds.some(
          (id) => participants.find((p) => p.id === id)?.position === 'lead-engineer',
        ),
      ).toBe(true)
    }
  })
})

describe('distribute — строгое правило важнее желательного уже при кластеризации', () => {
  const eight = (): Participant[] =>
    makeParticipants(Array.from({ length: 8 }, (_, i) => [`У${i}`, 3] as const))
  const teamIndexOf = (result: DistributionResult, id: string): number =>
    result.teams.findIndex((team) => team.memberIds.includes(id))

  it('строгое «раздельно» побеждает желательное «вместе» для той же пары', () => {
    // Раньше желательная связь объединяла пару, а «невыполнимым» объявлялось строгое правило
    const participants = eight()
    const [a, b] = participants
    const rules = [
      {
        type: 'together' as const,
        id: uid(),
        enabled: true,
        priority: 'soft' as const,
        a: a!.id,
        b: b!.id,
      },
      { type: 'separate' as const, id: uid(), enabled: true, a: a!.id, b: b!.id },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    const [softTogether, strictSeparate] = result.report.ruleResults
    expect(strictSeparate?.ok).toBe(true)
    expect(softTogether?.ok).toBe(false)
    expect(softTogether?.soft).toBe(true)
    expect(softTogether?.message).toContain('строгому правилу «раздельно»')
    expect(teamIndexOf(result, a!.id)).not.toBe(teamIndexOf(result, b!.id))
  })

  it('строгий лимит ранга побеждает желательную группу «вместе»', () => {
    const participants = makeParticipants([
      ...(['ГИП 1', 'ГИП 2', 'ГИП 3'] as const).map((name): [string, Position] => [
        name,
        'chief-engineer',
      ]),
      ...Array.from({ length: 9 }, (_, i): [string, Position] => [`О${i}`, 'engineer']),
    ])
    const chiefs = participants.slice(0, 3).map((p) => p.id)
    const rules = [
      {
        type: 'group-together' as const,
        id: uid(),
        enabled: true,
        priority: 'soft' as const,
        memberIds: chiefs,
      },
      {
        type: 'level-cap' as const,
        id: uid(),
        enabled: true,
        position: 'chief-engineer',
        maxPerTeam: 2,
      },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    const [softGroup, strictCap] = result.report.ruleResults
    expect(strictCap?.ok).toBe(true)
    expect(softGroup?.ok).toBe(false)
    expect(softGroup?.message).toContain('строгому лимиту ранга')
    // трое ГИПов больше не в одной команде
    expect(new Set(chiefs.map((id) => teamIndexOf(result, id))).size).toBe(2)
  })

  it('строгие закрепления за разные команды побеждают желательное «вместе»', () => {
    const participants = eight()
    const [a, b] = participants
    const rules = [
      {
        type: 'together' as const,
        id: uid(),
        enabled: true,
        priority: 'soft' as const,
        a: a!.id,
        b: b!.id,
      },
      { type: 'pin' as const, id: uid(), enabled: true, participantId: a!.id, teamIndex: 0 },
      { type: 'pin' as const, id: uid(), enabled: true, participantId: b!.id, teamIndex: 1 },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    const [softTogether, pinA, pinB] = result.report.ruleResults
    expect(pinA?.ok).toBe(true)
    expect(pinB?.ok).toBe(true)
    expect(softTogether?.ok).toBe(false)
    expect(softTogether?.message).toContain('закреплению')
    expect(teamIndexOf(result, a!.id)).toBe(0)
    expect(teamIndexOf(result, b!.id)).toBe(1)
  })

  it('в строгой группе желательное закрепление уступает строгому независимо от порядка правил', () => {
    for (const softFirst of [false, true]) {
      const participants = eight()
      const [a, b] = participants
      const strictPin = {
        type: 'pin' as const,
        id: uid(),
        enabled: true,
        participantId: a!.id,
        teamIndex: 0,
      }
      const softPin = {
        type: 'pin' as const,
        id: uid(),
        enabled: true,
        priority: 'soft' as const,
        participantId: b!.id,
        teamIndex: 1,
      }
      const rules = [
        { type: 'together' as const, id: uid(), enabled: true, a: a!.id, b: b!.id },
        ...(softFirst ? [softPin, strictPin] : [strictPin, softPin]),
      ]
      const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

      const together = result.report.ruleResults.find((r) => r.label.includes('в одной команде'))!
      expect(together.ok).toBe(true)
      const pinResults = result.report.ruleResults.filter((r) => r !== together)
      expect(pinResults.find((r) => r.ruleId === strictPin.id)?.ok).toBe(true)
      expect(pinResults.find((r) => r.ruleId === softPin.id)?.ok).toBe(false)
      expect(pinResults.find((r) => r.ruleId === softPin.id)?.message).toContain('«вместе»')
      expect(teamIndexOf(result, a!.id)).toBe(0)
      expect(teamIndexOf(result, b!.id)).toBe(0)
    }
  })

  it('желательная связь не трогает строгую пару, но уступает, если группа не помещается', () => {
    // строгая пара (a, b) + желательная (b, c) при командах по 2
    const participants = eight()
    const [a, b, c] = participants
    const rules = [
      { type: 'together' as const, id: uid(), enabled: true, a: a!.id, b: b!.id },
      {
        type: 'together' as const,
        id: uid(),
        enabled: true,
        priority: 'soft' as const,
        a: b!.id,
        b: c!.id,
      },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 4, rules }), { seed: SEED })

    expect(result.report.ruleResults.map((r) => r.ok)).toEqual([true, false])
    expect(result.report.ruleResults[1]?.message).toContain('не помещается')
    expect(result.teams.map((t) => t.memberIds.length)).toEqual([2, 2, 2, 2])
    expect(teamIndexOf(result, a!.id)).toBe(teamIndexOf(result, b!.id))
    expect(teamIndexOf(result, c!.id)).not.toBe(teamIndexOf(result, b!.id))
  })

  it('спор двух желательных: «вместе» связывает пару, «раздельно» помечается желательным нарушением', () => {
    const participants = eight()
    const [a, b] = participants
    const rules = [
      {
        type: 'together' as const,
        id: uid(),
        enabled: true,
        priority: 'soft' as const,
        a: a!.id,
        b: b!.id,
      },
      {
        type: 'separate' as const,
        id: uid(),
        enabled: true,
        priority: 'soft' as const,
        a: a!.id,
        b: b!.id,
      },
    ]
    const result = distribute(participants, makeSettings({ teamCount: 2, rules }), { seed: SEED })

    const [softTogether, softSeparate] = result.report.ruleResults
    expect(softTogether?.ok).toBe(true)
    expect(softSeparate?.ok).toBe(false)
    expect(softSeparate?.soft).toBe(true)
    expect(softSeparate?.message).toContain('объединены')
  })
})

describe('computeReport — размеры команд и отсутствующие в командах', () => {
  const makeSix = (): Participant[] =>
    makeParticipants(Array.from({ length: 6 }, (_, i) => [`У${i}`, 3] as const))

  it('после распределения размеры в границах; ручной перенос за границы отмечается в балансе', () => {
    const participants = makeSix()
    const settings = makeSettings({ teamCount: 2 })
    const result = distribute(participants, settings, { seed: SEED })

    const fresh = computeReport(result.teams, participants, settings)
    expect(fresh.sizeBounds).toEqual({ min: 3, max: 3 })
    expect(fresh.balance.map((b) => b.sizeIssue)).toEqual([undefined, undefined])

    // переносим одного из первой команды во вторую: стало 2 и 4 вместо 3 и 3
    const [moved] = result.teams[0]!.memberIds
    const teams = [
      { ...result.teams[0]!, memberIds: result.teams[0]!.memberIds.filter((id) => id !== moved) },
      { ...result.teams[1]!, memberIds: [...result.teams[1]!.memberIds, moved!] },
    ]
    const manual = computeReport(teams, participants, settings)
    expect(manual.sizeBounds).toEqual({ min: 3, max: 3 })
    expect(manual.balance.map((b) => b.sizeIssue)).toEqual(['small', 'large'])
  })

  it('в режиме «границы» пределы берутся из настроек, а не из фактического размера', () => {
    const participants = makeSix()
    const settings = makeSettings({ teamCount: 2, sizingMode: 'limits', minSize: 2, maxSize: 4 })
    const result = distribute(participants, settings, { seed: SEED })

    const [moved] = result.teams[0]!.memberIds
    const teams = [
      { ...result.teams[0]!, memberIds: result.teams[0]!.memberIds.filter((id) => id !== moved) },
      { ...result.teams[1]!, memberIds: [...result.teams[1]!.memberIds, moved!] },
    ]
    const report = computeReport(teams, participants, settings)

    // 2 и 4 — внутри границ 2–4
    expect(report.sizeBounds).toEqual({ min: 2, max: 4 })
    expect(report.balance.map((b) => b.sizeIssue)).toEqual([undefined, undefined])
  })

  it('«поровну»: границы считаются от людей в командах, а не от списка участников', () => {
    // результат устарел: в списках уже 7 человек, а в командах остались 6
    const participants = makeSix()
    const settings = makeSettings({ teamCount: 2 })
    const result = distribute(participants, settings, { seed: SEED })
    const grown = [...participants, ...makeParticipants([['Новый', 3]])]

    const report = computeReport(result.teams, grown, settings)

    expect(report.sizeBounds).toEqual({ min: 3, max: 3 })
    expect(report.balance.map((b) => b.sizeIssue)).toEqual([undefined, undefined])
  })

  it('«раздельно» для группы не считает нарушением исключённых, которых нет ни в одной команде', () => {
    // раньше двое исключённых попадали в одну «пустую» команду и давали ложное нарушение
    const participants = makeSix()
    participants[2] = { ...participants[2]!, included: false }
    participants[3] = { ...participants[3]!, included: false }
    const settings = makeSettings({
      teamCount: 2,
      rules: [
        {
          type: 'group-separate',
          id: uid(),
          enabled: true,
          memberIds: participants.slice(0, 4).map((p) => p.id),
        },
      ],
    })
    const result = distribute(participants, settings, { seed: SEED })

    expect(result.report.ruleResults[0]?.ok).toBe(true)
  })

  it('«вместе» с участвующим, который ещё не попал в команды, объясняет причину, а не пишет «?»', () => {
    const participants = makeSix()
    const settings = makeSettings({
      teamCount: 2,
      rules: [
        {
          type: 'together',
          id: uid(),
          enabled: true,
          a: participants[0]!.id,
          b: participants[4]!.id,
        },
      ],
    })
    // команды собраны без пятого участника — как после добавления человека к готовому результату
    const teams = [
      { id: 't1', name: 'Команда 1', memberIds: participants.slice(0, 2).map((p) => p.id) },
      { id: 't2', name: 'Команда 2', memberIds: participants.slice(2, 4).map((p) => p.id) },
    ]

    const ruleResult = computeReport(teams, participants, settings).ruleResults[0]!

    expect(ruleResult.ok).toBe(false)
    expect(ruleResult.message).toBe('«У4» ещё не в командах — перераспределите')
  })
})
