import { describe, expect, it } from 'vitest'
import { applyRegistrations, type OnlineRegistrationBase, type RegisteredEntrant } from '../evento/registrations'

// Exemplo de outro jogo: o campo do jogo é o nome do deck.
interface Entrant extends RegisteredEntrant { deck?: string }
interface Reg extends OnlineRegistrationBase { deck?: string }

const reg = (n: number, extra: Partial<Reg> = {}): Reg => ({
  playerId: `conta-${n}`,
  name: `Jogador ${n}`,
  email: `j${n}@x.com`,
  deck: `Deck ${n}`,
  updatedAt: '2026-12-01T10:00:00Z',
  ...extra,
})

function event(entrants: Entrant[] = [], status: 'open' | 'running' | 'top' = 'open', played: string[] = []) {
  let next = entrants.length
  const state = { entrants }
  const apply = (regs: Reg[]) => {
    const result = applyRegistrations<Entrant, Reg>({
      entrants: state.entrants,
      acceptsNew: status !== 'top',
      open: status === 'open',
      hasPlayed: id => played.includes(id),
      add: (r) => {
        if (state.entrants.some(p => p.playerId === r.playerId)) return undefined
        const p: Entrant = { id: `p${++next}`, name: r.name, email: r.email, deck: r.deck, source: 'online', playerId: r.playerId, registrationUpdatedAt: r.updatedAt }
        state.entrants.push(p)
        return p
      },
      fieldsOf: r => ({ deck: r.deck?.trim() || undefined }),
    }, regs)
    state.entrants = result.entrants
    return result.changes
  }
  return { state, apply }
}

describe('inscrições online (genérico)', () => {
  it('adiciona e é idempotente', () => {
    const e = event()
    expect(e.apply([reg(1), reg(2)]).added.map(p => p.name)).toEqual(['Jogador 1', 'Jogador 2'])
    expect(e.apply([reg(1), reg(2)])).toEqual({ added: [], updated: [], removed: [], skipped: [] })
    expect(e.state.entrants).toHaveLength(2)
  })

  it('liga ao inscrito manual de mesmo e-mail (sem diferenciar maiúsculas e espaços)', () => {
    const e = event([{ id: 'm', name: 'J. Um', email: 'J1@x.com ', source: 'manual' }])
    const changes = e.apply([reg(1)])
    expect(changes.added).toEqual([])
    expect(e.state.entrants[0]).toMatchObject({ id: 'm', name: 'Jogador 1', playerId: 'conta-1', source: 'manual', deck: 'Deck 1' })
  })

  it('campos do jogo só mudam quando a inscrição muda; nome sempre', () => {
    const e = event()
    e.apply([reg(1)])
    e.state.entrants[0]!.deck = 'corrigido'
    e.apply([reg(1, { name: 'Novo' })])
    expect(e.state.entrants[0]).toMatchObject({ name: 'Novo', deck: 'corrigido' })
    e.apply([reg(1, { name: 'Novo', deck: undefined, updatedAt: '2026-12-01T11:00:00Z' })])
    expect(e.state.entrants[0]!.deck).toBeUndefined()
    expect(e.state.entrants[0]!.registrationUpdatedAt).toBe('2026-12-01T11:00:00Z')
  })

  it('quem cancelou sai só com as inscrições abertas e se não jogou', () => {
    const e = event([{ id: 'm', name: 'Manual', source: 'manual' }])
    e.apply([reg(1), reg(2)])
    expect(e.apply([reg(1)]).removed.map(p => p.name)).toEqual(['Jogador 2'])
    expect(e.state.entrants.map(p => p.name)).toEqual(['Manual', 'Jogador 1'])

    const running = event([], 'running', ['p1'])
    running.apply([reg(1)])
    expect(running.apply([]).removed).toEqual([])
  })

  it('fechado para novos: pula a inscrição, mas atualiza quem já está', () => {
    const e = event([{ id: 'a', name: 'X', playerId: 'conta-1', source: 'online' }], 'top')
    const changes = e.apply([reg(1), reg(2)])
    expect(changes.updated.map(p => p.id)).toEqual(['a'])
    expect(changes.skipped.map(r => r.playerId)).toEqual(['conta-2'])
  })

  it('inscrição que o app recusa vai para skipped', () => {
    const e = event()
    const changes = e.apply([reg(1), reg(1, { email: 'outro@x.com' })])
    expect(changes.added).toHaveLength(1)
  })
})
