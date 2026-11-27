import { POSITION_BY_ID, type Position } from './positions'
import type { LevelCapRule, LevelMinRule, Participant, Rule } from './types'

/** Список рангов, к которым применяется правило лимита или минимума */
export function positionsOfRule(rule: Pick<LevelCapRule | LevelMinRule, 'position' | 'positions'>): Position[] {
  if (rule.positions && rule.positions.length > 0) {
    return Array.from(new Set(rule.positions))
  }
  return [rule.position]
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
