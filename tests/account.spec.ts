import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAccount } from '../nuvem/account'

type AuthCallback = (event: string, session: unknown) => void

function fakeClient(options: { organizer?: boolean | 'error'; signInError?: string; updateError?: string; signUpSession?: boolean } = {}) {
  let callback: AuthCallback | undefined
  const calls: string[] = []
  const client = {
    auth: {
      onAuthStateChange: (cb: AuthCallback) => { callback = cb },
      signInWithPassword: async ({ password }: { password: string }) => {
        calls.push(`signIn:${password}`)
        return { error: options.signInError ? { message: options.signInError } : null }
      },
      signUp: async (args: unknown) => {
        calls.push(`signUp:${JSON.stringify(args)}`)
        return { data: { session: options.signUpSession ? {} : null }, error: null }
      },
      signOut: async () => { calls.push('signOut') },
      updateUser: async () => ({ error: options.updateError ? { message: options.updateError } : null }),
    },
    rpc: async (name: string, args?: Record<string, unknown>) => {
      calls.push(`rpc:${name}`)
      if (name === 'is_organizer') return options.organizer === 'error' ? { data: null, error: { message: 'offline' } } : { data: options.organizer ?? false, error: null }
      if (name === 'ensure_profile') return { data: { id: 'p1', name: 'Ana' }, error: null }
      if (name === 'update_profile') return { data: { id: 'p1', name: args?.display_name }, error: null }
      return { data: null, error: { message: 'desconhecida' } }
    },
  }
  return { client: client as unknown as SupabaseClient, calls, emit: (event: string, session: unknown) => callback?.(event, session) }
}

function memoryStorage() {
  const data = new Map<string, string>()
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) }, removeItem: (k: string) => { data.delete(k) } }
}

const session = { user: { id: 'u1', email: 'ana@exemplo.com' } }

describe('conta', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('sem histórico online: desligada e pronta na hora', async () => {
    const account = createAccount({ client: () => null, roleKey: 'k' })
    account.start()
    expect(account.enabled.value).toBe(false)
    await account.whenReady()
    await expect(account.signIn('a', 'b')).rejects.toThrow('Histórico online não configurado.')
  })

  it('organizador confirmado: guarda o papel e chama onOrganizer', async () => {
    const fake = fakeClient({ organizer: true })
    const storage = memoryStorage()
    const onOrganizer = vi.fn()
    const account = createAccount({ client: () => fake.client, roleKey: 'app:organizer', storage: () => storage, onOrganizer })
    account.start()
    expect(account.enabled.value).toBe(true)
    const ready = account.whenReady()
    fake.emit('SIGNED_IN', session)
    await vi.advanceTimersByTimeAsync(0)
    await ready
    expect(account.isOrganizer.value).toBe(true)
    expect(account.profile.value).toEqual({ id: 'p1', name: 'Ana' })
    expect(storage.data.get('app:organizer')).toBe('u1')
    expect(onOrganizer).toHaveBeenCalledTimes(1)
  })

  it('sem internet: vale o último papel confirmado, sem chamar onOrganizer', async () => {
    const fake = fakeClient({ organizer: 'error' })
    const storage = memoryStorage()
    storage.setItem('app:organizer', 'u1')
    const onOrganizer = vi.fn()
    const account = createAccount({ client: () => fake.client, roleKey: 'app:organizer', storage: () => storage, onOrganizer })
    account.start()
    fake.emit('INITIAL_SESSION', session)
    await vi.advanceTimersByTimeAsync(0)
    expect(account.isOrganizer.value).toBe(true)
    expect(onOrganizer).not.toHaveBeenCalled()
  })

  it('jogador: não é organizador e esquece o papel antigo; sair limpa', async () => {
    const fake = fakeClient({ organizer: false })
    const storage = memoryStorage()
    storage.setItem('app:organizer', 'u1')
    const account = createAccount({ client: () => fake.client, roleKey: 'app:organizer', storage: () => storage })
    account.start()
    fake.emit('SIGNED_IN', session)
    await vi.advanceTimersByTimeAsync(0)
    expect(account.isOrganizer.value).toBe(false)
    expect(storage.data.has('app:organizer')).toBe(false)
    fake.emit('SIGNED_OUT', null)
    await vi.advanceTimersByTimeAsync(0)
    expect(account.profile.value).toBeNull()
    expect(account.ready.value).toBe(true)
  })

  it('renovação do token não confere o papel de novo', async () => {
    const fake = fakeClient({ organizer: true })
    const account = createAccount({ client: () => fake.client, roleKey: 'k', storage: () => memoryStorage() })
    account.start()
    fake.emit('TOKEN_REFRESHED', session)
    await vi.advanceTimersByTimeAsync(0)
    expect(fake.calls).toEqual([])
    expect(account.session.value).toEqual(session)
  })

  it('mensagens de erro do login em português', async () => {
    const wrong = createAccount({ client: () => fakeClient({ signInError: 'Invalid login credentials' }).client, roleKey: 'k' })
    await expect(wrong.signIn('a@b.c', 'x')).rejects.toThrow('E-mail ou senha incorretos.')
    const unconfirmed = createAccount({ client: () => fakeClient({ signInError: 'Email not confirmed' }).client, roleKey: 'k' })
    await expect(unconfirmed.signIn('a@b.c', 'x')).rejects.toThrow('Confirme seu e-mail')
  })

  it('criar conta: nome sem espaços nas pontas e link de volta do app', async () => {
    const fake = fakeClient({ signUpSession: false })
    const account = createAccount({ client: () => fake.client, roleKey: 'k', redirectTo: () => 'https://app/conta' })
    expect(await account.signUp('  Ana ', 'a@b.c', 'segredo')).toBe(false)
    expect(fake.calls[0]).toContain('"name":"Ana"')
    expect(fake.calls[0]).toContain('"emailRedirectTo":"https://app/conta"')
  })

  it('trocar a senha confere a atual antes', async () => {
    const fake = fakeClient({ organizer: false, updateError: 'New password should be different from the old password.' })
    const account = createAccount({ client: () => fake.client, roleKey: 'k', storage: () => memoryStorage() })
    await expect(account.changePassword('a', 'b')).rejects.toThrow('Entre na sua conta.')
    account.start()
    fake.emit('SIGNED_IN', session)
    await expect(account.changePassword('atual', 'nova')).rejects.toThrow('A nova senha precisa ser diferente da atual.')
    expect(fake.calls).toContain('signIn:atual')
  })

  it('trocar o nome atualiza o cadastro', async () => {
    const fake = fakeClient()
    const account = createAccount({ client: () => fake.client, roleKey: 'k' })
    await account.updateProfile('Bia')
    expect(account.profile.value).toEqual({ id: 'p1', name: 'Bia' })
  })

  it('whenReady desiste depois do tempo dado', async () => {
    const fake = fakeClient()
    const account = createAccount({ client: () => fake.client, roleKey: 'k' })
    account.start()
    let done = false
    void account.whenReady(500).then(() => { done = true })
    await vi.advanceTimersByTimeAsync(499)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
  })
})
