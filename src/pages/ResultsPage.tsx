import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, AlertTriangle, Dices, Download, RefreshCw, Search, X } from 'lucide-react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core'
import { computeReport } from '@/distribution/report'
import { impossibleRuleReasons } from '@/distribution/distribute'
import { validateDistributionInput, type DistributionIssue } from '@/distribution/validate'
import { distributionSignature } from '@/domain/distribution-signature'
import { dropPosition, verticalCenter } from '@/domain/drop-position'
import { withKeyCode } from '@/domain/keyboard'
import { csvFileName, downloadCsv, teamsToCsv } from '@/domain/export'
import { includedParticipants } from '@/domain/participants'
import { weightOfPosition } from '@/domain/positions'
import { useAppStore } from '@/stores/app-store'
import { useUiStore } from '@/stores/ui-store'
import { Button } from '@/components/ui/Button'
import { UndoBanner } from '@/components/ui/UndoBanner'
import { ReportPanel } from '@/components/results/ReportPanel'
import { TeamCard } from '@/components/results/TeamCard'

/**
 * Идентификатор контекста переноса. dnd-kit подставляет его (как есть) в id скрытой
 * инструкции для скринридера и в aria-describedby ручек карточек — фиксированное
 * значение вместо автогенерируемого не меняется от монтирования к монтированию.
 */
const DND_ID = 'team-dnd-instructions'

/** Высота карточки участника и промежуток между карточками — шаг клавиатурного переноса */
const CHIP_HEIGHT = 52
const CHIP_GAP = 6

/**
 * Клавиатурный перенос: ↑/↓ — на одну карточку (её высота плюс промежуток),
 * ←/→ — к центру карточки соседней команды. Шаг dnd-kit по умолчанию — 25 px:
 * через карточку пришлось бы «шагать» три раза, до соседней команды — пятнадцать.
 */
const keyboardCoordinates: KeyboardCoordinateGetter = (event, { currentCoordinates, context }) => {
  const activeRect = context.active?.rect.current.translated
  const step = (activeRect?.height ?? CHIP_HEIGHT) + CHIP_GAP

  if (event.code === 'ArrowDown') return { x: currentCoordinates.x, y: currentCoordinates.y + step }
  if (event.code === 'ArrowUp') return { x: currentCoordinates.x, y: currentCoordinates.y - step }
  if (event.code !== 'ArrowRight' && event.code !== 'ArrowLeft') return undefined

  const centerX = activeRect ? activeRect.left + activeRect.width / 2 : null
  if (centerX === null) return undefined
  const toRight = event.code === 'ArrowRight'
  let nearest: number | null = null
  for (const container of context.droppableContainers.values()) {
    if (container.data.current?.type !== 'team') continue
    const rect = container.rect.current
    if (!rect) continue
    const distance = rect.left + rect.width / 2 - centerX
    if (toRight ? distance <= 1 : distance >= -1) continue
    if (nearest === null || Math.abs(distance) < Math.abs(nearest)) nearest = distance
  }
  if (nearest === null) return undefined
  return { x: currentCoordinates.x + nearest, y: currentCoordinates.y }
}

/**
 * Цель переноса: сначала команда под указателем, внутри неё — ближайшая
 * к переносимой карточка участника; в пустой команде — сама команда.
 * Так участник встаёт на то место, куда его перетащили, а не в конец списка.
 */
const collisionDetection: CollisionDetection = (args) => {
  const containers = args.droppableContainers
  const teams = containers.filter((container) => container.data.current?.type === 'team')
  const chips = containers.filter(
    (container) =>
      container.data.current?.type === 'participant' && container.id !== args.active.id,
  )
  // Указателя нет (клавиатурный датчик) — берём команду, пересекающуюся с переносимой карточкой
  const teamHits = (args.pointerCoordinates ? pointerWithin : rectIntersection)({
    ...args,
    droppableContainers: teams,
  })
  const team = teamHits[0]
  if (!team) return []
  const ownChips = chips.filter((container) => container.data.current?.teamId === team.id)
  return ownChips.length > 0 ? closestCenter({ ...args, droppableContainers: ownChips }) : [team]
}

const screenReaderInstructions = {
  draggable:
    'Чтобы взять карточку, нажмите пробел или Enter. Стрелками перемещайте её между командами и местами в списке, пробелом или Enter поставьте на место, Esc — отменить перенос.',
}

export function ResultsPage() {
  const participants = useAppStore((s) => s.participants)
  const settings = useAppStore((s) => s.settings)
  const result = useAppStore((s) => s.result)
  const moveParticipant = useAppStore((s) => s.moveParticipant)
  const renameTeam = useAppStore((s) => s.renameTeam)
  const generateTeamNames = useAppStore((s) => s.generateTeamNames)
  const restoreTeamNames = useAppStore((s) => s.restoreTeamNames)
  const setActiveTab = useUiStore((s) => s.setActiveTab)

  const issues = useMemo(
    () => validateDistributionInput(participants, settings),
    [participants, settings],
  )

  // Подпись текущего входа: не совпала с сохранённой в результате — настройки/участники менялись
  const staleResult = useMemo(() => {
    if (!result) return false
    return result.sourceSignature !== distributionSignature(participants, settings)
  }, [result, participants, settings])

  // Когда в жеребьёвке никого нет, проблему решают галочки на вкладке «Участники», а не настройки
  const includedCount = useMemo(() => includedParticipants(participants).length, [participants])

  // Причины заведомо невыполнимых правил (конфликты, не поместившиеся желательные группы) — те же, что при распределении
  const impossibleRules = useMemo(
    () => impossibleRuleReasons(participants, settings),
    [participants, settings],
  )

  // Отчёт всегда пересчитывается от текущих команд — ручные переносы обновляют его мгновенно
  const report = useMemo(
    () => (result ? computeReport(result.teams, participants, settings, impossibleRules) : null),
    [result, participants, settings, impossibleRules],
  )

  const byId = useMemo(() => new Map(participants.map((p) => [p.id, p] as const)), [participants])

  /* Поиск по ФИО: совпадения подсвечиваются в карточках команд.
   * Ищем только среди тех, кто состоит в командах, — исключённые не подсветятся */
  const [query, setQuery] = useState('')
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const inTeams = new Set(result?.teams.flatMap((team) => team.memberIds))
    return participants.filter((p) => inTeams.has(p.id) && p.fullName.toLowerCase().includes(q))
  }, [query, participants, result])
  const matchIds = useMemo(() => new Set(matches.map((m) => m.id)), [matches])

  const [distributeSpinKey, setDistributeSpinKey] = useState(0)
  const [namesSpinKey, setNamesSpinKey] = useState(0)
  /** Расчёт идёт (кнопка занята, кубик крутится) */
  const [isDistributing, setIsDistributing] = useState(false)
  /** Названия до «Изменить названия» — для отмены: среди них могут быть введённые вручную */
  const [namesUndo, setNamesUndo] = useState<{ teamNames: string[]; resultNames: string[] } | null>(
    null,
  )

  const handleDistribute = () => {
    if (issues.length > 0 || isDistributing) return
    clearInsertFeedback()
    setDistributeSpinKey((k) => k + 1)
    setIsDistributing(true)
    // Расчёт синхронный и на большом списке занимает заметное время:
    // сначала даём браузеру отрисовать крутящийся кубик, потом считаем
    window.setTimeout(() => {
      try {
        const state = useAppStore.getState()
        if (validateDistributionInput(state.participants, state.settings).length === 0) {
          state.runDistribution()
        }
      } finally {
        setIsDistributing(false)
      }
    }, 32)
  }

  const handleGenerateNames = () => {
    // стор на момент клика, а не из последней отрисовки: снимок для отмены должен быть точным
    const current = useAppStore.getState()
    if (!current.result) return
    setNamesSpinKey((k) => k + 1)
    setNamesUndo({
      teamNames: [...current.settings.teamNames],
      resultNames: current.result.teams.map((t) => t.name),
    })
    generateTeamNames()
  }

  const handleExport = () => {
    const current = useAppStore.getState()
    if (!current.result) return
    downloadCsv(teamsToCsv(current.result, current.participants, current.settings), csvFileName())
  }

  /* Клавиатура — наравне с мышью: пробел/Enter берут карточку за ручку, стрелки переносят */
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }),
  )

  /** Русские объявления для скринридера: кого взяли, куда несут, куда поставили */
  const announcements = useMemo<Announcements>(() => {
    const nameOf = (id: unknown): string => byId.get(String(id))?.fullName ?? 'участник'
    const targetOf = (id: unknown): string => {
      const key = String(id)
      const team = result?.teams.find((t) => t.id === key)
      if (team) return `команду «${team.name}»`
      const owner = result?.teams.find((t) => t.memberIds.includes(key))
      return owner ? `место рядом с ${nameOf(id)} в команде «${owner.name}»` : nameOf(id)
    }
    return {
      onDragStart: ({ active }) => `Взята карточка: ${nameOf(active.id)}`,
      onDragOver: ({ active, over }) =>
        over ? `${nameOf(active.id)} перемещается: ${targetOf(over.id)}` : undefined,
      onDragEnd: ({ active, over }) =>
        over
          ? `${nameOf(active.id)} перенесён: ${targetOf(over.id)}`
          : `Перенос ${nameOf(active.id)} отменён`,
      onDragCancel: ({ active }) => `Перенос ${nameOf(active.id)} отменён`,
    }
  }, [byId, result])

  const gridRef = useRef<HTMLDivElement>(null)
  const pendingFlipRef = useRef<{ rects: Map<string, DOMRect>; movedId: string } | null>(null)
  const activeFlipCleanupRef = useRef<(() => void) | null>(null)
  const insertTimerRef = useRef<number | null>(null)
  const [insertedId, setInsertedId] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (insertTimerRef.current !== null) window.clearTimeout(insertTimerRef.current)
    }
  }, [])

  // Стрелки и пробел во время переноса слушает сам dnd-kit на document. Клавиатуры
  // без code (экранные, виртуальные) он не понимает — правим code раньше, на window.
  useEffect(() => {
    window.addEventListener('keydown', withKeyCode, true)
    return () => window.removeEventListener('keydown', withKeyCode, true)
  }, [])

  useLayoutEffect(() => {
    const pending = pendingFlipRef.current
    pendingFlipRef.current = null
    const container = gridRef.current
    if (!pending || !container) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const cleanups: Array<() => void> = []
    const elements = container.querySelectorAll<HTMLElement>('[data-participant-id]')

    for (const el of elements) {
      const id = el.dataset.participantId
      if (!id) continue
      const prevRect = pending.rects.get(id)
      if (!prevRect) continue

      const nextRect = el.getBoundingClientRect()
      const dx = prevRect.left - nextRect.left
      const dy = prevRect.top - nextRect.top
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue

      const isMoved = id === pending.movedId
      el.style.transition = 'none'
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
      if (isMoved) el.style.zIndex = '20'

      // Форсируем пересчёт стилей, чтобы браузер зафиксировал начальную точку FLIP
      el.getBoundingClientRect()

      el.style.transition = `transform ${FLIP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
      el.style.transform = 'translate3d(0, 0, 0)'

      let cleaned = false
      const cleanup = () => {
        if (cleaned) return
        cleaned = true
        window.clearTimeout(timer)
        el.removeEventListener('transitionend', onEnd)
        el.style.transition = ''
        el.style.transform = ''
        if (isMoved) el.style.zIndex = ''
      }
      const onEnd = (event: TransitionEvent) => {
        if (event.target === el && event.propertyName === 'transform') cleanup()
      }
      const timer = window.setTimeout(cleanup, FLIP_DURATION_MS + 40)
      el.addEventListener('transitionend', onEnd)
      cleanups.push(cleanup)
    }

    const cancelAll = () => {
      for (const fn of cleanups) fn()
    }
    activeFlipCleanupRef.current = cancelAll
    return () => {
      cancelAll()
      if (activeFlipCleanupRef.current === cancelAll) activeFlipCleanupRef.current = null
    }
  }, [result])

  const clearInsertFeedback = () => {
    activeFlipCleanupRef.current?.()
    activeFlipCleanupRef.current = null
    pendingFlipRef.current = null
    if (insertTimerRef.current !== null) {
      window.clearTimeout(insertTimerRef.current)
      insertTimerRef.current = null
    }
    setInsertedId(null)
  }

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || !result) return
    const activeId = String(active.id)
    // Место вставки: линия показывает его ещё во время перетаскивания
    const position = dropPosition(
      String(over.id),
      over.rect,
      verticalCenter(active.rect.current.translated),
      result.teams,
    )
    if (!position) return

    activeFlipCleanupRef.current?.()
    activeFlipCleanupRef.current = null

    const prevTeams = result.teams
    const prevRects = captureChipRects(gridRef.current)
    moveParticipant(activeId, position.teamId, position.index)
    const nextTeams = useAppStore.getState().result?.teams

    if (nextTeams && nextTeams !== prevTeams) {
      pendingFlipRef.current = { rects: prevRects, movedId: activeId }
      setInsertedId(activeId)
      if (insertTimerRef.current !== null) window.clearTimeout(insertTimerRef.current)
      insertTimerRef.current = window.setTimeout(() => {
        setInsertedId(null)
        insertTimerRef.current = null
      }, INSERT_ANIMATION_MS)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">Результат</h2>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button onClick={handleExport} disabled={!result}>
            <Download className="size-4" aria-hidden="true" />
            Экспорт CSV
          </Button>
          <Button
            variant="primary"
            onClick={handleDistribute}
            disabled={issues.length > 0 || isDistributing}
            aria-busy={isDistributing}
          >
            <Dices
              key={distributeSpinKey}
              aria-hidden="true"
              className={`size-4 ${distributeSpinKey > 0 ? 'animate-icon-spin' : ''}`}
            />
            {result ? 'Перераспределить' : 'Распределить'}
          </Button>
        </div>
      </div>

      {issues.length > 0 && <IssuesBlock issues={issues} settingsHint={includedCount > 0} />}

      {result && report ? (
        <>
          {staleResult && (
            <div className="animate-pop-in flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-medium">Настройки или участники изменились</p>
                  <p className="mt-0.5 opacity-90">
                    Команды ниже рассчитаны по старым параметрам — перераспределите, чтобы обновить
                    состав.
                  </p>
                </div>
              </div>
              <Button variant="primary" onClick={handleDistribute} disabled={isDistributing}>
                <Dices className="size-4" aria-hidden="true" />
                Перераспределить
              </Button>
            </div>
          )}

          {namesUndo && (
            <UndoBanner
              message="Названия команд изменены"
              onUndo={() => restoreTeamNames(namesUndo.teamNames, namesUndo.resultNames)}
              onClose={() => setNamesUndo(null)}
            />
          )}

          <ReportPanel report={report} teams={result.teams} onRenameTeam={renameTeam} />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Команды · {result.teams.length}
              </h3>
              <Button
                variant="ghost"
                onClick={handleGenerateNames}
                disabled={!result}
                title="Перегенерировать все названия команд (включая заданные вручную). Действие можно отменить"
              >
                <RefreshCw
                  key={namesSpinKey}
                  aria-hidden="true"
                  className={`size-3.5 ${namesSpinKey > 0 ? 'animate-icon-spin' : ''}`}
                />
                Изменить названия команд
              </Button>
            </div>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
              />
              <input
                type="search"
                value={query}
                placeholder="Поиск по ФИО…"
                aria-label="Поиск участника по ФИО"
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setQuery('')
                }}
                className="w-60 rounded-xl border border-slate-300 bg-white py-1.5 pl-9 pr-14 text-sm text-slate-700 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:placeholder:text-slate-400 [&::-webkit-search-cancel-button]:hidden"
              />
              {query.trim() !== '' && (
                <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                  <span
                    title={matches.length > 0 ? `Найдено: ${matches.length}` : 'Никого не найдено'}
                    className="pointer-events-none text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400"
                  >
                    {matches.length > 0 ? matches.length : '∅'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Очистить поиск"
                    className="rounded p-0.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <DndContext
            id={DND_ID}
            sensors={sensors}
            collisionDetection={collisionDetection}
            // скрытую инструкцию и живую область объявлений dnd-kit рендерит сам — даём им русский текст
            accessibility={{ announcements, screenReaderInstructions }}
            onDragStart={clearInsertFeedback}
            onDragEnd={handleDragEnd}
          >
            <div
              ref={gridRef}
              className={`grid gap-4 ${
                result.teams.length === 1
                  ? 'grid-cols-1'
                  : result.teams.length === 2
                    ? 'sm:grid-cols-2'
                    : 'sm:grid-cols-2 xl:grid-cols-3'
              }`}
            >
              {result.teams.map((team, index) => (
                <TeamCard
                  key={team.id}
                  team={team}
                  index={index}
                  teams={result.teams}
                  balance={report.balance.find((b) => b.teamId === team.id)}
                  sizeBounds={report.sizeBounds}
                  participantsById={byId}
                  weightOf={(position) => weightOfPosition(position, settings)}
                  highlightedIds={matchIds}
                  insertedId={insertedId}
                  onRename={(name) => renameTeam(team.id, name)}
                />
              ))}
            </div>
          </DndContext>

          <p className="text-center text-sm text-slate-500 dark:text-slate-400">
            Перетащите участника за ручку на нужное место — в своей или другой команде — либо
            выберите команду на карточке; баланс и отчёт пересчитаются мгновенно
          </p>
        </>
      ) : (
        <EmptyState
          totalCount={participants.length}
          includedCount={includedCount}
          onGoParticipants={() => setActiveTab('participants')}
        />
      )}
    </div>
  )
}

const FLIP_DURATION_MS = 280
const INSERT_ANIMATION_MS = 650

function captureChipRects(container: HTMLElement | null): Map<string, DOMRect> {
  const rects = new Map<string, DOMRect>()
  if (!container) return rects
  for (const el of container.querySelectorAll<HTMLElement>('[data-participant-id]')) {
    const id = el.dataset.participantId
    if (id) rects.set(id, el.getBoundingClientRect())
  }
  return rects
}

/** `settingsHint` — добавить подсказку про вкладку «Настройки»; без него причину решают галочки участников */
function IssuesBlock({
  issues,
  settingsHint,
}: {
  issues: readonly DistributionIssue[]
  settingsHint: boolean
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
    >
      <p className="flex items-center gap-2 font-medium">
        <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
        Распределение сейчас невозможно:
      </p>
      <ul className="mt-1.5 list-inside list-disc space-y-0.5">
        {/* ключ с индексом: одинаковые сообщения (два закрепления) не конфликтуют */}
        {issues.map((issue, index) => (
          <li key={`${index}-${issue.message}`}>{issue.message}</li>
        ))}
      </ul>
      {settingsHint && (
        <p className="mt-1.5 text-xs opacity-70">Исправьте настройки на вкладке «Настройки».</p>
      )}
    </div>
  )
}

/** Нет результата: всё готово к жеребьёвке, список пуст или все сняты с галочки участия */
function EmptyState({
  totalCount,
  includedCount,
  onGoParticipants,
}: {
  totalCount: number
  includedCount: number
  onGoParticipants: () => void
}) {
  const ready = includedCount > 0
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
      <div
        className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400"
        aria-hidden="true"
      >
        <Dices className="size-8" />
      </div>
      <p className="mt-4 text-lg font-medium">
        {ready
          ? 'Всё готово к жеребьёвке'
          : totalCount === 0
            ? 'Пока некого распределять'
            : 'Все участники исключены'}
      </p>
      <p className="mt-1 text-slate-500 dark:text-slate-400">
        {ready
          ? 'Нажмите «Распределить» — команды соберутся случайно и максимально сбалансированно.'
          : totalCount === 0
            ? 'Сначала добавьте участников на вкладке «Участники».'
            : 'Отметьте хотя бы одного участника на вкладке «Участники».'}
      </p>
      {!ready && (
        <Button className="mt-4" onClick={onGoParticipants}>
          Перейти к участникам
        </Button>
      )}
    </div>
  )
}
