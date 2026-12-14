import { describe, expect, it } from 'vitest'
import { newId, seededRng, shuffle } from '../evento/random'

describe('sorteio', () => {
  it('a mesma semente dá a mesma sequência', () => {
    const a = seededRng(42)
    const b = seededRng(42)
    const seqA = Array.from({ length: 5 }, a)
    expect(Array.from({ length: 5 }, b)).toEqual(seqA)
    for (const n of seqA) expect(n >= 0 && n < 1).toBe(true)
  })

  it('embaralha sem perder nem repetir itens e sem mexer na lista original', () => {
    const lista = [1, 2, 3, 4, 5, 6]
    const out = shuffle(lista, seededRng(1))
    expect([...out].sort()).toEqual(lista)
    expect(lista).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('ids diferentes', () => {
    expect(newId()).not.toBe(newId())
  })
})
