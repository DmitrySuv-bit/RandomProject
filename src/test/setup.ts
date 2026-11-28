/**
 * Глобальный setup для unit-тестов.
 * В node-окружении нет window и localStorage — zustand persist захватывает их
 * при создании стора, поэтому мок должен стоять до импорта модулей.
 * Тесты компонентов подключают happy-dom директивой @vitest-environment в шапке
 * файла: там настоящий window со своим localStorage, и подменять их не нужно.
 */
if (typeof (globalThis as { window?: unknown }).window === 'undefined') {
  // zustand v5 читает window.localStorage — обзаводимся window
  ;(globalThis as { window?: unknown }).window = globalThis

  const storage = new Map<string, string>()

  globalThis.localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value)
    },
    removeItem: (key: string) => {
      storage.delete(key)
    },
    clear: () => {
      storage.clear()
    },
    key: () => null,
    get length() {
      return storage.size
    },
  } as unknown as Storage
}
