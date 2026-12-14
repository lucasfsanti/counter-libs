import type { LocationQueryValue, RouteLocationRaw } from 'vue-router'
import { describeTags, matchesTags, normalizeTags, tagKey, withTagsPhrase, type TagFilterValue } from '../../evento/tags'

/** Parâmetros da URL: `tag` (uma ou mais vezes) e `modo=todas`; `tipo` é o nome antigo, de links já compartilhados. */
const PARAM = 'tag'
const MODE_PARAM = 'modo'
const ALL = 'todas'
const LEGACY_PARAM = 'tipo'

const texts = (value: LocationQueryValue | LocationQueryValue[] | undefined) =>
  (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string' && !!v.trim())

/**
 * Filtro por tags: as tags escolhidas e se o torneio precisa ter todas ou
 * qualquer uma delas. Fica na URL (`?tag=cEDH&tag=Bracket%203&modo=todas`)
 * para valer ao abrir um jogador ou comandante e ao voltar para os eventos.
 */
export function useTagFilter() {
  const route = useRoute()
  const router = useRouter()

  function update(next: { tags?: string[]; all?: boolean }) {
    const tags = next.tags ?? selected.value
    const all = next.all ?? matchAll.value
    void router.replace({
      query: {
        ...route.query,
        [LEGACY_PARAM]: undefined,
        [PARAM]: tags.length ? tags : undefined,
        [MODE_PARAM]: all && tags.length ? ALL : undefined,
      },
    })
  }

  /** Tags escolhidas (sem repetidas). */
  const selected = computed<string[]>({
    get: () => normalizeTags([...texts(route.query[PARAM]), ...texts(route.query[LEGACY_PARAM])]),
    set: tags => update({ tags: normalizeTags(tags) }),
  })
  /** O torneio precisa ter todas as tags escolhidas (senão, basta uma). */
  const matchAll = computed<boolean>({
    get: () => route.query[MODE_PARAM] === ALL,
    set: all => update({ all }),
  })

  const filter = computed<TagFilterValue>(() => ({ tags: selected.value, all: matchAll.value }))
  /** Há tags escolhidas. */
  const active = computed(() => selected.value.length > 0)
  /** "cEDH ou Bracket 3", para títulos. */
  const label = computed(() => describeTags(filter.value))
  /** "com as tags “cEDH” ou “Bracket 3”", para frases. */
  const phrase = computed(() => withTagsPhrase(filter.value))
  /** Chave para caches (`useAsyncData`): muda quando o filtro muda. */
  const cacheKey = computed(() => (active.value ? `${matchAll.value ? 'todas' : 'qualquer'}:${selected.value.map(tagKey).join('|')}` : ''))
  /** Argumentos das funções do banco por tags (`player_stats_for`, `commander_stats_for`, `commander_matchups`). */
  const rpcArgs = computed(() => ({ tags: selected.value, match_all: matchAll.value }))

  /** O torneio (pelas tags dele) passa no filtro? */
  const matches = (tournamentTags: readonly string[] | null | undefined) => matchesTags(tournamentTags, filter.value)
  const clear = () => update({ tags: [], all: false })

  /** Link que leva o filtro junto. */
  const withTag = (path: string, query: Record<string, string | undefined> = {}): RouteLocationRaw =>
    ({ path, query: { ...query, [PARAM]: active.value ? selected.value : undefined, [MODE_PARAM]: active.value && matchAll.value ? ALL : undefined } })

  return { selected, matchAll, active, label, phrase, cacheKey, rpcArgs, matches, clear, withTag }
}
