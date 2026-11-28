import { POSITION_BY_ID, type Position } from './positions'
import type { LevelCapRule, LevelMinRule, Participant, Rule } from './types'

/** Список рангов, к которым применяется правило лимита или минимума */
export function positionsOfRule(
  rule: Pick<LevelCapRule | LevelMinRule, 'position' | 'positions'>,
): Position[] {
  if (rule.positions && rule.positions.length > 0) {
    return Array.from(new Set(rule.positions))
  }
  return [rule.position]
}

/** Ссылается ли правило на ранг — лимит, минимум или наставничество */
export function ruleUsesPosition(rule: Rule, position: Position): boolean {
  switch (rule.type) {
    case 'level-cap':
    case 'level-min':
      return positionsOfRule(rule).includes(position)
    case 'mentor':
      return rule.juniorPosition === position || rule.mentorPosition === position
    default:
      return false
  }
}

/**
 * Сколько участников и правил используют ранг. Единственный источник правды
 * о занятости ранга: и стор, и карточка весов считают по нему, поэтому кнопка
 * удаления никогда не бывает активной для ранга, который стор откажется удалять.
 */
export function countPositionUsage(
  participants: readonly Pick<Participant, 'position'>[],
  rules: readonly Rule[],
  position: Position,
): number {
  const people = participants.filter((p) => p.position === position).length
  const relatedRules = rules.filter((rule) => ruleUsesPosition(rule, position)).length
  return people + relatedRules
}

export function isSoftRule(rule: Pick<Rule, 'priority'>): boolean {
  return rule.priority === 'soft'
}

/**
 * Человекочитаемое описание правила — для списка правил и отчёта.
 * `getParticipant` может вернуть undefined (участник удалён).
 * `positionLabelOf` возвращает название ранга (встроенного или пользовательского).
 * `teamNameOf` возвращает название команды по 0-based индексу.
 */
export function describeRule(
  rule: Rule,
  getParticipant: (id: string) => Participant | undefined,
  positionLabelOf: (position: Position) => string = (position) =>
    POSITION_BY_ID[position as keyof typeof POSITION_BY_ID]?.label ?? String(position),
  teamNameOf: (teamIndex: number) => string = (teamIndex) => `Команда ${teamIndex + 1}`,
): string {
  const nameOf = (id: string): string => getParticipant(id)?.fullName ?? 'удалённый участник'
  const formatPositions = (positions: readonly Position[]): string =>
    positions.map((pos) => positionLabelOf(pos)).join(' / ')

  switch (rule.type) {
    case 'together':
      return `«${nameOf(rule.a)}» и «${nameOf(rule.b)}» — в одной команде`
    case 'separate':
      return `«${nameOf(rule.a)}» и «${nameOf(rule.b)}» — в разных командах`
    case 'group-together':
      return `${rule.memberIds.map((id) => `«${nameOf(id)}»`).join(', ')} — все в одной команде`
    case 'group-separate':
      return `${rule.memberIds.map((id) => `«${nameOf(id)}»`).join(', ')} — все в разных командах`
    case 'level-cap': {
      const label = formatPositions(positionsOfRule(rule))
      return `не больше ${rule.maxPerTeam} × ${label} в команде`
    }
    case 'level-min': {
      const label = formatPositions(positionsOfRule(rule))
      return `минимум ${rule.minPerTeam} × ${label} в команде`
    }
    case 'pin':
      return `«${nameOf(rule.participantId)}» — всегда в «${teamNameOf(rule.teamIndex)}»`
    case 'mentor':
      return `с «${positionLabelOf(rule.juniorPosition)}» должен быть «${positionLabelOf(rule.mentorPosition)}»`
  }
}
