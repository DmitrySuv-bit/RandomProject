import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { FALLBACK_POSITION, parseParticipantsCsv } from '@/domain/csv'
import { uid } from '@/domain/id'
import { generateNickname } from '@/domain/nicknames'
import { countPositionUsage, positionsOfRule } from '@/domain/rules'
import {
  DEFAULT_WEIGHTS,
  GOD_POSITION_ID,
  isLabelTaken,
  isPosition,
  resolvePositions,
  shortFromLabel,
  type BuiltinPosition,
  type CustomPosition,
  type Position,
} from '@/domain/positions'
import { generateTeamName } from '@/domain/team-names'
import { teamDisplayName } from '@/domain/teams'
import type {
  DistributionResult,
  Participant,
  ParticipantInput,
  Rule,
  RuleInput,
  RulePriority,
  Settings,
  SizingMode,
  TeamsSnapshot,
} from '@/domain/types'
import { distribute } from '@/distribution/distribute'

export const DEFAULT_SETTINGS: Settings = {
  teamCount: 2,
  teamNames: [],
  sizingMode: 'even',
  minSize: 3,
  maxSize: 10,
  weights: { ...DEFAULT_WEIGHTS },
  removedBuiltinPositions: [],
  customPositions: [],
  rules: [],
}

/* Границы значений настроек */
const TEAM_COUNT_LIMITS = { min: 1, max: 50 } as const
const SIZE_LIMITS = { min: 1, max: 99 } as const
const WEIGHT_LIMITS = { min: 0, max: 99 } as const

const clamp = (value: number, limits: { min: number; max: number }): number =>
  Math.min(limits.max, Math.max(limits.min, Math.round(value)))

/** Длина массива названий должна совпадать с количеством команд: дополняем и обрезаем */
function normalizeTeamNames(names: readonly string[], teamCount: number): string[] {
  return Array.from({ length: teamCount }, (_, i) => names[i] ?? '')
}

/** Итог импорта CSV для баннера на странице участников */
export interface CsvImportSummary {
  added: number
  /** Названия рангов, созданных из нераспознанных значений в файле */
  createdRanks: string[]
  /** Непустые строки без ФИО */
  skipped: number
}

interface AppState {
  participants: Participant[]
  settings: Settings
  /** Составы команд последнего распределения (отчёт не хранится — интерфейс считает его сам) */
  result: TeamsSnapshot | null

  /* Участники */
  /** Добавляет участника, возвращает id (или undefined для пустого имени) */
  addParticipant: (input: ParticipantInput) => string | undefined
  /** Массовое добавление (импорт CSV), возвращает число добавленных */
  addParticipants: (items: readonly ParticipantInput[]) => number
  /**
   * Импорт участников из CSV: нераспознанные ранги становятся пользовательскими
   * с весом Программиста, участники получают уже созданные ранги
   */
  importParticipantsCsv: (text: string) => CsvImportSummary
  updateParticipant: (
    id: string,
    patch: Partial<Pick<Participant, 'fullName' | 'position' | 'nickname'>>,
  ) => void
  /** Удаляет участника вместе со всеми правилами, где он участвует */
  removeParticipant: (id: string) => void
  /** Включает участника в распределение или исключает (галочка в списке) */
  setParticipantIncluded: (id: string, included: boolean) => void
  /** Включает или исключает сразу всех участников */
  setAllParticipantsIncluded: (included: boolean) => void
  /** Переименовывает участника; пустое или прежнее имя ничего не меняет */
  renameParticipant: (id: string, fullName: string) => void
  /** Задаёт прозвище; пустое или прежнее прозвище ничего не меняет */
  setParticipantNickname: (id: string, nickname: string) => void
  /** Новое случайное прозвище для участника (уникальное среди остальных) */
  regenerateNickname: (id: string) => void
  /** Новые прозвища для всех участников сразу */
  regenerateAllNicknames: () => void
  /** Отмена «Обновить все прозвища»: возвращает прозвища из снимка списка */
  restoreNicknames: (snapshot: readonly Pick<Participant, 'id' | 'nickname'>[]) => void

  /* Настройки */
  setTeamCount: (count: number) => void
  /** Задаёт название команды по индексу (пустая строка — сгенерированное) */
  setTeamName: (index: number, name: string) => void
  /** Перегенерирует названия всех команд (кастомные тоже заменяются) */
  generateTeamNames: () => void
  /** Отмена «Изменить названия команд»: прежние названия возвращаются в настройки и результат */
  restoreTeamNames: (teamNames: readonly string[], resultNames: readonly string[]) => void
  setSizingMode: (mode: SizingMode) => void
  setSizeLimits: (min: number, max: number) => void
  setWeight: (position: BuiltinPosition, weight: number) => void
  /** Удаляет встроенный ранг из настроек (false — используется участниками или правилами) */
  removeBuiltinPosition: (position: BuiltinPosition) => boolean
  /** Восстанавливает встроенные ранги и сбрасывает их веса к значениям по умолчанию (1–5) */
  resetDefaultPositions: () => void
  /** Добавляет пользовательский ранг, возвращает id (undefined — пустое или занятое название) */
  addCustomPosition: (label: string, weight: number) => string | undefined
  /** Меняет вес пользовательского ранга */
  setCustomPositionWeight: (id: string, weight: number) => void
  /** Удаляет пользовательский ранг (false — используется участниками или правилами) */
  removeCustomPosition: (id: string) => boolean

  /* Правила */
  /** Добавляет правило, возвращает id (undefined — некорректный ввод или дубль) */
  addRule: (input: RuleInput) => string | undefined
  removeRule: (id: string) => void
  toggleRule: (id: string) => void
  /** Переключает приоритет правила: строгое или желательное */
  setRulePriority: (id: string, priority: RulePriority) => void

  /* Результат распределения */
  setResult: (result: TeamsSnapshot) => void
  /**
   * Распределяет участников по текущим настройкам и сохраняет результат.
   * Случайные названия команд запоминаются в настройках — так закрепление
   * и список правил называют команды так же, как страница результата.
   * Бросает ошибку на невалидном входе (сначала вызовите validateDistributionInput).
   */
  runDistribution: () => DistributionResult
  clearResult: () => void
  /**
   * Ручной перенос участника в команду `toTeamId` на позицию `toIndex`
   * (индекс вставки в текущем списке команды; по умолчанию — в конец).
   * Баланс пересчитывается на лету.
   */
  moveParticipant: (participantId: string, toTeamId: string, toIndex?: number) => void
  /** Переименование команды в готовом результате (запоминается в настройках) */
  renameTeam: (teamId: string, name: string) => void

  /** Полный сброс данных к дефолтам */
  resetAll: () => void
}

/** Участник из сохранения времён до появления галочки участия — у него нет поля included */
type LegacyParticipant = Omit<Participant, 'included'> & { included?: boolean }

const LEGACY_POSITION_MAP: Record<string, BuiltinPosition> = {
  'junior-minus': 'programmer',
  'junior-plus': 'engineer',
  'middle-minus': 'senior-engineer',
  'middle-plus': 'lead-engineer',
  'senior-minus': 'chief-engineer',
  'senior-plus': 'chief-engineer',
}

function migratePosition(position: Position): Position {
  return LEGACY_POSITION_MAP[position] ?? position
}

/** Восстанавливает участников старого сохранения: без флага все участвовали в распределении */
function withIncludedFlag(participant: LegacyParticipant): Participant {
  return {
    ...participant,
    position: migratePosition(participant.position),
    included: participant.included ?? true,
  }
}

/**
 * Новый список участников с изменённым текстовым полем. null — сохранять нечего:
 * участник не найден, значение пустое (после обрезки пробелов) или не изменилось.
 */
function withTextField<K extends 'fullName' | 'nickname'>(
  participants: Participant[],
  id: string,
  field: K,
  value: string,
): Participant[] | null {
  const current = participants.find((p) => p.id === id)
  const next = value.trim()
  if (!current || !next || current[field] === next) return null
  return participants.map((p) => (p.id === id ? { ...p, [field]: next } : p))
}

/**
 * Используется ли ранг участниками или правилами. Считается той же функцией,
 * что показывает занятость в карточке весов, — кнопка удаления не бывает
 * активной для ранга, который стор откажется удалять.
 */
function isPositionUsed(state: Pick<AppState, 'participants' | 'settings'>, id: Position): boolean {
  return countPositionUsage(state.participants, state.settings.rules, id) > 0
}

/** Результат без отчёта: интерфейс пересчитывает отчёт после каждого переноса, хранить его незачем */
function toSnapshot(result: DistributionResult): TeamsSnapshot {
  return {
    teams: result.teams,
    createdAt: result.createdAt,
    sourceSignature: result.sourceSignature,
  }
}

/**
 * Новые названия всех команд (по индексу): в настройки и в готовый результат.
 * `resultNames` — как команды результата назывались раньше (для отмены);
 * без него берутся те же названия, что уходят в настройки.
 * Пустое название оставляет команде результата её нынешнее имя.
 */
function withTeamNames(
  state: Pick<AppState, 'settings' | 'result'>,
  after: readonly string[],
  resultNames?: readonly string[],
): Partial<Pick<AppState, 'settings' | 'result'>> {
  const settings = {
    ...state.settings,
    teamNames: normalizeTeamNames(after, Math.max(state.settings.teamCount, after.length)),
  }
  if (!state.result) return { settings }
  return {
    settings,
    result: {
      ...state.result,
      teams: state.result.teams.map((team, i) => {
        const name = (resultNames ?? after)[i]
        return name ? { ...team, name } : team
      }),
    },
  }
}

/** Ссылается ли правило на участника */
function ruleUsesParticipant(rule: Rule, participantId: string): boolean {
  switch (rule.type) {
    case 'together':
    case 'separate':
      return rule.a === participantId || rule.b === participantId
    case 'group-together':
    case 'group-separate':
      return rule.memberIds.includes(participantId)
    case 'pin':
      return rule.participantId === participantId
    default:
      return false
  }
}

/** Занятые прозвища участников (можно исключить одного) */
function collectNicknames(state: Pick<AppState, 'participants'>, excludeId?: string): Set<string> {
  return new Set(
    state.participants
      .filter((p) => p.id !== excludeId && p.nickname !== '')
      .map((p) => p.nickname),
  )
}

/** Название команды по умолчанию: кастомное или сгенерированное «Дикие выдры» */
function defaultTeamName(state: Pick<AppState, 'result'>, index: number, custom: string): string {
  const trimmed = custom.trim()
  return (
    trimmed || generateTeamName(resultTeamNames(state, index)) || teamDisplayName(trimmed, index)
  )
}

/** Занятые названия команд результата (можно исключить одну по индексу) */
function resultTeamNames(state: Pick<AppState, 'result'>, excludeIndex?: number): Set<string> {
  const names = new Set<string>()
  state.result?.teams.forEach((team, i) => {
    if (i !== excludeIndex && team.name) names.add(team.name)
  })
  return names
}

/** Проверка на дубль (пары и множества симметричны) */
function isDuplicateRule(rules: readonly Rule[], input: RuleInput): boolean {
  const samePositions = (
    a: { position: Position; positions?: Position[] },
    b: { position: Position; positions?: Position[] },
  ): boolean => {
    const left = [...positionsOfRule(a)].sort().join(',')
    const right = [...positionsOfRule(b)].sort().join(',')
    return left === right
  }
  const sameMembers = (a: readonly string[], b: readonly string[]): boolean => {
    if (a.length !== b.length) return false
    const left = [...a].sort()
    const right = [...b].sort()
    return left.every((id, i) => id === right[i])
  }

  return rules.some((rule) => {
    if (rule.type !== input.type) return false
    switch (input.type) {
      case 'level-cap':
        return (
          rule.type === 'level-cap' &&
          rule.maxPerTeam === input.maxPerTeam &&
          samePositions(rule, input)
        )
      case 'level-min':
        return (
          rule.type === 'level-min' &&
          rule.minPerTeam === input.minPerTeam &&
          samePositions(rule, input)
        )
      case 'together':
      case 'separate':
        return (
          (rule.type === 'together' || rule.type === 'separate') &&
          ((rule.a === input.a && rule.b === input.b) || (rule.a === input.b && rule.b === input.a))
        )
      case 'group-together':
      case 'group-separate':
        return (
          (rule.type === 'group-together' || rule.type === 'group-separate') &&
          sameMembers(rule.memberIds, input.memberIds)
        )
      case 'pin':
        return rule.type === 'pin' && rule.participantId === input.participantId
      case 'mentor':
        return (
          rule.type === 'mentor' &&
          rule.juniorPosition === input.juniorPosition &&
          rule.mentorPosition === input.mentorPosition
        )
      default:
        return false
    }
  })
}

/** Ключ сохранения в localStorage; сброс данных по нему делает и граница ошибки */
export const STORAGE_KEY = 'random-team-data'

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      participants: [],
      settings: structuredClone(DEFAULT_SETTINGS),
      result: null,

      addParticipant: ({ fullName, position, nickname, included }) => {
        const name = fullName.trim()
        if (!name) return undefined
        // Прозвище: переданное вручную или автоматически сгенерированное
        const nicknameValue = nickname?.trim() || generateNickname(collectNicknames(get())) || ''
        const participant: Participant = {
          id: uid(),
          fullName: name,
          position,
          nickname: nicknameValue,
          included: included ?? true,
        }
        set((state) => ({ participants: [...state.participants, participant] }))
        return participant.id
      },

      addParticipants: (items) => {
        const added: Participant[] = []
        const used = collectNicknames(get())
        for (const item of items) {
          const name = item.fullName.trim()
          if (!name) continue
          const nickname = item.nickname?.trim() || generateNickname(used) || ''
          if (nickname) used.add(nickname)
          added.push({
            id: uid(),
            fullName: name,
            position: item.position,
            nickname,
            included: item.included ?? true,
          })
        }
        set((state) => ({ participants: [...state.participants, ...added] }))
        return added.length
      },

      importParticipantsCsv: (text) => {
        const state = get()
        const parseOptions = (settings: Settings) => ({
          removedBuiltinPositions: settings.removedBuiltinPositions,
          fallbackPosition: resolvePositions(settings)[0]?.id ?? GOD_POSITION_ID,
        })
        let parsed = parseParticipantsCsv(
          text,
          state.settings.customPositions,
          parseOptions(state.settings),
        )
        const createdRanks: string[] = []
        if (parsed.unrecognizedRanks.length > 0) {
          // Нераспознанные ранги — пользовательские: вес из файла,
          // а без колонки «Вес» — вес дефолтного ранга (Программист)
          const fallbackWeight = state.settings.weights[FALLBACK_POSITION]
          for (const rank of parsed.unrecognizedRanks) {
            if (get().addCustomPosition(rank.label, rank.weight ?? fallbackWeight)) {
              createdRanks.push(rank.label)
            }
          }
          // Разбираем файл заново — участники получают созданные ранги, а не дефолт
          const nextSettings = get().settings
          parsed = parseParticipantsCsv(
            text,
            nextSettings.customPositions,
            parseOptions(nextSettings),
          )
        }
        const added = get().addParticipants(parsed.rows)
        return { added, createdRanks, skipped: parsed.skippedLines }
      },

      updateParticipant: (id, patch) => {
        set((state) => ({
          participants: state.participants.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        }))
      },

      removeParticipant: (id) => {
        set((state) => ({
          participants: state.participants.filter((p) => p.id !== id),
          settings: {
            ...state.settings,
            rules: state.settings.rules.filter((rule) => !ruleUsesParticipant(rule, id)),
          },
          result: state.result
            ? {
                ...state.result,
                teams: state.result.teams.map((team) => ({
                  ...team,
                  memberIds: team.memberIds.filter((memberId) => memberId !== id),
                })),
              }
            : null,
        }))
      },

      setParticipantIncluded: (id, included) => {
        set((state) => {
          const current = state.participants.find((p) => p.id === id)
          if (!current || current.included === included) return state
          return {
            participants: state.participants.map((p) => (p.id === id ? { ...p, included } : p)),
          }
        })
      },

      setAllParticipantsIncluded: (included) => {
        set((state) => {
          if (state.participants.every((p) => p.included === included)) return state
          return {
            participants: state.participants.map((p) =>
              p.included === included ? p : { ...p, included },
            ),
          }
        })
      },

      renameParticipant: (id, fullName) => {
        set((state) => {
          const participants = withTextField(state.participants, id, 'fullName', fullName)
          return participants ? { participants } : state
        })
      },

      setParticipantNickname: (id, nickname) => {
        set((state) => {
          const participants = withTextField(state.participants, id, 'nickname', nickname)
          return participants ? { participants } : state
        })
      },

      regenerateNickname: (id) => {
        set((state) => {
          if (!state.participants.some((p) => p.id === id)) return state
          const nickname = generateNickname(collectNicknames(state, id))
          if (!nickname) return state
          return {
            participants: state.participants.map((p) => (p.id === id ? { ...p, nickname } : p)),
          }
        })
      },

      regenerateAllNicknames: () => {
        set((state) => {
          if (state.participants.length === 0) return state
          // Все прозвища меняются одновременно, поэтому «занятыми» считаем только новые
          const used = new Set<string>()
          const participants = state.participants.map((p) => {
            const nickname = generateNickname(used) || p.nickname
            if (nickname) used.add(nickname)
            return { ...p, nickname }
          })
          return { participants }
        })
      },

      restoreNicknames: (snapshot) => {
        const previous = new Map(snapshot.map((p) => [p.id, p.nickname] as const))
        set((state) => {
          const changed = state.participants.some(
            (p) => previous.has(p.id) && previous.get(p.id) !== p.nickname,
          )
          if (!changed) return state
          return {
            participants: state.participants.map((p) => {
              const nickname = previous.get(p.id)
              return nickname !== undefined && nickname !== p.nickname ? { ...p, nickname } : p
            }),
          }
        })
      },

      setTeamCount: (count) => {
        const teamCount = clamp(count, TEAM_COUNT_LIMITS)
        set((state) => ({
          settings: {
            ...state.settings,
            teamCount,
            teamNames: normalizeTeamNames(state.settings.teamNames, teamCount),
          },
        }))
      },

      setTeamName: (index, name) => {
        if (index < 0 || index >= TEAM_COUNT_LIMITS.max) return
        set((state) => {
          // массив дополняем до размера, покрывающего и индекс, и teamCount
          const teamNames = normalizeTeamNames(
            Object.assign([...state.settings.teamNames], { [index]: name }),
            Math.max(state.settings.teamCount, index + 1),
          )
          return {
            settings: { ...state.settings, teamNames },
            // готовой команде название меняем на лету; пустое — сгенерированное
            result:
              state.result && index < state.result.teams.length
                ? {
                    ...state.result,
                    teams: state.result.teams.map((team, i) =>
                      i === index ? { ...team, name: defaultTeamName(state, index, name) } : team,
                    ),
                  }
                : state.result,
          }
        })
      },

      /** Перегенерирует названия всех команд, включая кастомные */
      generateTeamNames: () => {
        set((state) => {
          const used = new Set<string>()
          const after: string[] = []
          for (let i = 0; i < state.settings.teamCount; i++) {
            const generated = generateTeamName(used) ?? ''
            if (generated) used.add(generated)
            after.push(generated)
          }
          return withTeamNames(state, after)
        })
      },

      restoreTeamNames: (teamNames, resultNames) =>
        set((state) => withTeamNames(state, teamNames, resultNames)),

      setSizingMode: (mode) => {
        set((state) => ({ settings: { ...state.settings, sizingMode: mode } }))
      },

      setSizeLimits: (min, max) => {
        const lo = clamp(Math.min(min, max), SIZE_LIMITS)
        const hi = clamp(Math.max(min, max), SIZE_LIMITS)
        set((state) => ({ settings: { ...state.settings, minSize: lo, maxSize: hi } }))
      },

      setWeight: (position, weight) => {
        set((state) => ({
          settings: {
            ...state.settings,
            weights: { ...state.settings.weights, [position]: clamp(weight, WEIGHT_LIMITS) },
          },
        }))
      },

      removeBuiltinPosition: (position) => {
        const state = get()
        if (!isPosition(position)) return false
        const removed = state.settings.removedBuiltinPositions ?? []
        if (removed.includes(position) || isPositionUsed(state, position)) return false
        set((current) => ({
          settings: {
            ...current.settings,
            removedBuiltinPositions: [
              ...(current.settings.removedBuiltinPositions ?? []),
              position,
            ],
          },
        }))
        return true
      },

      resetDefaultPositions: () => {
        set((state) => ({
          settings: {
            ...state.settings,
            weights: { ...DEFAULT_WEIGHTS },
            removedBuiltinPositions: [],
          },
        }))
      },

      addCustomPosition: (label, weight) => {
        const name = label.trim()
        if (!name || isLabelTaken(name, get().settings)) return undefined
        const position: CustomPosition = {
          id: uid(),
          label: name,
          short: shortFromLabel(name),
          weight: clamp(weight, WEIGHT_LIMITS),
        }
        set((state) => ({
          settings: {
            ...state.settings,
            customPositions: [...state.settings.customPositions, position],
          },
        }))
        return position.id
      },

      setCustomPositionWeight: (id, weight) => {
        set((state) => ({
          settings: {
            ...state.settings,
            customPositions: state.settings.customPositions.map((p) =>
              p.id === id ? { ...p, weight: clamp(weight, WEIGHT_LIMITS) } : p,
            ),
          },
        }))
      },

      removeCustomPosition: (id) => {
        const state = get()
        if (isPositionUsed(state, id)) return false
        set((current) => ({
          settings: {
            ...current.settings,
            customPositions: current.settings.customPositions.filter((p) => p.id !== id),
          },
        }))
        return true
      },

      addRule: (input) => {
        const state = get()
        switch (input.type) {
          case 'together':
          case 'separate':
            if (input.a === input.b) return undefined
            break
          case 'group-together':
          case 'group-separate':
            if (
              input.memberIds.length < 2 ||
              new Set(input.memberIds).size !== input.memberIds.length
            ) {
              return undefined
            }
            break
          case 'level-cap':
            if (input.maxPerTeam < 1 || positionsOfRule(input).length === 0) return undefined
            break
          case 'level-min':
            if (input.minPerTeam < 1 || positionsOfRule(input).length === 0) return undefined
            break
          case 'pin':
            if (input.teamIndex < 0) return undefined
            break
          case 'mentor':
            if (input.juniorPosition === input.mentorPosition) return undefined
            break
        }
        if (isDuplicateRule(state.settings.rules, input)) return undefined
        const rule: Rule = { ...input, id: uid(), enabled: true }
        set({ settings: { ...state.settings, rules: [...state.settings.rules, rule] } })
        return rule.id
      },

      /** Меняет приоритет правила (строгое / желательное) */
      setRulePriority: (id, priority) => {
        set((state) => ({
          settings: {
            ...state.settings,
            rules: state.settings.rules.map((r) =>
              r.id === id ? { ...r, priority: priority === 'strict' ? undefined : priority } : r,
            ),
          },
        }))
      },

      removeRule: (id) => {
        set((state) => ({
          settings: { ...state.settings, rules: state.settings.rules.filter((r) => r.id !== id) },
        }))
      },

      toggleRule: (id) => {
        set((state) => ({
          settings: {
            ...state.settings,
            rules: state.settings.rules.map((r) =>
              r.id === id ? { ...r, enabled: !r.enabled } : r,
            ),
          },
        }))
      },

      setResult: (result) => set({ result }),
      runDistribution: () => {
        const { participants, settings } = get()
        const next = distribute(participants, settings)
        set((state) => ({
          result: toSnapshot(next),
          // выпавшие названия запоминаются — команды зовут одинаково везде
          settings: { ...state.settings, teamNames: next.teams.map((team) => team.name) },
        }))
        return next
      },
      clearResult: () => set({ result: null }),

      moveParticipant: (participantId, toTeamId, toIndex = Infinity) => {
        set((state) => {
          if (!state.result) return state
          const source = state.result.teams.find((team) => team.memberIds.includes(participantId))
          const target = state.result.teams.find((team) => team.id === toTeamId)
          if (!source || !target) return state

          // Список цели без переносимого участника; «в конец» — за последним
          const rest = target.memberIds.filter((id) => id !== participantId)
          const fromIndex = source.memberIds.indexOf(participantId)
          const sameTeam = source.id === target.id
          const at = clamp(toIndex, { min: 0, max: target.memberIds.length })
          // При перестановке внутри команды позиции после участника уже сдвинулись
          const insertAt = sameTeam && at > fromIndex ? at - 1 : at

          const memberIds = [...rest.slice(0, insertAt), participantId, ...rest.slice(insertAt)]
          // Участник уже стоит на этом месте — ничего не меняем
          if (sameTeam && memberIds.every((id, i) => id === target.memberIds[i])) return state

          return {
            ...state,
            result: {
              ...state.result,
              teams: state.result.teams.map((team) => {
                if (team.id === target.id) return { ...team, memberIds }
                // из прежней команды участник убирается
                return team.memberIds.includes(participantId)
                  ? { ...team, memberIds: team.memberIds.filter((id) => id !== participantId) }
                  : team
              }),
            },
          }
        })
      },

      renameTeam: (teamId, name) => {
        set((state) => {
          if (!state.result) return state
          const index = state.result.teams.findIndex((team) => team.id === teamId)
          if (index === -1) return state
          const trimmed = name.trim()
          return {
            settings: {
              ...state.settings,
              teamNames: normalizeTeamNames(
                Object.assign([...state.settings.teamNames], { [index]: trimmed }),
                Math.max(state.settings.teamCount, index + 1),
              ),
            },
            result: {
              ...state.result,
              teams: state.result.teams.map((team) =>
                team.id === teamId
                  ? { ...team, name: defaultTeamName(state, index, trimmed) }
                  : team,
              ),
            },
          }
        })
      },

      resetAll: () =>
        set({
          participants: [],
          settings: structuredClone(DEFAULT_SETTINGS),
          result: null,
        }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      /** Старые сохранённые настройки могут не знать о новых полях (teamNames) —
       *  сливаем их с дефолтами, а не заменяем целиком */
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<AppState>
        const savedWeights = (saved.settings?.weights ?? {}) as Partial<
          Record<BuiltinPosition, number>
        >
        const weights = { ...current.settings.weights }
        for (const key of Object.keys(weights) as BuiltinPosition[]) {
          if (typeof savedWeights[key] === 'number') weights[key] = savedWeights[key]!
        }
        const savedRemoved = (saved.settings?.removedBuiltinPositions ?? [])
          .map((id) => migratePosition(id))
          .filter((id): id is BuiltinPosition => isPosition(id))
        const savedRules = (saved.settings?.rules ?? current.settings.rules).map((rule) =>
          rule.type === 'level-cap' ? { ...rule, position: migratePosition(rule.position) } : rule,
        )
        return {
          ...current,
          ...saved,
          // в старых сохранениях результат лежал вместе с отчётом — берём только составы
          result: saved.result ? toSnapshot(saved.result as DistributionResult) : null,
          // участники из сохранений до появления галочки участия — все участвовали
          participants: (saved.participants ?? current.participants).map((p) =>
            withIncludedFlag(p as LegacyParticipant),
          ),
          settings: {
            ...current.settings,
            ...saved.settings,
            weights,
            rules: savedRules,
            teamNames: saved.settings?.teamNames ?? current.settings.teamNames,
            removedBuiltinPositions: Array.from(new Set(savedRemoved)),
          },
        }
      },
    },
  ),
)
