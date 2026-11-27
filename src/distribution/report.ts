import { describeRule, isSoftRule, positionsOfRule } from '@/domain/rules'
import { resolvePosition, weightOfPosition, type Position } from '@/domain/positions'
import type { Participant, Report, RuleResult, Settings, TeamBalance } from '@/domain/types'

interface TeamLike {
  id: string
  name: string
  memberIds: readonly string[]
}

/**
 * Отчёт по текущему составу команд: баланс, разброс и статус каждого правила.
 * Используется и сразу после распределения, и для live-пересчёта при ручных переносах.
 */
export function computeReport(
  teams: readonly TeamLike[],
  participants: readonly Participant[],
  settings: Settings,
  impossibleRules: ReadonlyMap<string, string> = new Map(),
): Report {
  const byId = new Map(participants.map((p) => [p.id, p] as const))
  const teamNameOf = new Map(teams.map((team) => [team.id, team.name] as const))
  const teamOfMember = new Map<string, string>()
  for (const team of teams) {
    for (const id of team.memberIds) teamOfMember.set(id, team.id)
  }

  const balance: TeamBalance[] = teams.map((team) => {
    const members = team.memberIds.map((id) => byId.get(id)).filter((p) => p !== undefined)
    const totalWeight = members.reduce(
      (sum, p) => sum + weightOfPosition(p!.position, settings),
      0,
    )
    return {
      teamId: team.id,
      count: members.length,
      totalWeight,
      avgWeight: members.length > 0 ? totalWeight / members.length : 0,
    }
  })

  const totals = balance.map((b) => b.totalWeight)
  const spread = totals.length > 0 ? Math.max(...totals) - Math.min(...totals) : 0

  /** Имена участников правила, исключённых из распределения (снятая галочка в списке) */
  const excludedNames = (ids: readonly string[]): string[] =>
    ids
      .filter((id) => !byId.get(id)?.included)
      .map((id) => `«${byId.get(id)?.fullName ?? 'удалённый участник'}»`)

  const ruleResults: RuleResult[] = []
  for (const rule of settings.rules) {
    if (!rule.enabled) continue

    const label = describeRule(
      rule,
      (id) => byId.get(id),
      (position) => resolvePosition(position, settings)?.label ?? String(position),
      (teamIndex) => teams[teamIndex]?.name ?? `Команда ${teamIndex + 1}`,
    )
    const base = { ruleId: rule.id, label, soft: isSoftRule(rule) || undefined }

    const impossibleReason = impossibleRules.get(rule.id)
    if (impossibleReason !== undefined) {
      ruleResults.push({ ...base, ok: false, message: impossibleReason })
      continue
    }

    switch (rule.type) {
      case 'together': {
        // Исключённый из распределения не попадёт ни в одну команду — правило невыполнимо
        const excluded = excludedNames([rule.a, rule.b])
        if (excluded.length > 0) {
          const verb = excluded.length === 1 ? 'участвует' : 'участвуют'
          ruleResults.push({
            ...base,
            ok: false,
            message: `${excluded.join(' и ')} не ${verb} в распределении`,
          })
          break
        }
        const teamA = teamOfMember.get(rule.a)
        const teamB = teamOfMember.get(rule.b)
        if (teamA === undefined || teamB === undefined || teamA !== teamB) {
          ruleResults.push({
            ...base,
            ok: false,
            message: `в разных командах: ${teamNameOf.get(teamA ?? '') ?? '?'} и ${teamNameOf.get(teamB ?? '') ?? '?'}`,
          })
        } else {
          ruleResults.push({ ...base, ok: true, message: 'выполнено' })
        }
        break
      }
      case 'separate': {
        const teamA = teamOfMember.get(rule.a)
        const teamB = teamOfMember.get(rule.b)
        if (teamA !== undefined && teamA === teamB) {
          ruleResults.push({
            ...base,
            ok: false,
            message: `оказались вместе в ${teamNameOf.get(teamA) ?? '?'}`,
          })
        } else {
          ruleResults.push({ ...base, ok: true, message: 'выполнено' })
        }
        break
      }
      case 'group-together': {
        const excluded = excludedNames(rule.memberIds)
        if (excluded.length > 0) {
          const verb = excluded.length === 1 ? 'участвует' : 'участвуют'
          ruleResults.push({
            ...base,
            ok: false,
            message: `${excluded.join(' и ')} не ${verb} в распределении`,
          })
          break
        }
        const teamIds = new Set(rule.memberIds.map((id) => teamOfMember.get(id)))
        if (teamIds.size !== 1 || teamIds.has(undefined)) {
          const names = rule.memberIds
            .map((id) => `«${byId.get(id)?.fullName ?? '?'}» → ${teamNameOf.get(teamOfMember.get(id) ?? '') ?? '?'}`)
            .join('; ')
          ruleResults.push({ ...base, ok: false, message: `в разных командах: ${names}` })
        } else {
          ruleResults.push({ ...base, ok: true, message: 'выполнено' })
        }
        break
      }
      case 'group-separate': {
        const byTeam = new Map<string, string[]>()
        for (const id of rule.memberIds) {
          const teamId = teamOfMember.get(id) ?? ''
          const list = byTeam.get(teamId) ?? []
          list.push(byId.get(id)?.fullName ?? 'удалённый участник')
          byTeam.set(teamId, list)
        }
        const clashes = [...byTeam]
          .filter(([, members]) => members.length > 1)
          .map(([teamId, members]) => `${teamNameOf.get(teamId) ?? '?'}: ${members.join(', ')}`)
        if (clashes.length > 0) {
          ruleResults.push({ ...base, ok: false, message: `в одной команде — ${clashes.join('; ')}` })
        } else {
          ruleResults.push({ ...base, ok: true, message: 'выполнено' })
        }
        break
      }
      case 'level-cap':
      case 'level-min': {
        const isCap = rule.type === 'level-cap'
        const limit = isCap ? rule.maxPerTeam : rule.minPerTeam
        const positions = new Set(positionsOfRule(rule))
        const violators: string[] = []
        for (const team of teams) {
          let count = 0
          for (const id of team.memberIds) {
            if (positions.has(byId.get(id)?.position as Position)) count++
          }
          if (isCap ? count > limit : count < limit) {
            violators.push(`${team.name}: ${count} (${isCap ? 'лимит' : 'минимум'} ${limit})`)
          }
        }
        if (violators.length > 0) {
          ruleResults.push({
            ...base,
            ok: false,
            message: `${isCap ? 'превышение' : 'не хватает'} — ${violators.join('; ')}`,
          })
        } else {
          ruleResults.push({ ...base, ok: true, message: 'выполнено' })
        }
        break
      }
      case 'pin': {
        if (!byId.get(rule.participantId)) {
          ruleResults.push({ ...base, ok: false, message: 'участник удалён' })
          break
        }
        if (!byId.get(rule.participantId)!.included) {
          ruleResults.push({ ...base, ok: false, message: '«' + byId.get(rule.participantId)!.fullName + '» не участвует в распределении' })
          break
        }
        const actualTeam = teamOfMember.get(rule.participantId)
        const expectedTeam = teams[rule.teamIndex]
        if (actualTeam && expectedTeam && actualTeam !== expectedTeam.id) {
          ruleResults.push({
            ...base,
            ok: false,
            message: `участник в «${teamNameOf.get(actualTeam) ?? '?'}», а закреплён за «${expectedTeam.name}»`,
          })
        } else if (!actualTeam) {
          ruleResults.push({ ...base, ok: false, message: 'участник не состоит в команде' })
        } else {
          ruleResults.push({ ...base, ok: true, message: 'выполнено' })
        }
        break
      }
      case 'mentor': {
        const mentorPositions = new Set([rule.mentorPosition])
        const offenders: string[] = []
        for (const team of teams) {
          const members = team.memberIds.map((id) => byId.get(id)).filter((p) => p !== undefined)
          const hasJunior = members.some((p) => p!.position === rule.juniorPosition)
          const hasMentor = members.some((p) => mentorPositions.has(p!.position))
          if (hasJunior && !hasMentor) offenders.push(team.name)
        }
        if (offenders.length > 0) {
          ruleResults.push({
            ...base,
            ok: false,
            message: `нет наставника в: ${offenders.join(', ')}`,
          })
        } else {
          ruleResults.push({ ...base, ok: true, message: 'выполнено' })
        }
        break
      }
    }
  }

  return { ruleResults, balance, spread }
}
