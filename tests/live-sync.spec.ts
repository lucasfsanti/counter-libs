import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { coalesce, liveTableIn, pollDue, pollInterval, POLL_FALLBACK_MS, POLL_LIVE_MS } from '../nuvem/liveSync'

describe('aviso ao vivo', () => {
  it('aceita só as tabelas que o app conhece (o canal é público)', () => {
    const tabelas = ['tournaments', 'registrations'] as const
    expect(liveTableIn({ table: 'registrations' }, tabelas)).toBe('registrations')
    expect(liveTableIn({ table: 'players' }, tabelas)).toBeUndefined()
    expect(liveTableIn({}, tabelas)).toBeUndefined()
    expect(liveTableIn(null, tabelas)).toBeUndefined()
    expect(liveTableIn('tournaments', tabelas)).toBeUndefined()
  })
})

describe('busca periódica', () => {
  it('10 s sem o aviso ao vivo e 60 s com ele', () => {
    expect(pollInterval(false)).toBe(10_000)
    expect(pollInterval(true)).toBe(60_000)
  })

  it('só busca depois do intervalo', () => {
    expect(pollDue(0, POLL_FALLBACK_MS - 1, false)).toBe(false)
    expect(pollDue(0, POLL_FALLBACK_MS, false)).toBe(true)
    expect(pollDue(0, POLL_FALLBACK_MS, true)).toBe(false)
    expect(pollDue(0, POLL_LIVE_MS, true)).toBe(true)
  })
})

describe('avisos em rajada', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('viram uma busca só, com todas as tabelas', () => {
    const calls: string[][] = []
    const burst = coalesce<string>(tables => calls.push([...tables].sort()), 400)
    burst.push('result_reports')
    burst.push('result_reports')
    vi.advanceTimersByTime(200)
    burst.push('tournaments')
    expect(calls).toEqual([])
    vi.advanceTimersByTime(200)
    expect(calls).toEqual([['result_reports', 'tournaments']])
    burst.push('registrations')
    vi.advanceTimersByTime(400)
    expect(calls).toEqual([['result_reports', 'tournaments'], ['registrations']])
  })

  it('cancelar descarta o que estava esperando', () => {
    const run = vi.fn()
    const burst = coalesce(run, 400)
    burst.push('tournaments')
    burst.cancel()
    vi.advanceTimersByTime(1000)
    expect(run).not.toHaveBeenCalled()
    burst.push('registrations')
    vi.advanceTimersByTime(400)
    expect(run).toHaveBeenCalledTimes(1)
  })
})
