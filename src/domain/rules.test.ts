import { describe, expect, it } from 'vitest'
import { countPositionUsage, describeRule, ruleUsesPosition } from './rules'
import { uid } from './id'
import type { Participant, Rule, RuleInput } from './types'

const person = (position: Participant['position']): Participant => ({
  id: uid(),
  fullName: 'Иванов',
  position,
  nickname: '',
  included: true,
})

const rule = (input: RuleInput): Rule => ({ ...input, id: uid(), enabled: true })

describe('ruleUsesPosition', () => {
  it('лимит и минимум учитывают и одиночный ранг, и весь список рангов', () => {
    const single = rule({ type: 'level-cap', position: 'programmer', maxPerTeam: 2 })
    const many = rule({
      type: 'level-min',
      position: 'programmer',
      positions: ['programmer', 'lead-engineer'],
      minPerTeam: 1,
    })
    expect(ruleUsesPosition(single, 'programmer')).toBe(true)
    expect(ruleUsesPosition(single, 'lead-engineer')).toBe(false)
    // «lead-engineer» не первый в списке — раньше такая занятость в карточке весов терялась
    expect(ruleUsesPosition(many, 'lead-engineer')).toBe(true)
  })

  it('наставничество занято обоими рангами; остальные правила рангов не касаются', () => {
    const mentor = rule({
      type: 'mentor',
      juniorPosition: 'programmer',
      mentorPosition: 'chief-engineer',
    })
    expect(ruleUsesPosition(mentor, 'programmer')).toBe(true)
    expect(ruleUsesPosition(mentor, 'chief-engineer')).toBe(true)
    expect(ruleUsesPosition(mentor, 'engineer')).toBe(false)

    const a = person('programmer')
    const b = person('engineer')
    for (const other of [
      rule({ type: 'together', a: a.id, b: b.id }),
      rule({ type: 'group-separate', memberIds: [a.id, b.id] }),
      rule({ type: 'pin', participantId: a.id, teamIndex: 0 }),
    ]) {
      expect(ruleUsesPosition(other, 'programmer')).toBe(false)
    }
  })
})

describe('countPositionUsage', () => {
  it('складывает участников и все виды правил, ссылающиеся на ранг', () => {
    const rules: Rule[] = [
      rule({
        type: 'level-cap',
        position: 'programmer',
        positions: ['engineer', 'programmer'],
        maxPerTeam: 2,
      }),
      rule({ type: 'level-min', position: 'programmer', minPerTeam: 1 }),
      rule({ type: 'mentor', juniorPosition: 'programmer', mentorPosition: 'chief-engineer' }),
      rule({ type: 'mentor', juniorPosition: 'engineer', mentorPosition: 'lead-engineer' }),
    ]
    const people = [person('programmer'), person('programmer'), person('engineer')]

    // 2 участника + лимит (через список) + минимум + наставничество подопечным
    expect(countPositionUsage(people, rules, 'programmer')).toBe(5)
    // участник + лимит через список + наставничество подопечным
    expect(countPositionUsage(people, rules, 'engineer')).toBe(3)
    expect(countPositionUsage(people, rules, 'lead-engineer')).toBe(1)
    expect(countPositionUsage(people, rules, 'senior-engineer')).toBe(0)
  })
})

describe('describeRule', () => {
  it('описывает правило словами независимо от того, где оно показано', () => {
    const a = person('programmer')
    expect(
      describeRule(rule({ type: 'pin', participantId: a.id, teamIndex: 1 }), (id) =>
        id === a.id ? a : undefined,
      ),
    ).toBe('«Иванов» — всегда в «Команда 2»')
  })
})
