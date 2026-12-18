import { describe, expect, it } from 'vitest'
import { compareEventRows, eventCardLinks, mergeEventRows, type EventRowBase } from '../evento/eventList'

interface Row extends EventRowBase { name: string }
const row = (id: string, date: string | null, created = '2026-01-01T00:00:00Z', name = id): Row => ({ id, date, created_at: created, name })

describe('lista de Eventos', () => {
  const local = [{ key: 'b', title: 'B local' }, { key: 'c', title: 'C local' }]
  const opts = (pending: string[] = []) => ({
    id: (l: typeof local[number]) => l.key,
    toRow: (l: typeof local[number]) => row(l.key, '2026-12-10', '2026-12-10T00:00:00Z', l.title),
    isPending: (id: string) => pending.includes(id),
  })

  it('junta os só deste navegador e usa a cópia local só se tem mudanças', () => {
    const cloud = [row('a', '2026-12-01'), row('b', '2026-12-05', undefined, 'B site')]
    expect(mergeEventRows(cloud, local, opts()).map(r => r.name)).toEqual(['c', 'b', 'a'].map(id => ({ a: 'a', b: 'B site', c: 'C local' })[id]))
    expect(mergeEventRows(cloud, local, opts(['b'])).find(r => r.id === 'b')!.name).toBe('B local')
  })

  it('ordem: data mais recente, sem data no fim, empate pelo criado por último', () => {
    const rows = [row('sem', null), row('velho', '2026-01-01'), row('novo1', '2026-12-01', '2026-11-01T00:00:00Z'), row('novo2', '2026-12-01', '2026-11-02T00:00:00Z')]
    expect([...rows].sort(compareEventRows).map(r => r.id)).toEqual(['novo2', 'novo1', 'velho', 'sem'])
  })

  it('links do cartão', () => {
    expect(eventCardLinks('x', { onSite: true, organizer: false })).toEqual({ open: '/eventos/x', manage: undefined })
    expect(eventCardLinks('x', { onSite: true, organizer: true })).toEqual({ open: '/eventos/x', manage: '/torneio/x' })
    expect(eventCardLinks('x', { onSite: false, organizer: true })).toEqual({ open: '/torneio/x' })
    expect(eventCardLinks('x', { onSite: true, organizer: true }, { public: '/e/', manage: '/admin/' })).toEqual({ open: '/e/x', manage: '/admin/x' })
  })
})
