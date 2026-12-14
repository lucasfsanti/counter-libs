/**
 * Atualização ao vivo (Supabase Realtime, canal Broadcast).
 *
 * O banco avisa, num canal por registro (ex.: `torneio:<id>`), que algo mudou.
 * O aviso não traz dados, só a tabela: quem recebe busca de novo pelos caminhos
 * de sempre, que respeitam a RLS. Cada app diz o nome do canal e as tabelas que
 * conhece.
 *
 * A busca periódica continua como rede de segurança: rápida enquanto o aviso
 * ao vivo não está ligado (sem a migração, sem internet, canal recusado) e
 * espaçada quando está.
 */

/** Nome do evento enviado pelo banco. */
export const LIVE_EVENT = 'mudou'

/** Busca periódica sem o aviso ao vivo. */
export const POLL_FALLBACK_MS = 10_000
/** Busca periódica com o aviso ao vivo ligado (só para o caso de algum aviso se perder). */
export const POLL_LIVE_MS = 60_000
/** Avisos que chegam juntos (ex.: vários lançamentos apagados de uma vez) viram uma busca só. */
export const COALESCE_MS = 400

/** A tabela citada no aviso, se for uma das conhecidas (o canal é público: o resto é ignorado). */
export function liveTableIn<T extends string>(payload: unknown, tables: readonly T[]): T | undefined {
  const table = payload && typeof payload === 'object' ? (payload as { table?: unknown }).table : undefined
  return tables.find(t => t === table)
}

/** Intervalo da busca periódica. */
export function pollInterval(live: boolean): number {
  return live ? POLL_LIVE_MS : POLL_FALLBACK_MS
}

/** Já passou o tempo da próxima busca periódica. */
export function pollDue(lastAt: number, now: number, live: boolean): boolean {
  return now - lastAt >= pollInterval(live)
}

/**
 * Junta avisos em rajada: `push` guarda o item (ex.: a tabela) e, `waitMs`
 * depois do primeiro aviso, chama `run` uma vez com todos os que chegaram.
 */
export function coalesce<T>(run: (items: Set<T>) => void, waitMs = COALESCE_MS) {
  let items = new Set<T>()
  let timer: ReturnType<typeof setTimeout> | undefined
  return {
    push(item: T) {
      items.add(item)
      if (timer) return
      timer = setTimeout(() => {
        const batch = items
        items = new Set()
        timer = undefined
        run(batch)
      }, waitMs)
    },
    cancel() {
      clearTimeout(timer)
      timer = undefined
      items = new Set()
    },
  }
}
