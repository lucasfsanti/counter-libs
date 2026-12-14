/** O Supabase devolve no máximo 1000 linhas por consulta. */
export const SUPABASE_PAGE = 1000

interface PageResult<T> {
  data: T[] | null
  error: { message: string } | null
  count?: number | null
}

/**
 * Busca todas as linhas de uma consulta do Supabase, de 1000 em 1000. A
 * primeira página traz o total (a consulta deve pedir `{ count: 'exact' }`)
 * e as demais são buscadas em paralelo.
 *
 *   fetchAllPages((from, to) => sb.from('x').select('*', { count: 'exact' }).order('id').range(from, to))
 */
export async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
  size = SUPABASE_PAGE,
): Promise<T[]> {
  const first = await page(0, size - 1)
  if (first.error) throw new Error(first.error.message)
  const rows = first.data ?? []
  const total = first.count ?? rows.length
  if (rows.length >= total || rows.length < size) return rows

  const rest = await Promise.all(
    Array.from({ length: Math.ceil(total / size) - 1 }, (_, i) => page((i + 1) * size, (i + 2) * size - 1)),
  )
  for (const r of rest) {
    if (r.error) throw new Error(r.error.message)
    rows.push(...(r.data ?? []))
  }
  return rows
}
