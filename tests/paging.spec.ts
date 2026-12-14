import { describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import { usePaged } from '../app/composables/usePaged'
import { useShowMore } from '../app/composables/useShowMore'
import { fetchAllPages } from '../app/utils/fetchAllPages'

describe('fetchAllPages', () => {
  const fake = (total: number, calls: [number, number][] = []) => (from: number, to: number) => {
    calls.push([from, to])
    const data = Array.from({ length: Math.max(0, Math.min(to, total - 1) - from + 1) }, (_, i) => from + i)
    return Promise.resolve({ data, error: null, count: total })
  }

  it('busca a primeira página e o resto em paralelo, na ordem', async () => {
    const calls: [number, number][] = []
    const rows = await fetchAllPages(fake(25, calls), 10)
    expect(rows).toEqual(Array.from({ length: 25 }, (_, i) => i))
    expect(calls).toEqual([[0, 9], [10, 19], [20, 29]])
  })

  it('uma página só quando tudo cabe', async () => {
    const calls: [number, number][] = []
    expect(await fetchAllPages(fake(7, calls), 10)).toHaveLength(7)
    expect(calls).toEqual([[0, 9]])
  })

  it('repassa o erro do Supabase', async () => {
    await expect(fetchAllPages(() => Promise.resolve({ data: null, error: { message: 'falhou' } }), 10)).rejects.toThrow('falhou')
  })
})

describe('usePaged', () => {
  it('fatia a lista e volta para a primeira página quando ela muda', async () => {
    const list = ref(Array.from({ length: 45 }, (_, i) => i))
    const { page, pageItems, total } = usePaged(list, 20)
    expect(total.value).toBe(45)
    expect(pageItems.value).toHaveLength(20)
    page.value = 3
    expect(pageItems.value).toEqual([40, 41, 42, 43, 44])
    list.value = list.value.filter(n => n % 2 === 0)
    await nextTick()
    expect(page.value).toBe(1)
    expect(pageItems.value[0]).toBe(0)
  })
})

describe('useShowMore', () => {
  it('acrescenta de `step` em `step` e volta ao início quando a lista muda', async () => {
    const list = ref(Array.from({ length: 70 }, (_, i) => i))
    const { visible, remaining, more, reset } = useShowMore(list, 30)
    expect(visible.value).toHaveLength(30)
    more()
    expect(visible.value).toHaveLength(60)
    expect(remaining.value).toBe(10)
    more()
    expect(visible.value).toHaveLength(70)
    expect(remaining.value).toBe(0)
    reset()
    expect(visible.value).toHaveLength(30)
    more()
    list.value = list.value.slice(0, 50)
    await nextTick()
    expect(visible.value).toHaveLength(30)
  })
})
