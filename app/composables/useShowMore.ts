import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

/**
 * "Mostrar mais" para uma lista já carregada: começa com `step` itens e cada
 * clique acrescenta mais `step`. Volta ao início quando a lista muda de tamanho.
 */
export function useShowMore<T>(items: MaybeRefOrGetter<T[]>, step = 30) {
  const shown = ref(step)
  const total = computed(() => toValue(items).length)
  watch(total, () => { shown.value = step })
  const visible = computed(() => toValue(items).slice(0, shown.value))
  const remaining = computed(() => Math.max(0, total.value - shown.value))
  const more = () => { shown.value += step }
  const reset = () => { shown.value = step }
  return { visible, total, remaining, step, more, reset }
}
