import type { OptimizationTargets, Solution } from './solution'
import { applyMove, applySwap, balancePenalty, rulesPenalty, teamPenalty } from './solution'
import type { Rng } from './rng'
import { shuffle } from './rng'

const MAX_PASSES = 50

/**
 * Hill climbing: переносы одного участника и обмены, пока штраф уменьшается.
 * Закреплённые правилами участники не перемещаются.
 *
 * На каждый пробный ход штраф пересчитывается не целиком, а по приращению:
 * меняются ровно две команды, поэтому достаточно пересчитать только их штраф,
 * к нему — баланс и парные правила. Полный пересчёт на каждый ход стоил бы
 * секунды на ста участниках с правилами.
 * Возвращает итоговый штраф.
 */
export function optimizeSolution(sol: Solution, targets: OptimizationTargets, rng: Rng): number {
  // Закреплённых участников оптимизация не трогает
  const pinned = new Set(targets.pins.map((pin) => pin.participantId))
  const members = sol.teams.flat().filter((id) => !pinned.has(id))
  const teamCount = sol.teams.length

  /** Штраф каждой команды — держим наготове, чтобы не пересчитывать все после хода */
  let teamPenalties: number[] = []
  let teamsTotal = 0
  let best = 0
  let improved = false

  /** Полный пересчёт в начале прохода: накопленные приращения не «уплывают» */
  const rescore = (): void => {
    teamPenalties = sol.teams.map((_, t) => teamPenalty(sol, t, targets))
    teamsTotal = teamPenalties.reduce((sum, penalty) => sum + penalty, 0)
    best = balancePenalty(sol) + teamsTotal + rulesPenalty(sol, targets)
  }

  /**
   * Пробует ход, затрагивающий команды `from` и `to`: оставляет, если штраф
   * уменьшился, иначе откатывает.
   */
  const tryChange = (from: number, to: number, apply: () => void, revert: () => void): void => {
    apply()
    const fromPenalty = teamPenalty(sol, from, targets)
    const toPenalty = teamPenalty(sol, to, targets)
    const teams = teamsTotal - teamPenalties[from]! - teamPenalties[to]! + fromPenalty + toPenalty
    const score = balancePenalty(sol) + teams + rulesPenalty(sol, targets)
    if (score < best - 1e-9) {
      teamsTotal = teams
      teamPenalties[from] = fromPenalty
      teamPenalties[to] = toPenalty
      best = score
      improved = true
    } else {
      revert()
    }
  }

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    rescore()
    // Идеальный расклад (штраф 0) дешевле не бывает
    if (best === 0) break
    improved = false

    /* Переносы одного участника */
    shuffle(members, rng)
    for (const memberId of members) {
      for (let t = 0; t < teamCount; t++) {
        const from = sol.teamOfMember.get(memberId)!
        if (t === from) continue
        tryChange(
          from,
          t,
          () => applyMove(sol, memberId, t, targets),
          () => applyMove(sol, memberId, from, targets),
        )
      }
    }

    /* Обмены участников разных команд (закреплённых не двигаем) */
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        const a = members[i]!
        const b = members[j]!
        const teamA = sol.teamOfMember.get(a)!
        const teamB = sol.teamOfMember.get(b)!
        if (teamA === teamB) continue
        // обмен — сам себе обратный ход
        tryChange(
          teamA,
          teamB,
          () => applySwap(sol, a, b, targets),
          () => applySwap(sol, a, b, targets),
        )
      }
    }

    if (!improved) break
  }

  return best
}
