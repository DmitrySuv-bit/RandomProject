import type { BuiltinPosition, CustomPosition, Position } from './positions'

/** Участник */
export interface Participant {
  id: string
  /** ФИО */
  fullName: string
  /** Ранг */
  position: Position
  /** Прозвище-животное, например «Задумчивый медведь» */
  nickname: string
  /** Участвует в распределении (галочка в списке); исключённый остаётся в списке, но в команды не попадает */
  included: boolean
}

/** Данные для добавления участника */
export interface ParticipantInput {
  fullName: string
  position: Position
  nickname?: string
  /** По умолчанию новый участник участвует в распределении */
  included?: boolean
}

/** Режим определения размера команд */
export type SizingMode = 'even' | 'limits'

/** Приоритет правила: строгое или желательное */
export type RulePriority = 'strict' | 'soft'

interface RuleBase {
  id: string
  /** Правило можно включать и выключать, не удаляя */
  enabled: boolean
  /** По умолчанию строгое ('strict') */
  priority?: RulePriority
}

/** Правило: двое должны оказаться в одной команде */
export interface TogetherRule extends RuleBase {
  type: 'together'
  a: string
  b: string
}

/** Правило: двое должны оказаться в разных командах */
export interface SeparateRule extends RuleBase {
  type: 'separate'
  a: string
  b: string
}

/** Правило: группа участников (2+) должна оказаться в одной команде */
export interface GroupTogetherRule extends RuleBase {
  type: 'group-together'
  memberIds: string[]
}

/** Правило: группа участников (2+) должна оказаться в разных командах */
export interface GroupSeparateRule extends RuleBase {
  type: 'group-separate'
  memberIds: string[]
}

/** Правило: не больше N участников указанного ранга (или нескольких рангов) в команде */
export interface LevelCapRule extends RuleBase {
  type: 'level-cap'
  position: Position
  /** Если выбрано несколько рангов сразу — учитываются все перечисленные */
  positions?: Position[]
  maxPerTeam: number
}

/** Правило: минимум N участников указанного ранга (или нескольких рангов) в каждой команде */
export interface LevelMinRule extends RuleBase {
  type: 'level-min'
  position: Position
  /** Если выбрано несколько рангов сразу — учитываются все перечисленные */
  positions?: Position[]
  minPerTeam: number
}

/** Правило: участник закреплён за конкретной командой (0-based индекс) */
export interface PinRule extends RuleBase {
  type: 'pin'
  participantId: string
  teamIndex: number
}

/** Правило наставничества: если в команде есть ранг A, там должен быть хотя бы один ранг B */
export interface MentorRule extends RuleBase {
  type: 'mentor'
  juniorPosition: Position
  mentorPosition: Position
}

export type Rule =
  | TogetherRule
  | SeparateRule
  | GroupTogetherRule
  | GroupSeparateRule
  | LevelCapRule
  | LevelMinRule
  | PinRule
  | MentorRule

/** Данные для создания правила (id и enabled проставляет стор) */
export type RuleInput =
  | Omit<TogetherRule, 'id' | 'enabled'>
  | Omit<SeparateRule, 'id' | 'enabled'>
  | Omit<GroupTogetherRule, 'id' | 'enabled'>
  | Omit<GroupSeparateRule, 'id' | 'enabled'>
  | Omit<LevelCapRule, 'id' | 'enabled'>
  | Omit<LevelMinRule, 'id' | 'enabled'>
  | Omit<PinRule, 'id' | 'enabled'>
  | Omit<MentorRule, 'id' | 'enabled'>

/** Настройки распределения */
export interface Settings {
  /** Количество команд */
  teamCount: number
  /**
   * Названия команд по индексу. Пустая строка — «авто»: при распределении
   * выпадет случайное название («Дикие выдры») и запомнится здесь.
   */
  teamNames: string[]
  /** «Поровну» (разница ≤ 1 человека) или границы min/max */
  sizingMode: SizingMode
  minSize: number
  maxSize: number
  /** Настраиваемые веса встроенных рангов */
  weights: Record<BuiltinPosition, number>
  /** Удалённые пользователем дефолтные ранги */
  removedBuiltinPositions?: BuiltinPosition[]
  /** Пользовательские ранги со своими весами */
  customPositions: CustomPosition[]
  /** Правила совместного/раздельного размещения */
  rules: Rule[]
}

/** Команда в результате распределения */
export interface Team {
  id: string
  name: string
  memberIds: string[]
}

/** Результат проверки одного правила */
export interface RuleResult {
  ruleId: string
  /** Человекочитаемое описание правила (снапшот на момент распределения) */
  label: string
  ok: boolean
  message: string
  /** Мягкое (желательное) правило */
  soft?: boolean
}

/** Баланс одной команды */
export interface TeamBalance {
  teamId: string
  count: number
  totalWeight: number
  avgWeight: number
  /** Размер выходит за границы min–max (так бывает после ручных переносов) */
  sizeIssue?: 'small' | 'large'
}

/** Отчёт по распределению */
export interface Report {
  ruleResults: RuleResult[]
  balance: TeamBalance[]
  /** Разброс сумм весов между командами (max − min) */
  spread: number
  /** Границы размера, по которым проверен состав: из настроек («границы») или «поровну» */
  sizeBounds: { min: number; max: number }
}

/**
 * Составы команд на момент распределения. Отчёт сюда не входит — интерфейс
 * пересчитывает его сам после каждого ручного переноса.
 */
export interface TeamsSnapshot {
  teams: Team[]
  createdAt: number
  /** Подпись входа на момент распределения; не совпадает с текущей — настройки/участники менялись */
  sourceSignature?: string
}

/** Результат распределения: составы команд и отчёт по ним */
export interface DistributionResult extends TeamsSnapshot {
  report: Report
}
