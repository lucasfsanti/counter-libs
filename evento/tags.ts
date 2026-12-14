/**
 * Tags do torneio: separam estatísticas e filtram
 * torneios, resultados e mesas (ex.: só cEDH, só Bracket 3).
 *
 * São livres; as já existentes (as padrão e as já usadas) vêm do catálogo
 * no banco (`tournament_tags`), não do app. Comparações não diferenciam
 * maiúsculas e acentos, para "cEDH" e "cedh" não virarem duas tags.
 * Ficam em `settings.tags` e vão junto no documento público do torneio
 * (`tournaments.data`), onde o banco as lê para as estatísticas por tag.
 */

export const MAX_TAGS = 8
export const MAX_TAG_LENGTH = 30

/** Chave de comparação: sem diferença de maiúsculas, acentos e espaços repetidos. */
export function tagKey(tag: string): string {
  return tag.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Tag limpa: sem espaços sobrando, no máximo 30 letras. */
export function normalizeTag(tag: string): string {
  return tag.trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH).trim()
}

/** Ordem das tags: a da chave, letra a letra — a mesma do catálogo no banco (collation "C"). */
export function compareTags(a: string, b: string): number {
  const ka = tagKey(a)
  const kb = tagKey(b)
  return ka < kb ? -1 : ka > kb ? 1 : 0
}

/** Tags limpas, sem repetidas e sem vazias, até 8. */
export function normalizeTags(tags: readonly string[] | undefined): string[] {
  const out: string[] = []
  for (const raw of tags ?? []) {
    if (typeof raw !== 'string') continue
    const tag = normalizeTag(raw)
    if (tag && !out.some(t => tagKey(t) === tagKey(tag))) out.push(tag)
    if (out.length === MAX_TAGS) break
  }
  return out
}

/** Tags de várias listas, sem repetidas, na ordem do catálogo. */
export function collectTags(lists: Iterable<readonly string[] | null | undefined>): string[] {
  const byKey = new Map<string, string>()
  for (const list of lists) {
    // Sem o limite de 8 de `normalizeTags`: esse é por torneio, não para o catálogo.
    for (const raw of list ?? []) {
      const tag = typeof raw === 'string' ? normalizeTag(raw) : ''
      if (tag && !byKey.has(tagKey(tag))) byKey.set(tagKey(tag), tag)
    }
  }
  return [...byKey.values()].sort(compareTags)
}

/** Itens por página do seletor de tags. */
export const TAG_PAGE_SIZE = 25

export interface TagPickerSource {
  /** Tags guardadas no navegador (todas, já disponíveis). */
  local: readonly string[]
  /** Tags do banco já carregadas, em ordem de chave, só as que batem com a busca. */
  cloud: readonly string[]
  /** Chave da última tag do banco carregada (nenhuma ainda: `undefined`). */
  cloudCursor?: string
  /** O banco não tem mais tags (ou não há banco). */
  cloudDone: boolean
  search: string
  /** Quantos itens mostrar (páginas carregadas × 25). */
  limit: number
}

/**
 * Lista do seletor de tags: as do navegador e as do banco que batem com a
 * busca, em ordem de chave. Uma tag do navegador só entra depois que o banco
 * carregou até a posição dela: a lista só cresce no fim, sem itens surgindo
 * no meio enquanto se rola.
 */
export function pickTags(src: TagPickerSource): { items: string[]; hasMore: boolean; needsCloud: boolean } {
  const q = tagKey(src.search)
  // Grafia do banco primeiro: "cEDH" do catálogo vale mais que um "cedh" do navegador.
  const all = collectTags([src.cloud, src.local])
    .filter(t => !q || tagKey(t).includes(q))
    .filter(t => src.cloudDone || (src.cloudCursor !== undefined && tagKey(t) <= src.cloudCursor))
  return {
    items: all.slice(0, src.limit),
    hasMore: all.length > src.limit || !src.cloudDone,
    needsCloud: !src.cloudDone && all.length < src.limit,
  }
}

/** Filtro por tags: as escolhidas e se o torneio precisa ter todas (`all`) ou qualquer uma. */
export interface TagFilterValue {
  tags: readonly string[]
  all: boolean
}

/** O torneio passa no filtro? Sem tags escolhidas, todos passam. */
export function matchesTags(tournamentTags: readonly string[] | null | undefined, filter: TagFilterValue): boolean {
  if (!filter.tags.length) return true
  const have = new Set((tournamentTags ?? []).map(tagKey))
  const wanted = filter.tags.map(tagKey)
  return filter.all ? wanted.every(k => have.has(k)) : wanted.some(k => have.has(k))
}

/** As tags escolhidas em texto: "cEDH", "cEDH ou Bracket 3", "cEDH, 500 e Liga Mensal". */
export function describeTags(filter: TagFilterValue, quote = false): string {
  const names = filter.tags.map(t => (quote ? `“${t}”` : t))
  if (names.length < 2) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} ${filter.all ? 'e' : 'ou'} ${names.at(-1)}`
}

/** "com a tag “cEDH”" / "com as tags “cEDH” ou “500”", para frases como "Nenhum torneio …". */
export function withTagsPhrase(filter: TagFilterValue): string {
  return `com ${filter.tags.length === 1 ? 'a tag' : 'as tags'} ${describeTags(filter, true)}`
}
