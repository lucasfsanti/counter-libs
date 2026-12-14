import { describe, expect, it } from 'vitest'
import { DEFAULT_FOCUS, focusFromFaces, layoutArts, placeArt } from '../arte/focus'

describe('focusFromFaces', () => {
  it('escolhe o rosto mais confiável/maior e mira nos olhos', () => {
    const f = focusFromFaces([
      { x: 100, y: 100, width: 40, height: 40, score: 0.94 },
      { x: 300, y: 200, width: 30, height: 70, score: 0.26 },
    ], 600, 400)
    expect(f).toEqual({ fx: 120 / 600, fy: (100 + 18) / 400, source: 'face' })
  })

  it('ignora detecções fracas', () => {
    expect(focusFromFaces([{ x: 1, y: 1, width: 10, height: 10, score: 0.1 }], 600, 400)).toBeUndefined()
  })
})

describe('layout da arte', () => {
  const art = { iw: 626, ih: 457, focus: DEFAULT_FOCUS }

  it('a imagem sempre cobre a região', () => {
    for (const fx of [0, 0.2, 0.5, 0.9, 1]) {
      const img = placeArt({ ...art, focus: { fx, fy: 0.3, source: 'face' } }, 800, 72, 600)
      expect(img.left).toBeLessThanOrEqual(0)
      expect(img.top).toBeLessThanOrEqual(0)
      expect(img.left + img.width).toBeGreaterThanOrEqual(800 - 1e-6)
      expect(img.top + img.height).toBeGreaterThanOrEqual(72 - 1e-6)
    }
  })

  it('leva o foco para o meio da faixa visível quando há espaço', () => {
    const img = placeArt({ ...art, focus: { fx: 0.6, fy: 0.4, source: 'face' } }, 400, 64, 300)
    expect(img.left + 0.6 * img.width).toBeCloseTo(300, 0)
  })

  it('uma arte cobre tudo; duas dividem no meio com transição', () => {
    expect(layoutArts([art], 800, 72, 200).regions).toEqual([expect.objectContaining({ left: 0, width: 800 })])
    const duo = layoutArts([art, art], 800, 72, 200)
    expect(duo.blend).toBe(160)
    expect(duo.regions.map(r => [r.left, r.width])).toEqual([[0, 480], [320, 480]])
  })
})
