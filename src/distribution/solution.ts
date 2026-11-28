import type { Position } from '@/domain/positions'

/** Выполнимые цели оптимизации (заведомо невыполнимые правила уже исключены) */
export interface OptimizationTargets {
  togetherPairs: ReadonlyArray<{ ruleId: string; a: string; b: string }>
  separatePairs: ReadonlyArray<{ ruleId: string; a: string; b: string }>
  /** Группы «все в одной команде» — учитываются вместе с парными «вместе» */
  groupTogethers: ReadonlyArray<{ ruleId: string; memberIds: readonly string[] }>
  /** Группы «все в разных командах» */
  groupSeparates: ReadonlyArray<{ ruleId: string; memberIds: readonly string[] }>
  levelCaps: ReadonlyArray<{ ruleId: string; positions: readonly Position[]; maxPerTeam: number }>
  levelMins: ReadonlyArray<{ ruleId: string; positions: readonly Position[]; minPerTeam: number }>
  /** Закреплённые участники: id → индекс команды */
  pins: ReadonlyArray<{ ruleId: string; participantId: string; teamIndex: number }>
  /** Наставничество: в команде с рангом `junior` должен быть ранг `mentor` */
  mentors: ReadonlyArray<{ ruleId: string; junior: Position; mentor: Position }>
  /** ruleId мягких (желательных) правил — штраф меньше */
  softRuleIds: ReadonlySet<string>
  minSize: number
  maxSize: number
  weightOf: ReadonlyMap<string, number>
  positionOf: ReadonlyMap<string, Position>
}

/*
 * Приоритет целей — от высшего к низшему:
 *   строгие правила → размеры команд → желательные правила → баланс весов.
 * Каждый уровень важнее любого реального числа нарушений нижних: так, сто человек
 * сверх лимита размера (1e11) дешевле одного нарушенного строгого правила.
 */
const RULE_PENALTY = 1e12
const SIZE_PENALTY = 1e9
/** Мягкие правила дешевле строгих, но всё ещё важнее баланса весов */
const SOFT_RULE_PENALTY = 1e6

export interface Solution {
  /** Распределение: индекс команды → id участников */
  teams: string[][]
  teamWeights: number[]
  teamSizes: number[]
  /** id участника → индекс команды */
  teamOfMember: Map<string, number>
}

export function createSolution(teamCount: number): Solution {
  return {
    teams: Array.from({ length: teamCount }, () => [] as string[]),
    teamWeights: Array.from({ length: teamCount }, () => 0),
    teamSizes: Array.from({ length: teamCount }, () => 0),
    teamOfMember: new Map(),
  }
}

/** Перенести участника в другую команду (обновляет все агрегаты) */
export function applyMove(
  sol: Solution,
  memberId: string,
  toTeam: number,
  targets: OptimizationTargets,
): void {
  const from = sol.teamOfMember.get(memberId)
  if (from === undefined || from === toTeam) return
  const weight = targets.weightOf.get(memberId) ?? 0
  const fromTeam = sol.teams[from]!
  const index = fromTeam.indexOf(memberId)
  fromTeam.splice(index, 1)
  sol.teams[toTeam]!.push(memberId)
  sol.teamWeights[from]! -= weight
  sol.teamWeights[toTeam]! += weight
  sol.teamSizes[from]! -= 1
  sol.teamSizes[toTeam]! += 1
  sol.teamOfMember.set(memberId, toTeam)
}

/** Обменять двух участников командами */
export function applySwap(sol: Solution, a: string, b: string, targets: OptimizationTargets): void {
  const teamA = sol.teamOfMember.get(a)
  const teamB = sol.teamOfMember.get(b)
  if (teamA === undefined || teamB === undefined || teamA === teamB) return
  applyMove(sol, a, teamB, targets)
  applyMove(sol, b, teamA, targets)
}

/** Число участников команды, чей ранг входит в набор */
export function countPositionsInTeam(
  teamMembers: readonly string[],
  positions: ReadonlySet<Position>,
  positionOf: ReadonlyMap<string, Position>,
): number {
  let count = 0
  for (const id of teamMembers) {
    if (positions.has(positionOf.get(id) as Position)) count++
  }
  return count
}

function penaltyOf(targets: OptimizationTargets, ruleId: string): number {
  return targets.softRuleIds.has(ruleId) ? SOFT_RULE_PENALTY : RULE_PENALTY
}

/* Штраф решения складывается из трёх независимых частей. Оптимизатор держит
 * их наготове и после пробного хода пересчитывает только то, что могло измениться:
 * баланс — всегда (дёшево), штраф команды — лишь для двух затронутых команд,
 * парные правила — целиком (их мало). */

/** Разброс сумм весов: сумма квадратов отклонений от средней команды */
export function balancePenalty(sol: Solution): number {
  const total = sol.teamWeights.reduce((sum, w) => sum + w, 0)
  const avg = total / sol.teams.length
  let score = 0
  for (const weight of sol.teamWeights) score += (weight - avg) ** 2
  return score
}

/** Штраф одной команды: выход за границы размера и нарушения в ней лимитов, минимумов и наставничества */
export function teamPenalty(
  sol: Solution,
  teamIndex: number,
  targets: OptimizationTargets,
): number {
  let score = 0
  const size = sol.teamSizes[teamIndex]!
  if (size > targets.maxSize) score += SIZE_PENALTY * (size - targets.maxSize)
  if (size < targets.minSize) score += SIZE_PENALTY * (targets.minSize - size)
  if (
    targets.levelCaps.length === 0 &&
    targets.levelMins.length === 0 &&
    targets.mentors.length === 0
  ) {
    return score
  }

  const members = sol.teams[teamIndex]!
  for (const cap of targets.levelCaps) {
    const count = countPositionsInTeam(members, new Set(cap.positions), targets.positionOf)
    if (count > cap.maxPerTeam) score += penaltyOf(targets, cap.ruleId) * (count - cap.maxPerTeam)
  }
  for (const min of targets.levelMins) {
    const count = countPositionsInTeam(members, new Set(min.positions), targets.positionOf)
    if (count < min.minPerTeam) score += penaltyOf(targets, min.ruleId) * (min.minPerTeam - count)
  }
  for (const mentor of targets.mentors) {
    let hasJunior = false
    let hasMentor = false
    for (const id of members) {
      const position = targets.positionOf.get(id)
      if (position === mentor.junior) hasJunior = true
      else if (position === mentor.mentor) hasMentor = true
    }
    if (hasJunior && !hasMentor) score += penaltyOf(targets, mentor.ruleId)
  }
  return score
}

/** Штраф за парные и групповые правила и закрепления — кому в какой команде быть */
export function rulesPenalty(sol: Solution, targets: OptimizationTargets): number {
  let score = 0
  for (const { ruleId, a, b } of targets.togetherPairs) {
    if (sol.teamOfMember.get(a) !== sol.teamOfMember.get(b)) score += penaltyOf(targets, ruleId)
  }
  for (const { ruleId, a, b } of targets.separatePairs) {
    if (sol.teamOfMember.get(a) === sol.teamOfMember.get(b)) score += penaltyOf(targets, ruleId)
  }
  for (const { ruleId, memberIds } of targets.groupTogethers) {
    const teams = new Set(memberIds.map((id) => sol.teamOfMember.get(id)))
    if (teams.size > 1) score += penaltyOf(targets, ruleId) * (teams.size - 1)
  }
  for (const { ruleId, memberIds } of targets.groupSeparates) {
    const counts = new Map<number, number>()
    for (const id of memberIds) {
      const team = sol.teamOfMember.get(id)
      if (team === undefined) continue
      counts.set(team, (counts.get(team) ?? 0) + 1)
    }
    for (const count of counts.values()) {
      if (count > 1) score += penaltyOf(targets, ruleId) * (count - 1)
    }
  }
  for (const { ruleId, participantId, teamIndex } of targets.pins) {
    if (sol.teamOfMember.get(participantId) !== teamIndex) score += penaltyOf(targets, ruleId)
  }
  return score
}

/**
 * Штраф решения: разброс сумм весов + нарушения правил и размеров.
 * Меньше — лучше; 0 — идеальный расклад.
 */
export function scoreSolution(sol: Solution, targets: OptimizationTargets): number {
  let score = balancePenalty(sol)
  for (let t = 0; t < sol.teams.length; t++) score += teamPenalty(sol, t, targets)
  return score + rulesPenalty(sol, targets)
}
