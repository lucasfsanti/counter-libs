/**
 * O que já foi enviado ao histórico online e o que falta, guardado no
 * localStorage (dividido entre as abas e mantido depois de fechar o navegador
 * sem internet). As chaves vêm do app, para os dados que já existem
 * continuarem valendo.
 */

/** O que foi enviado de um documento: a impressão digital do conteúdo e a data gravada no banco. */
export interface SyncEntry {
  hash: string
  at: string
}

/** O pedaço do `Storage` que a fila usa (o `localStorage`, ou um falso nos testes). */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>

function defaultStorage(): KeyValueStorage | undefined {
  return typeof localStorage === 'undefined' ? undefined : localStorage
}

function readJson<T>(storage: KeyValueStorage | undefined, key: string, fallback: T): T {
  if (!storage) return fallback
  try {
    const value = JSON.parse(storage.getItem(key) ?? 'null') as T | null
    return value ?? fallback
  }
  catch {
    return fallback
  }
}

export interface SyncStateStore {
  /** A chave no localStorage (para ouvir o evento `storage` de outras abas). */
  readonly key: string
  read: () => Record<string, SyncEntry>
  write: (id: string, entry: SyncEntry) => void
  forget: (id: string) => void
}

/** O que foi enviado, por documento. */
export function createSyncStateStore(key: string, storage: () => KeyValueStorage | undefined = defaultStorage): SyncStateStore {
  const read = () => {
    const value = readJson<Record<string, SyncEntry>>(storage(), key, {})
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  }
  return {
    key,
    read,
    write(id, entry) {
      storage()?.setItem(key, JSON.stringify({ ...read(), [id]: entry }))
    },
    forget(id) {
      const s = storage()
      if (!s) return
      const { [id]: _removed, ...rest } = read()
      s.setItem(key, JSON.stringify(rest))
    },
  }
}

export interface IdListStore {
  readonly key: string
  read: () => string[]
  add: (id: string) => void
  remove: (id: string) => void
  has: (id: string) => boolean
}

/** Uma lista de ids pendentes (ex.: exclusões ainda não enviadas, backups restaurados). */
export function createIdListStore(key: string, storage: () => KeyValueStorage | undefined = defaultStorage): IdListStore {
  const read = () => {
    const value = readJson<unknown>(storage(), key, [])
    return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []
  }
  return {
    key,
    read,
    has: id => read().includes(id),
    add(id) {
      const ids = read()
      if (!ids.includes(id)) storage()?.setItem(key, JSON.stringify([...ids, id]))
    },
    remove(id) {
      const s = storage()
      if (!s) return
      const ids = read()
      if (ids.includes(id)) s.setItem(key, JSON.stringify(ids.filter(x => x !== id)))
    },
  }
}
