/**
 * Помощники для тестов компонентов (файлы с директивой @vitest-environment happy-dom).
 */
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'
import type { Position } from '@/domain/positions'
import type { Participant } from '@/domain/types'
import { DEFAULT_SETTINGS, useAppStore } from '@/stores/app-store'
import { useThemeStore } from '@/stores/theme-store'
import { useUiStore } from '@/stores/ui-store'

/** Чистый стор перед каждым тестом и чистый DOM после — как у пользователя, только что открывшего приложение */
export function setupUiTests(): void {
  beforeEach(() => {
    useAppStore.setState({
      participants: [],
      settings: structuredClone(DEFAULT_SETTINGS),
      result: null,
    })
    useUiStore.setState({ activeTab: 'participants' })
    useThemeStore.setState({ theme: 'light', mode: 'system' })
    document.documentElement.classList.remove('dark')
  })
  afterEach(cleanup)
}

/** Байты из hex-строки — без Buffer, его типов нет в tsconfig приложения */
export function bytesOfHex(hex: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(hex.match(/../g)!.map((pair) => Number.parseInt(pair, 16)))
}

/** CSV-файл «Петров Пётр Петрович;Программист» в Windows-1251 — так Excel в русской локали сохраняет «CSV» */
export function cp1251File(): File {
  const bytes = bytesOfHex('cfe5f2f0eee220cfb8f2f020cfe5f2f0eee2e8f73bcff0eee3f0e0ecece8f1f2')
  return new File([bytes], 'list.csv', { type: 'text/csv' })
}

/** Добавить в стор участников с заданными рангами; возвращает добавленных */
export function addPeople(
  names: readonly string[],
  position: Position = 'programmer',
): Participant[] {
  const before = useAppStore.getState().participants.length
  useAppStore.getState().addParticipants(names.map((fullName) => ({ fullName, position })))
  return useAppStore.getState().participants.slice(before)
}
