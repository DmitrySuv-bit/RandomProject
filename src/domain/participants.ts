import type { Participant } from './types'

/**
 * Участники, включённые в распределение (галочки в списке), — только они
 * попадают в команды; остальные остаются в списке для будущих жеребьёвок.
 */
export function includedParticipants(participants: readonly Participant[]): Participant[] {
  return participants.filter((p) => p.included)
}
