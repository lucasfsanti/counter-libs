/**
 * Login e conta no histórico online (Supabase Auth), comum aos apps:
 * sessão, cadastro (perfil), papel de organizador, entrar, criar conta,
 * sair, trocar a senha e o nome. Também acompanha a internet: ao voltar,
 * confere o papel de novo (e o app pode enviar o que ficou pendente).
 *
 * O papel de organizador confirmado fica guardado no navegador (`roleKey`),
 * para o app continuar gravando quando abre sem internet.
 *
 * Usa as funções do banco `ensure_profile`, `is_organizer` e
 * `update_profile` (nomes trocáveis nas opções). Sem Nuxt: só a reatividade
 * do Vue; o cliente vem do app (`useSupabase`).
 */
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { readonly, ref, watch, type Ref } from 'vue'
import type { KeyValueStorage } from './syncLedger'

export interface Profile {
  /** Id do cadastro do jogador (o mesmo das páginas de jogador). */
  id: string
  name: string
}

export interface AccountOptions {
  /** O cliente, ou `null` sem histórico online. */
  client: () => SupabaseClient | null
  /** Chave no localStorage do último usuário confirmado como organizador. */
  roleKey: string
  /** Endereço para onde o link de confirmação do e-mail leva (ex.: a página da conta). */
  redirectTo?: () => string
  /** Chamada depois de confirmar, com internet, que quem entrou é organizador. */
  onOrganizer?: () => Promise<void> | void
  rpc?: { ensureProfile?: string; isOrganizer?: string; updateProfile?: string }
  storage?: () => KeyValueStorage & Pick<Storage, 'removeItem'> | undefined
}

export function createAccount(options: AccountOptions) {
  const rpc = {
    ensureProfile: options.rpc?.ensureProfile ?? 'ensure_profile',
    isOrganizer: options.rpc?.isOrganizer ?? 'is_organizer',
    updateProfile: options.rpc?.updateProfile ?? 'update_profile',
  }
  const storage = options.storage ?? (() => (typeof localStorage === 'undefined' ? undefined : localStorage))

  const enabled = ref(false)
  const session = ref<Session | null>(null)
  const profile = ref<Profile | null>(null)
  /** A sessão salva já foi lida e o papel conferido. */
  const ready = ref(false)
  const isOrganizer = ref(false)
  const online = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
  let started = false

  function client(): SupabaseClient {
    const sb = options.client()
    if (!sb) throw new Error('Histórico online não configurado.')
    return sb
  }

  /** Busca (ou cria, na primeira vez) o cadastro de quem está logado. */
  async function refreshProfile() {
    if (!session.value) {
      profile.value = null
      return
    }
    const { data, error } = await client().rpc(rpc.ensureProfile)
    if (!error && data) profile.value = { id: data.id, name: data.name }
  }

  /** Confere quem está logado e se é organizador; sendo, chama `onOrganizer`. */
  async function refreshRole() {
    const userId = session.value?.user.id
    if (!userId) {
      isOrganizer.value = false
      profile.value = null
      ready.value = true
      return
    }
    void refreshProfile()
    const { data, error } = await client().rpc(rpc.isOrganizer)
    if (error) {
      isOrganizer.value = storage()?.getItem(options.roleKey) === userId
    }
    else {
      isOrganizer.value = data === true
      if (isOrganizer.value) storage()?.setItem(options.roleKey, userId)
      else storage()?.removeItem(options.roleKey)
    }
    ready.value = true
    if (!isOrganizer.value || error) return
    await options.onOrganizer?.()
  }

  /** Liga o login (uma vez, no navegador). Sem histórico online, não faz nada. */
  function start() {
    const sb = options.client()
    if (started || !sb) return
    started = true
    enabled.value = true
    sb.auth.onAuthStateChange((event, s) => {
      session.value = s
      // Chamadas ao Supabase dentro deste callback podem travar a autenticação: adia.
      if (event !== 'TOKEN_REFRESHED') setTimeout(() => { void refreshRole() }, 0)
    })
    if (typeof window === 'undefined') return
    window.addEventListener('online', () => {
      online.value = true
      void refreshRole()
    })
    window.addEventListener('offline', () => { online.value = false })
  }

  async function signIn(email: string, password: string) {
    const { error } = await client().auth.signInWithPassword({ email, password })
    if (!error) return
    if (error.message === 'Invalid login credentials') throw new Error('E-mail ou senha incorretos.')
    if (error.message === 'Email not confirmed') throw new Error('Confirme seu e-mail pelo link que enviamos antes de entrar.')
    throw new Error(error.message)
  }

  /** Cria a conta; retorna `true` se já entrou, `false` se precisa confirmar o e-mail. */
  async function signUp(name: string, email: string, password: string): Promise<boolean> {
    const { data, error } = await client().auth.signUp({
      email,
      password,
      options: { data: { name: name.trim() }, emailRedirectTo: options.redirectTo?.() },
    })
    if (error) throw new Error(error.message === 'User already registered' ? 'Já existe uma conta com este e-mail. Use “Entrar”.' : error.message)
    return !!data.session
  }

  async function signOut() {
    await client().auth.signOut()
  }

  /**
   * Troca a senha de quem está logado. Confere a senha atual antes (entrando de
   * novo com ela), para que alguém com o celular já logado não troque a senha.
   */
  async function changePassword(current: string, next: string) {
    const email = session.value?.user.email
    if (!email) throw new Error('Entre na sua conta.')
    const check = await client().auth.signInWithPassword({ email, password: current })
    if (check.error) throw new Error(check.error.message === 'Invalid login credentials' ? 'Senha atual incorreta.' : check.error.message)
    const { error } = await client().auth.updateUser({ password: next })
    if (!error) return
    if (/different from the old password/i.test(error.message)) throw new Error('A nova senha precisa ser diferente da atual.')
    if (/at least \d+ characters|weak/i.test(error.message)) throw new Error(`Senha nova fraca demais: ${error.message}`)
    throw new Error(error.message)
  }

  async function updateProfile(name: string) {
    const { data, error } = await client().rpc(rpc.updateProfile, { display_name: name })
    if (error) throw new Error(error.message)
    profile.value = { id: data.id, name: data.name }
  }

  /**
   * Espera saber quem está logado e se é organizador (ou o histórico online
   * não estar configurado). Desiste depois de `timeoutMs`, seguindo como estiver.
   */
  function whenReady(timeoutMs = 10_000): Promise<void> {
    if (!enabled.value || ready.value) return Promise.resolve()
    return new Promise((resolve) => {
      const done = () => {
        stop()
        clearTimeout(timer)
        resolve()
      }
      const stop = watch(ready, (value) => { if (value) done() })
      const timer = setTimeout(done, timeoutMs)
    })
  }

  return {
    enabled: readonly(enabled) as Readonly<Ref<boolean>>,
    ready: readonly(ready) as Readonly<Ref<boolean>>,
    session: readonly(session) as Readonly<Ref<Session | null>>,
    profile: readonly(profile) as Readonly<Ref<Profile | null>>,
    isOrganizer: readonly(isOrganizer) as Readonly<Ref<boolean>>,
    online: readonly(online) as Readonly<Ref<boolean>>,
    client,
    start,
    refreshRole,
    signIn,
    signUp,
    signOut,
    changePassword,
    updateProfile,
    whenReady,
  }
}

export type Account = ReturnType<typeof createAccount>
