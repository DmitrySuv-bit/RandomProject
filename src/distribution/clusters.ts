import { weightOfPosition, type Position } from '@/domain/positions'
import { positionsOfRule, isSoftRule } from '@/domain/rules'
import type {
  GroupTogetherRule,
  LevelCapRule,
  LevelMinRule,
  MentorRule,
  Participant,
  PinRule,
  Rule,
  Settings,
  TogetherRule,
} from '@/domain/types'

/** Атомарная единица распределения: одиночный участник или связанная группа */
export interface Unit {
  memberIds: string[]
  weight: number
  size: number
  positionCounts: Map<Position, number>
}

export interface ClusteringOutcome {
  units: Unit[]
  /** ruleId → причина, почему правило заведомо невыполнимо (для отчёта) */
  impossibleRules: Map<string, string>
  /** Выполнимые цели для оптимизации */
  togetherPairs: ReadonlyArray<{ ruleId: string; a: string; b: string }>
  separatePairs: ReadonlyArray<{ ruleId: string; a: string; b: string }>
  groupTogethers: ReadonlyArray<{ ruleId: string; memberIds: readonly string[] }>
  groupSeparates: ReadonlyArray<{ ruleId: string; memberIds: readonly string[] }>
  levelCaps: ReadonlyArray<{ ruleId: string; positions: readonly Position[]; maxPerTeam: number }>
  levelMins: ReadonlyArray<{ ruleId: string; positions: readonly Position[]; minPerTeam: number }>
  pins: ReadonlyArray<{ ruleId: string; participantId: string; teamIndex: number }>
  mentors: ReadonlyArray<{ ruleId: string; junior: Position; mentor: Position }>
  softRuleIds: ReadonlySet<string>
  teamCount: number
}

/**
 * Кластеризация правил «вместе» (union-find) с разбором конфликтов.
 * Приоритеты соблюдаются уже здесь, а не только в оптимизаторе:
 *   - строгие «вместе» связывают участников неразрывно;
 *   - желательное «вместе» связывает, только если не мешает строгим правилам
 *     («раздельно», лимиту ранга, закреплению за другой командой) и размеру команды, —
 *     иначе помечается невыполнимым с причиной;
 *   - «раздельно», лимит и закрепление, несовместимые с уже связанной группой,
 *     помечаются невыполнимыми; в споре двух закреплений уступает желательное.
 * Строгая группа больше команды остаётся целой — строгое правило важнее размера.
 * Остальное дорешает оптимизация (best effort).
 */
export function buildClusters(
  participants: readonly Participant[],
  settings: Settings,
  maxUnitSize: number,
): ClusteringOutcome {
  const activeRules = settings.rules.filter((rule) => rule.enabled)
  const present = new Set(participants.map((p) => p.id))
  const isApplicable = (ids: readonly string[]): boolean => ids.every((id) => present.has(id))

  /* Правила «вместе» и «раздельно» (парные и групповые) берём только те,
   * где все упомянутые участники в жеребьёвке */
  const togetherRules = activeRules.filter(
    (rule): rule is Extract<Rule, { type: 'together' }> =>
      rule.type === 'together' && isApplicable([rule.a, rule.b]),
  )
  const separateRules = activeRules.filter(
    (rule): rule is Extract<Rule, { type: 'separate' }> =>
      rule.type === 'separate' && isApplicable([rule.a, rule.b]),
  )
  const groupTogetherRules = activeRules.filter(
    (rule): rule is Extract<Rule, { type: 'group-together' }> =>
      rule.type === 'group-together' && isApplicable(rule.memberIds),
  )
  const groupSeparateRules = activeRules.filter(
    (rule): rule is Extract<Rule, { type: 'group-separate' }> =>
      rule.type === 'group-separate' && isApplicable(rule.memberIds),
  )
  const caps = activeRules.filter((rule): rule is LevelCapRule => rule.type === 'level-cap')
  const mins = activeRules.filter((rule): rule is LevelMinRule => rule.type === 'level-min')
  const pins = activeRules.filter((rule): rule is PinRule => rule.type === 'pin')
  const mentors = activeRules.filter((rule): rule is MentorRule => rule.type === 'mentor')

  const positionOf = new Map(participants.map((p) => [p.id, p.position]))
  const weightOf = new Map(participants.map((p) => [p.id, weightOfPosition(p.position, settings)]))

  const togetherAll: ReadonlyArray<TogetherRule | GroupTogetherRule> = [
    ...togetherRules,
    ...groupTogetherRules,
  ]
  const membersOf = (rule: TogetherRule | GroupTogetherRule): readonly string[] =>
    rule.type === 'together' ? [rule.a, rule.b] : rule.memberIds

  /* Union-find по правилам «вместе» */
  const parent = new Map<string, string>()
  const find = (id: string): string => {
    let root = parent.get(id) ?? id
    if (root === id) return root
    root = find(root)
    parent.set(id, root)
    return root
  }
  const union = (a: string, b: string): void => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent.set(ra, rb)
  }
  /** Состав группы с корнем `root` — в порядке списка участников */
  const groupMembers = (): Map<string, string[]> => {
    const byRoot = new Map<string, string[]>()
    for (const participant of participants) {
      const root = find(participant.id)
      const group = byRoot.get(root) ?? []
      group.push(participant.id)
      byRoot.set(root, group)
    }
    return byRoot
  }
  /** Состав группы, в которой стоит `id`, по текущим связям */
  const groupOf = (id: string): string[] => groupMembers().get(find(id)) ?? []

  const impossibleRules = new Map<string, string>()

  /* 1. Строгие «вместе» связывают неразрывно */
  for (const rule of togetherAll) {
    if (isSoftRule(rule)) continue
    const ids = membersOf(rule)
    for (let i = 1; i < ids.length; i++) union(ids[0]!, ids[i]!)
  }

  /* 2. Желательные «вместе» — по одному и только без конфликта со строгими
   *    правилами и размером команды; конфликтующее уступает и помечается причиной */
  const strictSeparateGroups: ReadonlyArray<readonly string[]> = [
    ...separateRules.filter((rule) => !isSoftRule(rule)).map((rule) => [rule.a, rule.b]),
    ...groupSeparateRules.filter((rule) => !isSoftRule(rule)).map((rule) => rule.memberIds),
  ]
  const strictCaps = caps.filter((rule) => !isSoftRule(rule))
  const pinOf = new Map<string, { teamIndex: number; soft: boolean }>()
  for (const rule of pins)
    pinOf.set(rule.participantId, { teamIndex: rule.teamIndex, soft: isSoftRule(rule) })

  /** Почему желательная связь не может связать группу `merged`; null — препятствий нет */
  const softTogetherConflict = (merged: readonly string[]): string | null => {
    if (merged.length > maxUnitSize) {
      return `связанная группа из ${merged.length} человек не помещается в команду (максимум ${maxUnitSize})`
    }

    const members = new Set(merged)
    for (const ids of strictSeparateGroups) {
      if (ids.filter((id) => members.has(id)).length >= 2) {
        return 'противоречит строгому правилу «раздельно»'
      }
    }

    const positionCounts = new Map<Position, number>()
    for (const id of merged) {
      const position = positionOf.get(id)
      if (position !== undefined)
        positionCounts.set(position, (positionCounts.get(position) ?? 0) + 1)
    }
    for (const cap of strictCaps) {
      const count = positionsOfRule(cap).reduce(
        (sum, position) => sum + (positionCounts.get(position) ?? 0),
        0,
      )
      if (count > cap.maxPerTeam) return 'противоречит строгому лимиту ранга'
    }

    const pinned = merged.filter((id) => pinOf.has(id))
    const pinTeams = new Set(pinned.map((id) => pinOf.get(id)!.teamIndex))
    if (pinTeams.size > 1 && pinned.some((id) => !pinOf.get(id)!.soft)) {
      return 'противоречит строгому закреплению за другой командой'
    }
    return null
  }

  for (const rule of togetherAll) {
    if (!isSoftRule(rule)) continue
    const ids = membersOf(rule)
    const merged = new Set(ids.flatMap(groupOf))
    const conflict = softTogetherConflict([...merged])
    if (conflict) {
      impossibleRules.set(rule.id, conflict)
      continue
    }
    for (let i = 1; i < ids.length; i++) union(ids[0]!, ids[i]!)
  }

  /* 3. Правила, несовместимые с получившимися группами, заведомо невыполнимы */

  /* «Раздельно» внутри одной группы — противоречит «вместе» */
  for (const rule of separateRules) {
    if (find(rule.a) === find(rule.b)) {
      impossibleRules.set(rule.id, 'участники объединены правилами «вместе»')
    }
  }
  for (const rule of groupSeparateRules) {
    const roots = rule.memberIds.map((id) => find(id))
    if (new Set(roots).size < roots.length) {
      impossibleRules.set(rule.id, 'участники объединены правилами «вместе»')
    }
  }

  /* Лимит ранга уже нарушен внутри группы */
  const groups = groupMembers()
  for (const rule of caps) {
    const positions = new Set(positionsOfRule(rule))
    const messages: string[] = []
    for (const ids of groups.values()) {
      const count = ids.filter((id) => positions.has(positionOf.get(id) as Position)).length
      if (count > rule.maxPerTeam) {
        messages.push(
          `в связанной группе уже ${count} участников этого ранга (лимит ${rule.maxPerTeam})`,
        )
      }
    }
    if (messages.length > 0) impossibleRules.set(rule.id, messages.join('; '))
  }

  /* Закрепление: в одной группе все закрепления ведут в одну команду; при споре уступает желательное */
  const pinOfRoot = new Map<string, PinRule>()
  const PIN_CONFLICT = 'участник закреплён за другой командой через правило «вместе»'
  for (const rule of pins) {
    if (!present.has(rule.participantId)) continue
    const root = find(rule.participantId)
    const existing = pinOfRoot.get(root)
    if (!existing) {
      pinOfRoot.set(root, rule)
    } else if (existing.teamIndex !== rule.teamIndex) {
      if (isSoftRule(existing) && !isSoftRule(rule)) {
        // строгому закреплению уступает даже сосед по группе: жертвуем менее приоритетным
        impossibleRules.set(existing.id, PIN_CONFLICT)
        pinOfRoot.set(root, rule)
      } else {
        impossibleRules.set(rule.id, PIN_CONFLICT)
      }
    }
  }

  /* Юниты: каждая группа целиком */
  const units: Unit[] = []
  const makeUnit = (memberIds: readonly string[]): Unit => {
    const positionCounts = new Map<Position, number>()
    let weight = 0
    for (const id of memberIds) {
      weight += weightOf.get(id) ?? 0
      const position = positionOf.get(id)
      if (position !== undefined) {
        positionCounts.set(position, (positionCounts.get(position) ?? 0) + 1)
      }
    }
    return { memberIds: [...memberIds], weight, size: memberIds.length, positionCounts }
  }
  for (const ids of groups.values()) units.push(makeUnit(ids))

  const isPossible = (rule: Rule): boolean => !impossibleRules.has(rule.id)
  const softRuleIds = new Set(activeRules.filter(isSoftRule).map((rule) => rule.id))

  return {
    units,
    impossibleRules,
    togetherPairs: togetherRules.filter(isPossible).map((r) => ({ ruleId: r.id, a: r.a, b: r.b })),
    separatePairs: separateRules.filter(isPossible).map((r) => ({ ruleId: r.id, a: r.a, b: r.b })),
    groupTogethers: groupTogetherRules.filter(isPossible).map((r) => ({
      ruleId: r.id,
      memberIds: r.memberIds,
    })),
    groupSeparates: groupSeparateRules.filter(isPossible).map((r) => ({
      ruleId: r.id,
      memberIds: r.memberIds,
    })),
    levelCaps: caps.filter(isPossible).map((r) => ({
      ruleId: r.id,
      positions: positionsOfRule(r),
      maxPerTeam: r.maxPerTeam,
    })),
    levelMins: mins.filter(isPossible).map((r) => ({
      ruleId: r.id,
      positions: positionsOfRule(r),
      minPerTeam: r.minPerTeam,
    })),
    pins: pins
      .filter(isPossible)
      .filter((r) => present.has(r.participantId))
      .map((r) => ({
        ruleId: r.id,
        participantId: r.participantId,
        teamIndex: r.teamIndex,
      })),
    mentors: mentors.filter(isPossible).map((r) => ({
      ruleId: r.id,
      junior: r.juniorPosition,
      mentor: r.mentorPosition,
    })),
    softRuleIds,
    teamCount: settings.teamCount,
  }
}
