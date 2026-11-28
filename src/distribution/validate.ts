import { includedParticipants } from '@/domain/participants'
import { resolvePosition } from '@/domain/positions'
import { positionsOfRule } from '@/domain/rules'
import type { Participant, Settings } from '@/domain/types'

export interface DistributionIssue {
  message: string
}

/**
 * Проверка возможности распределения. Запускается до алгоритма:
 * непустой список = показываем проблемы, распределение не стартует.
 * Считает только участников с галочкой участия.
 */
export function validateDistributionInput(
  participants: readonly Participant[],
  settings: Settings,
): DistributionIssue[] {
  const pool = includedParticipants(participants)
  const issues: DistributionIssue[] = []
  const n = pool.length
  const { teamCount, sizingMode, minSize, maxSize } = settings

  if (n === 0) {
    issues.push({
      message:
        participants.length > 0
          ? 'Все участники исключены из распределения — отметьте хотя бы одного на вкладке «Участники»'
          : 'Добавьте хотя бы одного участника',
    })
    return issues
  }
  if (n < teamCount) {
    issues.push({ message: `Участников в распределении (${n}) меньше, чем команд (${teamCount})` })
  }
  if (sizingMode === 'limits') {
    if (n < teamCount * minSize) {
      issues.push({
        message: `Не хватает участников: при ${teamCount} командах и минимуме ${minSize} нужно хотя бы ${teamCount * minSize} (сейчас ${n})`,
      })
    }
    if (n > teamCount * maxSize) {
      issues.push({
        message: `Слишком много участников: при максимуме ${maxSize} помещается ${teamCount * maxSize} (сейчас ${n})`,
      })
    }
  }

  /* Минимум ранга: участников этого ранга должно хватить на все команды */
  const positionCounts = new Map<string, number>()
  for (const p of pool) positionCounts.set(p.position, (positionCounts.get(p.position) ?? 0) + 1)
  for (const rule of settings.rules) {
    if (!rule.enabled || rule.type !== 'level-min') continue
    const positions = positionsOfRule(rule)
    const available = positions.reduce((sum, pos) => sum + (positionCounts.get(pos) ?? 0), 0)
    if (available < teamCount * rule.minPerTeam) {
      const label = positions
        .map((pos) => resolvePosition(pos, settings)?.label ?? String(pos))
        .join(' / ')
      issues.push({
        message: `Правило «минимум ${rule.minPerTeam} × ${label}»: нужно ${teamCount * rule.minPerTeam}, а в распределении ${available}`,
      })
    }
  }

  /* Закрепление: индекс команды должен существовать. В сообщении — имя участника:
   * таких правил может быть несколько, и одинаковые строки ничего бы не объясняли */
  for (const rule of settings.rules) {
    if (!rule.enabled || rule.type !== 'pin') continue
    if (rule.teamIndex >= teamCount) {
      const name =
        participants.find((p) => p.id === rule.participantId)?.fullName ?? 'удалённый участник'
      issues.push({
        message: `Закрепление «${name}» за «Командой ${rule.teamIndex + 1}» невыполнимо: команд всего ${teamCount}`,
      })
    }
  }

  return issues
}

/** Границы размера команды для текущего режима настроек */
export function teamSizeBounds(count: number, settings: Settings): { min: number; max: number } {
  if (settings.sizingMode === 'limits') {
    return { min: settings.minSize, max: settings.maxSize }
  }
  return {
    min: Math.floor(count / settings.teamCount),
    max: Math.ceil(count / settings.teamCount),
  }
}
