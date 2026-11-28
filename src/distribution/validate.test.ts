import { describe, expect, it } from 'vitest'
import { validateDistributionInput } from './validate'
import type { Participant, Settings } from '@/domain/types'
import { DEFAULT_SETTINGS } from '@/stores/app-store'

function makeParticipants(
  count: number,
  position: Participant['position'] = 'senior-engineer',
): Participant[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    fullName: `Участник ${i + 1}`,
    position,
    nickname: '',
    included: true,
  }))
}

function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return { ...structuredClone(DEFAULT_SETTINGS), ...overrides }
}

describe('validateDistributionInput', () => {
  it('пустой список — проблема', () => {
    expect(validateDistributionInput([], makeSettings({ teamCount: 2 }))[0]?.message).toContain(
      'Добавьте',
    )
  })

  it('участников меньше, чем команд — проблема', () => {
    const issues = validateDistributionInput(makeParticipants(3), makeSettings({ teamCount: 4 }))
    expect(issues.some((issue) => issue.message.includes('меньше'))).toBe(true)
  })

  it('limits: не хватает участников на минимум — проблема', () => {
    const settings = makeSettings({ teamCount: 2, sizingMode: 'limits', minSize: 6, maxSize: 10 })
    const issues = validateDistributionInput(makeParticipants(10), settings)
    expect(issues.some((issue) => issue.message.includes('Не хватает'))).toBe(true)
  })

  it('limits: слишком много участников — проблема', () => {
    const settings = makeSettings({ teamCount: 2, sizingMode: 'limits', minSize: 1, maxSize: 5 })
    const issues = validateDistributionInput(makeParticipants(15), settings)
    expect(issues.some((issue) => issue.message.includes('Слишком много'))).toBe(true)
  })

  it('корректный вход — без проблем', () => {
    expect(validateDistributionInput(makeParticipants(24), makeSettings({ teamCount: 4 }))).toEqual(
      [],
    )
  })
})

describe('validateDistributionInput — галочка участия', () => {
  /** Первые `excluded` участников снимаются с галочки */
  const excludeSome = (participants: Participant[], excluded: number): Participant[] =>
    participants.map((p, i) => (i < excluded ? { ...p, included: false } : p))

  it('считает только участвующих: без исключённых норма, с ними — участников меньше, чем команд', () => {
    const participants = makeParticipants(6)
    const settings = makeSettings({ teamCount: 4 })

    expect(validateDistributionInput(excludeSome(participants, 2), settings)).toEqual([])
    const issues = validateDistributionInput(excludeSome(participants, 4), settings)
    expect(issues.some((issue) => issue.message.includes('(2) меньше'))).toBe(true)
  })

  it('limits: границы проверяются по участвующим, а не по всему списку', () => {
    const settings = makeSettings({ teamCount: 2, sizingMode: 'limits', minSize: 3, maxSize: 5 })
    // в списке 6 (помещаются), но двое исключены — участвующих 4 при минимуме 2 × 3
    const issues = validateDistributionInput(excludeSome(makeParticipants(6), 2), settings)
    expect(issues.some((issue) => issue.message.includes('Не хватает'))).toBe(true)
  })

  it('все исключены — подсказка про галочку, а не про пустой список', () => {
    const issues = validateDistributionInput(
      excludeSome(makeParticipants(3), 3),
      makeSettings({ teamCount: 2 }),
    )
    expect(issues).toHaveLength(1)
    expect(issues[0]!.message).toContain('исключены')
    expect(issues[0]!.message).not.toContain('Добавьте')
  })
})

describe('validateDistributionInput — закрепление за несуществующей командой', () => {
  const pinRules = (participants: Participant[], teamIndex: number): Settings['rules'] =>
    participants.map((p) => ({
      type: 'pin' as const,
      id: `pin-${p.id}`,
      enabled: true,
      participantId: p.id,
      teamIndex,
    }))

  it('в сообщении есть имя участника — по нему правило находят в списке', () => {
    const participants = makeParticipants(3)
    const issues = validateDistributionInput(
      participants,
      makeSettings({ teamCount: 2, rules: pinRules(participants.slice(0, 1), 2) }),
    )

    expect(issues).toHaveLength(1)
    expect(issues[0]!.message).toBe(
      'Закрепление «Участник 1» за «Командой 3» невыполнимо: команд всего 2',
    )
  })

  it('два закрепления дают разные сообщения — не одинаковые строки-дубли', () => {
    const participants = makeParticipants(3)
    const issues = validateDistributionInput(
      participants,
      makeSettings({ teamCount: 2, rules: pinRules(participants.slice(0, 2), 2) }),
    )

    expect(issues).toHaveLength(2)
    expect(new Set(issues.map((issue) => issue.message)).size).toBe(2)
  })
})
