import { describe, expect, it } from 'vitest'
import { collectTags, describeTags, matchesTags, normalizeTag, normalizeTags, pickTags, TAG_PAGE_SIZE, tagKey, withTagsPhrase } from '../evento/tags'

describe('tags do torneio', () => {
  it('limpa espaços e corta em 30 letras, mantendo a grafia', () => {
    expect(normalizeTag('  cedh ')).toBe('cedh')
    expect(normalizeTag('Bracket   3')).toBe('Bracket 3')
    expect(normalizeTag('Liga  de  Verão')).toBe('Liga de Verão')
    expect(normalizeTag('x'.repeat(40))).toHaveLength(30)
  })

  it('tira repetidas (maiúsculas e acentos), vazias e passa de 8', () => {
    expect(normalizeTags(['cEDH', 'CEDH', '', '  ', 'Liga Verão', 'liga verao'])).toEqual(['cEDH', 'Liga Verão'])
    expect(normalizeTags(Array.from({ length: 12 }, (_, i) => `t${i}`))).toHaveLength(8)
    expect(normalizeTags(undefined)).toEqual([])
  })

  it('filtro com qualquer uma ou todas as tags, sem diferenciar maiúsculas', () => {
    const any = (...tags: string[]) => ({ tags, all: false })
    const all = (...tags: string[]) => ({ tags, all: true })
    expect(matchesTags(['cEDH', 'Liga Mensal'], any('cedh'))).toBe(true)
    expect(matchesTags(['cEDH', 'Liga Mensal'], any('Bracket 3', 'liga mensal'))).toBe(true)
    expect(matchesTags(['cEDH'], any('Bracket 3', '500'))).toBe(false)
    expect(matchesTags(['cEDH', 'Liga Mensal'], all('CEDH', 'Liga Mensal'))).toBe(true)
    expect(matchesTags(['cEDH'], all('cEDH', 'Liga Mensal'))).toBe(false)
    expect(matchesTags(undefined, any('cEDH'))).toBe(false)
    expect(matchesTags(undefined, all())).toBe(true)
    expect(matchesTags(['x'], any())).toBe(true)
  })

  it('descreve o filtro', () => {
    expect(describeTags({ tags: ['cEDH'], all: false })).toBe('cEDH')
    expect(describeTags({ tags: ['cEDH', 'Bracket 3'], all: false })).toBe('cEDH ou Bracket 3')
    expect(describeTags({ tags: ['cEDH', '500', 'Liga Mensal'], all: true })).toBe('cEDH, 500 e Liga Mensal')
    expect(withTagsPhrase({ tags: ['cEDH'], all: false })).toBe('com a tag “cEDH”')
    expect(withTagsPhrase({ tags: ['cEDH', '500'], all: true })).toBe('com as tags “cEDH” e “500”')
  })

  it('junta as tags na ordem do catálogo (chave), valendo a primeira grafia', () => {
    expect(collectTags([['cEDH', 'Liga', 'Bracket 3'], ['cedh'], null, ['Bracket 1', 'Amistoso', '500']]))
      .toEqual(['500', 'Amistoso', 'Bracket 1', 'Bracket 3', 'cEDH', 'Liga'])
  })

  it('o catálogo não tem o limite de 8 tags do torneio', () => {
    const many = Array.from({ length: 12 }, (_, i) => `Tag ${String(i).padStart(2, '0')}`)
    expect(collectTags([many])).toEqual(many)
  })

})

describe('seletor de tags em páginas', () => {
  const many = Array.from({ length: 60 }, (_, i) => `Liga ${String(i).padStart(2, '0')}`)
  const keys = (tags: string[]) => tags.map(tagKey)

  it('sem banco: 25 por vez, em ordem', () => {
    const page1 = pickTags({ local: many, cloud: [], cloudDone: true, search: '', limit: TAG_PAGE_SIZE })
    expect(page1.items).toEqual(many.slice(0, 25))
    expect(page1.hasMore).toBe(true)
    const last = pickTags({ local: many, cloud: [], cloudDone: true, search: '', limit: 75 })
    expect(last.items).toHaveLength(60)
    expect(last.hasMore).toBe(false)
  })

  it('tag do navegador só entra quando o banco chegou na posição dela', () => {
    const cloud = many.slice(0, 25)
    const src = { local: ['Amistoso', 'Zebra'], cloud, cloudCursor: tagKey(cloud[24]!), cloudDone: false, search: '', limit: 25 }
    const r = pickTags(src)
    expect(r.items[0]).toBe('Amistoso')
    expect(r.items).not.toContain('Zebra')
    expect(keys(r.items)).toEqual([...keys(r.items)].sort())
    expect(r.needsCloud).toBe(false)
    expect(pickTags({ ...src, limit: 50 }).needsCloud).toBe(true)
    expect(pickTags({ ...src, cloudDone: true, limit: 75 }).items.at(-1)).toBe('Zebra')
  })

  it('antes da primeira página do banco, nada (a não ser sem banco)', () => {
    const r = pickTags({ local: ['Pauper'], cloud: [], cloudDone: false, search: '', limit: 25 })
    expect(r.items).toEqual([])
    expect(r.needsCloud).toBe(true)
  })

  it('vale a grafia do banco', () => {
    const r = pickTags({ local: ['cedh'], cloud: ['cEDH'], cloudCursor: 'cedh', cloudDone: true, search: '', limit: 25 })
    expect(r.items).toEqual(['cEDH'])
  })

  it('a busca filtra, sem acento e sem caixa', () => {
    const r = pickTags({ local: ['Liga de Verão', 'Pauper'], cloud: [], cloudDone: true, search: 'VERAO', limit: 25 })
    expect(r.items).toEqual(['Liga de Verão'])
    const b = pickTags({ local: [], cloud: ['Bracket 1', 'Bracket 2', 'cEDH'], cloudDone: true, search: 'bracket', limit: 25 })
    expect(b.items).toEqual(['Bracket 1', 'Bracket 2'])
  })
})
