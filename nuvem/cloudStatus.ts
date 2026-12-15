/**
 * O estado do histórico online que o app mostra (ex.: no cabeçalho):
 *
 * - `disabled`: site gerado sem Supabase, só localStorage;
 * - `signed-out`: ninguém logado;
 * - `player`: logado sem poder gravar (jogador, não organizador);
 * - `syncing`, `offline`, `error`, `pending`, `synced`: a fila de envio.
 */
export type CloudStatus = 'disabled' | 'signed-out' | 'player' | 'offline' | 'syncing' | 'error' | 'pending' | 'synced'

export interface CloudStatusInput {
  enabled: boolean
  signedIn: boolean
  /** Quem está logado pode gravar (ex.: organizador). */
  canWrite: boolean
  syncing: boolean
  online: boolean
  pending: number
  error?: string
}

export function cloudStatus(s: CloudStatusInput): CloudStatus {
  if (!s.enabled) return 'disabled'
  if (!s.signedIn) return 'signed-out'
  if (!s.canWrite) return 'player'
  if (s.syncing) return 'syncing'
  if (s.pending && !s.online) return 'offline'
  if (s.pending && s.error) return 'error'
  if (s.pending) return 'pending'
  return 'synced'
}
