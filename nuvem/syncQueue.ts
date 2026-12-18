/**
 * Fila local-first de envio ao histórico online.
 *
 * O app guarda os documentos (ex.: torneios) no navegador, com ou sem
 * internet. A fila compara a impressão digital de cada documento com a do
 * último envio (`SyncStateStore`) e envia os que mudaram:
 *
 * - `delayMs` (1 s) depois da última mudança, juntando cliques seguidos num envio só;
 * - na hora, quando o app pede (`markUrgent`, ex.: mudança que veio dos jogadores);
 * - de novo a cada `retryMs` (60 s) enquanto houver pendência (sem internet, erro);
 * - um envio de cada vez: o que mudar no meio vai logo depois.
 *
 * Exclusões feitas sem internet ficam numa lista (`IdListStore`) e vão
 * antes dos envios. Uma exclusão que falha não segura os envios.
 *
 * O que é de cada app (o que enviar, como excluir, quem pode gravar) vem
 * nas opções. Sem Nuxt: só a reatividade do Vue.
 */
import { computed, readonly, ref, watch, type Ref } from 'vue'
import { contentHash } from './contentHash'
import type { IdListStore, SyncStateStore } from './syncLedger'

/** Retorno de `push` quando o documento foi excluído do site (em outro computador): sai daqui sem envio. */
export const GONE = Symbol('gone')

export interface SyncQueueOptions<T> {
  /** Os documentos deste navegador (getter reativo). */
  items: () => readonly T[]
  id: (item: T) => string
  /** Impressão digital do conteúdo. Padrão: `contentHash`. */
  hash?: (item: T) => string
  /** O que já foi enviado. */
  state: SyncStateStore
  /** Exclusões ainda não enviadas. */
  deletes: IdListStore
  /** Pode enviar agora (histórico configurado, alguém com permissão logado, com internet). */
  canWrite: () => boolean
  /** Envia uma cópia do documento; retorna a data gravada no banco, ou `GONE`. Erro: lance. */
  push: (snapshot: T) => Promise<string | typeof GONE>
  /** Exclui do histórico online. Precisa poder repetir sem problema. Erro: lance. */
  pushDelete: (id: string) => Promise<void>
  /** O documento foi excluído do site: tire-o daqui. */
  onGone?: (id: string) => void
  /** Espera depois da última mudança. Padrão: 1000 ms. */
  delayMs?: number
  /** Nova tentativa do que ficou pendente. Padrão: 60 000 ms. */
  retryMs?: number
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return String(e)
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export function createSyncQueue<T>(options: SyncQueueOptions<T>) {
  const hash = options.hash ?? ((item: T) => contentHash(item))
  const delayMs = options.delayMs ?? 1000
  const retryMs = options.retryMs ?? 60_000

  const syncing = ref(false)
  const lastError = ref<string>()
  /** Documentos com mudanças a enviar, mais as exclusões pendentes. */
  const pendingIds = ref<string[]>([])
  const pendingDeleteIds = ref<string[]>([])

  let flushAgain = false
  let urgent = false
  let started = false
  let flushTimer: ReturnType<typeof setTimeout> | undefined
  let pendingTimer: ReturnType<typeof setTimeout> | undefined

  function dirtyIds(): string[] {
    const state = options.state.read()
    return options.items().filter(item => state[options.id(item)]?.hash !== hash(item)).map(options.id)
  }

  function updatePending() {
    pendingDeleteIds.value = options.deletes.read()
    pendingIds.value = [...dirtyIds(), ...pendingDeleteIds.value]
  }

  /** Já foi enviado alguma vez. */
  function isInCloud(id: string): boolean {
    return !!options.state.read()[id]
  }

  /** Já foi enviado e não mudou desde então. */
  function isSynced(item: T): boolean {
    return options.state.read()[options.id(item)]?.hash === hash(item)
  }

  function schedule(delay = delayMs) {
    clearTimeout(flushTimer)
    flushTimer = setTimeout(() => { void flush() }, delay)
  }

  async function pushDeletes() {
    for (const id of options.deletes.read()) {
      await options.pushDelete(id)
      options.deletes.remove(id)
    }
  }

  /** Envia as exclusões pendentes e todos os documentos com mudanças. */
  async function flush() {
    if (!options.canWrite()) return
    if (syncing.value) {
      flushAgain = true
      return
    }
    syncing.value = true
    try {
      const deleteError = await pushDeletes().then(() => undefined, (e: unknown) => e)
      for (const id of dirtyIds()) {
        const current = options.items().find(item => options.id(item) === id)
        if (!current) continue
        const snapshot = JSON.parse(JSON.stringify(current)) as T
        const snapshotHash = hash(snapshot)
        const at = await options.push(snapshot)
        if (at === GONE) {
          options.onGone?.(id)
          continue
        }
        options.state.write(id, { hash: snapshotHash, at })
      }
      if (deleteError) throw deleteError
      lastError.value = undefined
    }
    catch (e) {
      lastError.value = errorMessage(e)
    }
    finally {
      syncing.value = false
      updatePending()
      if (flushAgain) {
        flushAgain = false
        schedule(0)
      }
    }
  }

  async function flushNow() {
    clearTimeout(flushTimer)
    // Um envio em andamento pode ter começado antes desta mudança: espera e envia de novo.
    while (syncing.value) await wait(100)
    await flush()
    // Sem internet ou sem permissão o envio nem começa: atualiza já as pendências.
    updatePending()
  }

  /**
   * Envia já e espera terminar. `true` se o documento ficou salvo no site;
   * `false` se ficou pendente (vai depois).
   */
  async function saveNow(id: string): Promise<boolean> {
    await flushNow()
    return !pendingIds.value.includes(id)
  }

  /**
   * Põe a exclusão na fila e tenta enviar já. `true` se chegou ao site;
   * `false` se ficou pendente (vai depois). Tirar o documento daqui é com o app.
   */
  async function remove(id: string): Promise<boolean> {
    options.deletes.add(id)
    updatePending()
    await flushNow()
    return !pendingDeleteIds.value.includes(id)
  }

  /**
   * Mostra um erro de outra etapa da sincronização (ex.: ao baixar). O próximo
   * envio bem-sucedido limpa, como os erros da própria fila.
   */
  function setError(e: unknown) {
    lastError.value = errorMessage(e)
  }

  /** A próxima mudança vai sem esperar `delayMs`. */
  function markUrgent() {
    urgent = true
  }

  /**
   * Liga a fila: envia a cada mudança, acompanha outras abas (evento
   * `storage`) e tenta de novo o que ficou pendente. Chame uma vez, no navegador.
   */
  function start() {
    if (started) return
    started = true
    // Calcula já o que está pendente: o indicador não pode mostrar "salvo" antes disso.
    updatePending()
    watch(options.items, () => {
      clearTimeout(pendingTimer)
      pendingTimer = setTimeout(updatePending, 400)
      schedule(urgent ? 0 : delayMs)
      urgent = false
    }, { deep: true, immediate: true })
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event) => {
        if (event.key === options.state.key || event.key === options.deletes.key) updatePending()
      })
    }
    setInterval(() => {
      if (pendingIds.value.length && !syncing.value) void flush()
    }, retryMs)
  }

  return {
    syncing: readonly(syncing) as Readonly<Ref<boolean>>,
    lastError: readonly(lastError) as Readonly<Ref<string | undefined>>,
    pendingIds: readonly(pendingIds) as Readonly<Ref<readonly string[]>>,
    pendingDeleteIds: readonly(pendingDeleteIds) as Readonly<Ref<readonly string[]>>,
    pendingCount: computed(() => pendingIds.value.length),
    isPending: (id: string) => pendingIds.value.includes(id),
    isDeleting: (id: string) => pendingDeleteIds.value.includes(id),
    isInCloud,
    isSynced,
    dirtyIds,
    updatePending,
    flush,
    saveNow,
    remove,
    schedule,
    markUrgent,
    setError,
    start,
  }
}

export type SyncQueue<T> = ReturnType<typeof createSyncQueue<T>>
