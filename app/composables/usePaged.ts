import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

/**
 * Paginação de uma lista já carregada. Volta para a primeira página quando a
 * lista muda de tamanho (ex.: busca) e nunca fica além da última página.
 */
export function usePaged<T>(items: MaybeRefOrGetter<T[]>, pageSize = 20) {
  const page = ref(1)
  const total = computed(() => toValue(items).length)
  const pages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))
  watch(total, () => { page.value = 1 })
  watch(pages, (n) => { if (page.value > n) page.value = n })
  const pageItems = computed(() => toValue(items).slice((page.value - 1) * pageSize, page.value * pageSize))
  return { page, pageItems, total, pageSize }
}
