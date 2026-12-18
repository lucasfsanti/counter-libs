import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import { cloudStatus } from '../nuvem/cloudStatus'
import { contentHash } from '../nuvem/contentHash'
import { createIdListStore, createSyncStateStore, type KeyValueStorage } from '../nuvem/syncLedger'
import { createSyncQueue, GONE } from '../nuvem/syncQueue'

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v) } }
}

interface Doc { id: string; name: string }

/** Deixa as promessas pendentes andarem (a fila espera as exclusões antes de enviar). */
async function settle() {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

function setup(overrides: Partial<Parameters<typeof createSyncQueue<Doc>>[0]> = {}) {
  const storage = memoryStorage()
  const docs = reactive<Doc[]>([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }])
  const state = createSyncStateStore('app:sync:v1', () => storage)
  const deletes = createIdListStore('app:delete:v1', () => storage)
  const sent: Doc[] = []
  const deleted: string[] = []
  let writable = true
  const queue = createSyncQueue<Doc>({
    items: () => docs,
    id: d => d.id,
    state,
    deletes,
    canWrite: () => writable,
    push: async (d) => {
      sent.push(d)
      return '2026-12-15T12:00:00Z'
    },
    pushDelete: async (id) => { deleted.push(id) },
    ...overrides,
  })
  return { storage, docs, state, deletes, sent, deleted, queue, setWritable: (v: boolean) => { writable = v } }
}

describe('impressão digital', () => {
  it('é igual para cópias e muda com qualquer campo', () => {
    const t = { id: 'x', players: [{ name: 'Ana' }] }
    const before = contentHash(t)
    expect(contentHash(JSON.parse(JSON.stringify(t)))).toBe(before)
    t.players[0]!.name = 'Bia'
    expect(contentHash(t)).not.toBe(before)
  })
})

describe('registro do que foi enviado', () => {
  it('guarda, esquece e aguenta dado estragado', () => {
    const storage = memoryStorage()
    const state = createSyncStateStore('k', () => storage)
    state.write('a', { hash: 'h', at: 't' })
    state.write('b', { hash: 'h2', at: 't2' })
    state.forget('a')
    expect(state.read()).toEqual({ b: { hash: 'h2', at: 't2' } })
    storage.setItem('k', '{estragado')
    expect(state.read()).toEqual({})
    storage.setItem('k', '[1]')
    expect(state.read()).toEqual({})
  })

  it('lista de ids sem repetição', () => {
    const storage = memoryStorage()
    const list = createIdListStore('d', () => storage)
    list.add('x')
    list.add('x')
    list.add('y')
    expect(list.read()).toEqual(['x', 'y'])
    list.remove('x')
    expect(list.has('x')).toBe(false)
    storage.setItem('d', '[1,"z"]')
    expect(list.read()).toEqual(['z'])
  })

  it('sem localStorage não quebra', () => {
    const state = createSyncStateStore('k', () => undefined)
    const list = createIdListStore('d', () => undefined)
    state.write('a', { hash: 'h', at: 't' })
    list.add('a')
    expect(state.read()).toEqual({})
    expect(list.read()).toEqual([])
  })
})

describe('fila de envio', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('envia o que mudou e marca como enviado', async () => {
    const { queue, sent, state } = setup()
    queue.updatePending()
    expect(queue.pendingIds.value).toEqual(['a', 'b'])
    await queue.flush()
    expect(sent.map(d => d.id)).toEqual(['a', 'b'])
    expect(queue.pendingIds.value).toEqual([])
    expect(state.read().a).toEqual({ hash: contentHash({ id: 'a', name: 'A' }), at: '2026-12-15T12:00:00Z' })
    expect(queue.isInCloud('a')).toBe(true)
    await queue.flush()
    expect(sent).toHaveLength(2)
  })

  it('envia uma cópia (mudança no meio do envio fica pendente)', async () => {
    let release!: () => void
    const { queue, docs, sent } = setup({
      push: d => new Promise((resolve) => {
        sent.push(d)
        release = () => resolve('t')
      }),
    })
    docs.splice(1, 1)
    const running = queue.flush()
    await settle()
    docs[0]!.name = 'A2'
    release()
    await running
    expect(sent[0]!.name).toBe('A')
    expect(queue.pendingIds.value).toEqual(['a'])
  })

  it('sem permissão não envia e não perde a pendência', async () => {
    const { queue, sent, setWritable } = setup()
    setWritable(false)
    expect(await queue.saveNow('a')).toBe(false)
    expect(sent).toEqual([])
    expect(queue.isPending('a')).toBe(true)
  })

  it('erro guarda a mensagem; o próximo envio bom limpa', async () => {
    let fail = true
    const { queue } = setup({
      push: async () => {
        if (fail) throw { message: 'sem rede' }
        return 't'
      },
    })
    await queue.flush()
    expect(queue.lastError.value).toBe('sem rede')
    expect(cloudStatus({ enabled: true, signedIn: true, canWrite: true, syncing: false, online: true, pending: queue.pendingCount.value, error: queue.lastError.value })).toBe('error')
    fail = false
    await queue.flush()
    expect(queue.lastError.value).toBeUndefined()
    expect(queue.pendingCount.value).toBe(0)
  })

  it('erro de outra etapa aparece até o próximo envio bom', async () => {
    const { queue } = setup()
    queue.setError(new Error('falhou ao baixar'))
    expect(queue.lastError.value).toBe('falhou ao baixar')
    await queue.flush()
    expect(queue.lastError.value).toBeUndefined()
  })

  it('documento excluído do site sai daqui', async () => {
    const gone: string[] = []
    const { queue, state } = setup({
      push: async d => (d.id === 'b' ? GONE : 't'),
      onGone: id => gone.push(id),
    })
    await queue.flush()
    expect(gone).toEqual(['b'])
    expect(state.read().b).toBeUndefined()
  })

  it('exclusão: vai antes dos envios; falhando, fica pendente sem segurar os envios', async () => {
    let fail = true
    const { queue, sent, deleted } = setup({
      pushDelete: async (id) => {
        if (fail) throw new Error('fora do ar')
        deleted.push(id)
      },
    })
    expect(await queue.remove('z')).toBe(false)
    expect(sent.map(d => d.id)).toEqual(['a', 'b'])
    expect(queue.isDeleting('z')).toBe(true)
    expect(queue.pendingIds.value).toEqual(['z'])
    expect(queue.lastError.value).toBe('fora do ar')
    fail = false
    expect(await queue.remove('z')).toBe(true)
    expect(deleted).toEqual(['z'])
    expect(queue.pendingIds.value).toEqual([])
  })

  it('um envio de cada vez: o pedido no meio vai logo depois', async () => {
    let calls = 0
    const { queue, docs } = setup({
      push: async () => {
        calls++
        await new Promise(resolve => setTimeout(resolve, 50))
        return 't'
      },
    })
    docs.splice(1, 1)
    const first = queue.flush()
    await settle()
    docs[0]!.name = 'A2'
    await queue.flush()
    await vi.advanceTimersByTimeAsync(50)
    await first
    expect(calls).toBe(1)
    await vi.advanceTimersByTimeAsync(100)
    expect(calls).toBe(2)
    expect(queue.pendingIds.value).toEqual([])
  })

  it('ligada: envia 1 s depois da última mudança, ou na hora se urgente', async () => {
    const { queue, docs, sent } = setup()
    queue.start()
    await vi.advanceTimersByTimeAsync(1000)
    expect(sent).toHaveLength(2)
    docs[0]!.name = 'A2'
    await nextTick()
    await vi.advanceTimersByTimeAsync(500)
    docs[0]!.name = 'A3'
    await nextTick()
    await vi.advanceTimersByTimeAsync(900)
    expect(sent).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(100)
    expect(sent.map(d => d.name)).toEqual(['A', 'B', 'A3'])
    queue.markUrgent()
    docs[1]!.name = 'B2'
    await nextTick()
    await vi.advanceTimersByTimeAsync(0)
    expect(sent.at(-1)!.name).toBe('B2')
  })

  it('ligada: tenta de novo o que ficou pendente a cada minuto', async () => {
    let fail = true
    const { queue, sent } = setup({
      push: async (d) => {
        if (fail) throw new Error('sem rede')
        sent.push(d)
        return 't'
      },
    })
    queue.start()
    await vi.advanceTimersByTimeAsync(1000)
    expect(queue.pendingCount.value).toBe(2)
    fail = false
    await vi.advanceTimersByTimeAsync(60_000)
    expect(sent).toHaveLength(2)
    expect(queue.pendingCount.value).toBe(0)
  })
})

describe('estado mostrado', () => {
  const base = { enabled: true, signedIn: true, canWrite: true, syncing: false, online: true, pending: 0 }
  it('segue a ordem: configurado, logado, permissão, enviando, sem internet, erro, pendente', () => {
    expect(cloudStatus({ ...base, enabled: false })).toBe('disabled')
    expect(cloudStatus({ ...base, signedIn: false })).toBe('signed-out')
    expect(cloudStatus({ ...base, canWrite: false })).toBe('player')
    expect(cloudStatus({ ...base, syncing: true, pending: 1 })).toBe('syncing')
    expect(cloudStatus({ ...base, pending: 1, online: false, error: 'x' })).toBe('offline')
    expect(cloudStatus({ ...base, pending: 1, error: 'x' })).toBe('error')
    expect(cloudStatus({ ...base, pending: 1 })).toBe('pending')
    expect(cloudStatus({ ...base, error: 'x' })).toBe('synced')
  })
})
