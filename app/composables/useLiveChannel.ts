/**
 * Canais ao vivo do Supabase Realtime (Broadcast; ver `nuvem/liveSync.ts`).
 * Um canal por nome, dividido entre quem ouve: duas telas na mesma aba podem
 * ouvir o mesmo canal.
 */
import type { RealtimeChannel } from '@supabase/supabase-js'
import { ref } from 'vue'
import { LIVE_EVENT, liveTableIn } from '../../nuvem/liveSync'
import { useSupabase } from './useSupabase'

interface Entry {
  channel: RealtimeChannel
  listeners: Set<(table: string) => void>
}

const entries = new Map<string, Entry>()
/** Canais ligados agora. */
const subscribed = ref<Record<string, boolean>>({})

function setSubscribed(topic: string, value: boolean) {
  if (!!subscribed.value[topic] === value) return
  subscribed.value = { ...subscribed.value, [topic]: value }
}

/**
 * Ouve os avisos de um canal, só das tabelas dadas. Retorna a função que para
 * de ouvir. Sem o Supabase configurado, não faz nada (a busca periódica segue
 * sozinha).
 */
export function listenLive<T extends string>(topic: string, tables: readonly T[], listener: (table: T) => void): () => void {
  const sb = useSupabase()
  if (!sb) return () => {}
  let entry = entries.get(topic)
  if (!entry) {
    const channel = sb.channel(topic, { config: { private: false } })
    const listeners = new Set<(table: string) => void>()
    channel.on('broadcast', { event: LIVE_EVENT }, ({ payload }) => {
      const table = (payload && typeof payload === 'object' ? (payload as { table?: unknown }).table : undefined)
      if (typeof table === 'string') for (const l of [...listeners]) l(table)
    })
    // O cliente reconecta sozinho quando a internet volta; o estado acompanha.
    channel.subscribe((status) => {
      if (entries.get(topic)?.channel === channel) setSubscribed(topic, status === 'SUBSCRIBED')
    })
    entry = { channel, listeners }
    entries.set(topic, entry)
  }
  const own = (table: string) => {
    const known = liveTableIn({ table }, tables)
    if (known) listener(known)
  }
  entry.listeners.add(own)
  const current = entry
  return () => {
    current.listeners.delete(own)
    if (current.listeners.size || entries.get(topic) !== current) return
    entries.delete(topic)
    setSubscribed(topic, false)
    void sb.removeChannel(current.channel)
  }
}

/** O canal está ligado (os avisos estão chegando). */
export function isLiveTopic(topic: string): boolean {
  return !!subscribed.value[topic]
}
