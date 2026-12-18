/**
 * Lista de Eventos: junta os torneios do histórico online com os deste
 * navegador e diz para onde cada cartão leva. Serve para qualquer jogo: a
 * linha é do app (com `id`, `date` e `created_at`).
 */

export interface EventRowBase {
  id: string
  /** Data do evento (AAAA-MM-DD), ou `null`. */
  date: string | null
  created_at: string | null
}

/** Ordem da lista: data mais recente primeiro (sem data no fim), depois o criado por último. */
export function compareEventRows(a: EventRowBase, b: EventRowBase): number {
  if (a.date !== b.date) {
    if (!a.date) return 1
    if (!b.date) return -1
    return a.date < b.date ? 1 : -1
  }
  return (b.created_at ?? '').localeCompare(a.created_at ?? '')
}

/**
 * Junta a lista do histórico online com os torneios deste navegador: os que
 * ainda não foram enviados entram na lista, e os que têm mudanças a enviar
 * aparecem como estão aqui (mais novos que os do site).
 */
export function mergeEventRows<R extends EventRowBase, L>(
  cloud: R[],
  local: L[],
  options: { id: (item: L) => string; toRow: (item: L) => R; isPending: (id: string) => boolean },
): R[] {
  const byId = new Map(cloud.map(row => [row.id, row]))
  for (const item of local) {
    const id = options.id(item)
    if (!byId.has(id) || options.isPending(id)) byId.set(id, options.toRow(item))
  }
  return [...byId.values()].sort(compareEventRows)
}

/**
 * Para onde leva o cartão de um torneio. Todo mundo, organizador também, abre
 * a página pública (`open`); o organizador tem ainda "Gerenciar" (`manage`).
 * Torneio que ainda não está no site (só neste navegador) não tem página
 * pública: o cartão abre a página de organizador.
 */
export function eventCardLinks(
  id: string,
  opts: { onSite: boolean; organizer: boolean },
  paths: { public: string; manage: string } = { public: '/eventos/', manage: '/torneio/' },
): { open: string; manage?: string } {
  if (!opts.onSite) return { open: `${paths.manage}${id}` }
  return { open: `${paths.public}${id}`, manage: opts.organizer ? `${paths.manage}${id}` : undefined }
}
