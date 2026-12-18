/**
 * Inscrições feitas pelos próprios jogadores no site (página pública do
 * evento), aplicadas à lista de inscritos que o organizador tem no navegador.
 * Serve para qualquer jogo: os campos do jogo (comandante, lista, link do
 * deck...) vêm de `fieldsOf`.
 *
 * - nome e e-mail vêm sempre do cadastro do jogador no site;
 * - os campos do jogo só são reaplicados quando o jogador muda a inscrição
 *   (`updatedAt`), para uma correção do organizador não ser desfeita a cada
 *   sincronização;
 * - quem já estava inscrito pelo organizador com o mesmo e-mail é ligado à conta;
 * - quem cancelou a inscrição online sai, se ainda não jogou e as inscrições
 *   ainda estiverem abertas.
 */

export interface OnlineRegistrationBase {
  /** Id do jogador no cadastro do site. */
  playerId: string
  name: string
  email?: string
  updatedAt: string
}

/** O que a regra precisa de um inscrito. */
export interface RegisteredEntrant {
  id: string
  name: string
  email?: string
  /** Id no cadastro do site, quando ligado a uma conta. */
  playerId?: string
  /** De onde veio a inscrição; `'online'` = pela página do evento. */
  source?: string
  /** `updatedAt` da inscrição online já aplicada. */
  registrationUpdatedAt?: string
}

export interface RegistrationChanges<P, R> {
  added: P[]
  updated: P[]
  removed: P[]
  /** Inscrições que não puderam entrar (inscrições fechadas, ou conflito com outro inscrito). */
  skipped: R[]
}

export interface RegistrationTarget<P extends RegisteredEntrant, R extends OnlineRegistrationBase> {
  /** Os inscritos atuais (alterados no lugar quando a inscrição muda). */
  entrants: P[]
  /** Ainda aceita inscritos novos (ex.: não chegou ao top cut). */
  acceptsNew: boolean
  /** Inscrições abertas: quem cancelou online sai. */
  open: boolean
  hasPlayed: (entrantId: string) => boolean
  /** Inscreve; `undefined` se não deu (ex.: duplicado). */
  add: (reg: R) => P | undefined
  /** Campos do jogo vindos da inscrição. */
  fieldsOf?: (reg: R) => Partial<P>
}

const norm = (v?: string) => v?.trim().toLowerCase() || undefined

/**
 * Aplica as inscrições online. Retorna o que mudou e a lista de inscritos sem
 * os que saíram (os que ficaram são os mesmos objetos, alterados no lugar).
 */
export function applyRegistrations<P extends RegisteredEntrant, R extends OnlineRegistrationBase>(
  target: RegistrationTarget<P, R>,
  regs: R[],
): { changes: RegistrationChanges<P, R>; entrants: P[] } {
  const changes: RegistrationChanges<P, R> = { added: [], updated: [], removed: [], skipped: [] }
  const entrants = target.entrants

  for (const reg of regs) {
    const email = norm(reg.email)
    // Já ligado à conta, ou inscrito antes pelo organizador com o mesmo e-mail.
    const existing = entrants.find(p => p.playerId === reg.playerId)
      ?? (email ? entrants.find(p => !p.playerId && norm(p.email) === email) : undefined)

    if (existing) {
      let changed = false
      const set = (key: keyof P, value: unknown) => {
        if (existing[key] === value) return
        // `undefined` some do JSON salvo (mesmo efeito de apagar o campo).
        existing[key] = value as P[keyof P]
        changed = true
      }
      set('playerId', reg.playerId)
      set('name', reg.name.trim())
      set('email', reg.email?.trim() || undefined)
      if (existing.registrationUpdatedAt !== reg.updatedAt) {
        for (const [key, value] of Object.entries(target.fieldsOf?.(reg) ?? {})) set(key as keyof P, value)
        set('registrationUpdatedAt', reg.updatedAt)
      }
      if (changed) changes.updated.push(existing)
      continue
    }

    if (!target.acceptsNew) {
      changes.skipped.push(reg)
      continue
    }
    const added = target.add(reg)
    if (added) changes.added.push(added)
    else changes.skipped.push(reg)
  }

  let remaining = target.entrants
  if (target.open) {
    const online = new Set(regs.map(r => r.playerId))
    const gone = remaining.filter(p => p.source === 'online' && p.playerId && !online.has(p.playerId) && !target.hasPlayed(p.id))
    remaining = remaining.filter(p => !gone.includes(p))
    changes.removed.push(...gone)
  }

  return { changes, entrants: remaining }
}
