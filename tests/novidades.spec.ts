import { describe, expect, it } from 'vitest'
import { juntarLidas, lerLidas, type Novidade, novidadesNaoLidas } from '../evento/novidades'

const aviso = (id: string): Novidade => ({ id, itens: [{ titulo: 'Item', texto: 'texto' }] })
const lista = [aviso('2026-12-12'), aviso('2026-12-20'), aviso('2026-12-15'), aviso('2026-12-20-b')]

describe('avisos de novidades', () => {
  it('sem nada lido, todos os avisos, do mais recente para o mais antigo', () => {
    expect(novidadesNaoLidas(lista, []).map(n => n.id)).toEqual(['2026-12-20-b', '2026-12-20', '2026-12-15', '2026-12-12'])
  })

  it('aviso novo aparece junto dos antigos ainda não lidos', () => {
    // Leu o de 15/12, mas não o de 12/12; saíram os de 20/12.
    expect(novidadesNaoLidas(lista, ['2026-12-15']).map(n => n.id)).toEqual(['2026-12-20-b', '2026-12-20', '2026-12-12'])
  })

  it('nada a mostrar quando todos foram lidos', () => {
    expect(novidadesNaoLidas(lista, lista.map(n => n.id))).toEqual([])
  })

  it('lido de um organizador não vale para outro: cada um tem a sua lista', () => {
    const ana = ['2026-12-12', '2026-12-15', '2026-12-20', '2026-12-20-b']
    const bruno: string[] = []
    expect(novidadesNaoLidas(lista, ana)).toEqual([])
    expect(novidadesNaoLidas(lista, bruno)).toHaveLength(4)
  })

  it('junta o lido no navegador com o da conta e diz o que falta subir', () => {
    expect(juntarLidas(['b', 'c'], ['a', 'b'])).toEqual({ lidas: ['a', 'b', 'c'], aEnviar: ['c'] })
    expect(juntarLidas([], ['a'])).toEqual({ lidas: ['a'], aEnviar: [] })
  })

  it('lê a lista guardada no navegador sem quebrar com valor estranho', () => {
    expect(lerLidas(null)).toEqual([])
    expect(lerLidas('["a", 2, "b"]')).toEqual(['a', 'b'])
    expect(lerLidas('{"a":1}')).toEqual([])
    expect(lerLidas('não é json')).toEqual([])
  })

})
