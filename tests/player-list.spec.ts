import { describe, expect, it } from 'vitest'
import { parsePlayerList } from '../evento/playerList'

const deck = { deck: ['deck', 'baralho'] }

describe('lista de jogadores', () => {
  it('CSV com cabeçalho em português e ;', () => {
    const list = parsePlayerList('Nome;E-mail;Baralho\nAna Souza;ana@x.com;Pikachu\n"Silva, Bia";bia@x.com;', deck)
    expect(list).toEqual([
      { name: 'Ana Souza', email: 'ana@x.com', extra: { deck: 'Pikachu' } },
      { name: 'Silva, Bia', email: 'bia@x.com', extra: {} },
    ])
  })

  it('First Name / Last Name e e-mail achado em qualquer coluna', () => {
    expect(parsePlayerList('First Name,Last Name,Notes\nAna,Souza,ana@x.com')).toEqual([
      { name: 'Ana Souza', email: 'ana@x.com', extra: {} },
    ])
  })

  it('sem cabeçalho: nome, e-mail e as colunas do jogo na ordem', () => {
    expect(parsePlayerList('Ana,ana@x.com,Pikachu', deck)).toEqual([{ name: 'Ana', email: 'ana@x.com', extra: { deck: 'Pikachu' } }])
  })

  it('uma pessoa por linha, com BOM, "Nome <email>" e só e-mail', () => {
    expect(parsePlayerList('\uFEFFAna Souza\nBia <bia@x.com>\n\ncaio@x.com\n')).toEqual([
      { name: 'Ana Souza', email: undefined, extra: {} },
      { name: 'Bia', email: 'bia@x.com', extra: {} },
      { name: 'caio', email: 'caio@x.com', extra: {} },
    ])
  })

  it('aspas duplas escapadas e TSV', () => {
    expect(parsePlayerList('nome\temail\n"Ana ""A"" Souza"\tana@x.com')[0]!.name).toBe('Ana "A" Souza')
  })

  it('texto vazio', () => {
    expect(parsePlayerList('  \n ')).toEqual([])
  })
})
