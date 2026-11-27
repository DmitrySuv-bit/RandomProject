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
 * Кластеризация правил «вместе» (union-find) с разбором заведомо
 * невыполнимых правил: best effort — остальное дорешает оптимизация.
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

  /* Union-find по всем правилам «вместе» */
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
  for (const rule of togetherRules) union(rule.a, rule.b)
  for (const rule of groupTogetherRules) {
    for (let i = 1; i < rule.memberIds.length; i++) union(rule.memberIds[0]!, rule.memberIds[i]!)
  }

  /* Группы участников */
  const groups = new Map<string, string[]>()
  for (const participant of participants) {
    const root = find(participant.id)
    const group = groups.get(root) ?? []
    group.push(participant.id)
    groups.set(root, group)
  }

  const impossibleRules = new Map<string, string>()
  const brokenGroupRoots = new Set<string>()

  const togetherAll: ReadonlyArray<TogetherRule | GroupTogetherRule> = [
    ...togetherRules,
    ...groupTogetherRules,
  ]
  const membersOf = (rule: TogetherRule | GroupTogetherRule): readonly string[] =>
    rule.type === 'together' ? [rule.a, rule.b] : rule.memberIds
  /** Правила «вместе», проходящие через группу с корнем `root` */
  const rulesInGroup = (root: string): ReadonlyArray<TogetherRule | GroupTogetherRule> =>
    togetherAll.filter((rule) => membersOf(rule).some((id) => find(id) === root))
  /**
   * Связана ли группа только желательными правилами «вместе». Строгому правилу
   * уступает даже лимит размера команды, поэтому такую группу не разбиваем.
   */
  const isBoundBySoftRulesOnly = (root: string): boolean => {
    const inGroup = rulesInGroup(root)
    return inGroup.length > 0 && inGroup.every(isSoftRule)
  }

  /* Слишком большие группы. Строгое правило «вместе» важнее лимита размера команды:
   * такая группа остаётся целиком, даже если команда станет больше лимита. Группу,
   * связанную только желательными правилами, разбиваем — размер команд важнее «желательно». */
  for (const [root, ids] of groups) {
    if (ids.length > maxUnitSize && isBoundBySoftRulesOnly(root)) {
      brokenGroupRoots.add(root)
      const reason = `связанная группа из ${ids.length} человек не помещается в команду (максимум ${maxUnitSize})`
      for (const rule of rulesInGroup(root)) impossibleRules.set(rule.id, reason)
    }
  }

  /* «Раздельно» внутри одной группы — противоречит «вместе» */
  for (const rule of separateRules) {
    if (find(rule.a) === find(rule.b) && !brokenGroupRoots.has(find(rule.a))) {
      impossibleRules.set(rule.id, 'участники объединены правилами «вместе»')
    }
  }
  for (const rule of groupSeparateRules) {
    const roots = rule.memberIds.map((id) => find(id))
    const hasDuplicate = new Set(roots).size < roots.length
    const broken = roots.some((root) => brokenGroupRoots.has(root))
    if (hasDuplicate && !broken) {
      impossibleRules.set(rule.id, 'участники объединены правилами «вместе»')
    }
  }

  /* Лимит/минимум ранга уже нарушен внутри группы */
  for (const rule of caps) {
    const positions = new Set(positionsOfRule(rule))
    const messages: string[] = []
    for (const [root, ids] of groups) {
      if (brokenGroupRoots.has(root)) continue
      const count = ids.filter((id) => positions.has(positionOf.get(id) as Position)).length
      if (count > rule.maxPerTeam) {
        messages.push(`в связанной группе уже ${count} участников этого ранга (лимит ${rule.maxPerTeam})`)
      }
    }
    if (messages.length > 0) impossibleRules.set(rule.id, messages.join('; '))
  }

  /* Закрепление: два закрепления в разные команды внутри одной группы «вместе» — конфликт */
  const pinOf = new Map<string, PinRule>()
  for (const rule of pins) {
    if (!present.has(rule.participantId)) continue
    const existing = pinOf.get(find(rule.participantId))
    if (existing && existing.teamIndex !== rule.teamIndex) {
      impossibleRules.set(rule.id, 'участник закреплён за другой командой через правило «вместе»')
    }
    pinOf.set(find(rule.participantId), rule)
  }

  /* Юниты: неразбитые группы целиком, разбитые — по одиночке */
  const units: Unit[] = []
  const makeUnit = (memberIds: string[]): Unit => {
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

  for (const [root, ids] of groups) {
    if (brokenGroupRoots.has(root)) {
      for (const id of ids) units.push(makeUnit([id]))
    } else {
      units.push(makeUnit(ids))
    }
  }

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
    pins: pins.filter(isPossible).filter((r) => present.has(r.participantId)).map((r) => ({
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
