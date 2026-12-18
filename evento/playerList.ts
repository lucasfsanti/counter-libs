/**
 * Lista de jogadores colada ou exportada em CSV (planilha, Spicerack, Melee...).
 * Aceita:
 * - CSV/TSV com cabeçalho (nome, e-mail e as colunas do jogo, também em
 *   inglês, inclusive "First Name"/"Last Name");
 * - CSV sem cabeçalho: 1ª coluna nome, e-mail detectado em qualquer coluna,
 *   as outras nas colunas do jogo, na ordem dada;
 * - uma pessoa por linha: "Nome Sobrenome", "Nome <email>" ou só "email".
 *
 * As colunas do jogo (ex.: comandante) vêm em `extraColumns`, com os nomes
 * aceitos no cabeçalho em minúsculas.
 */

export const EMAIL = /[^\s<>"',;]+@[^\s<>"',;]+\.[^\s<>"',;]+/

export interface ListedPlayer<K extends string = never> {
  name: string
  email?: string
  extra: Partial<Record<K, string>>
}

function splitCsvLine(line: string, sep: string): string[] {
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    }
    else if (ch === '"') quoted = true
    else if (ch === sep) { cells.push(cell.trim()); cell = '' }
    else cell += ch
  }
  cells.push(cell.trim())
  return cells
}

function detectSeparator(lines: string[]): string | null {
  for (const sep of ['\t', ';', ',']) {
    if (lines.some(l => l.includes(sep))) return sep
  }
  return null
}

const BASE_ALIASES = {
  name: ['nome', 'name', 'jogador', 'player', 'display name', 'displayname', 'nome completo'],
  firstName: ['first name', 'firstname', 'primeiro nome'],
  lastName: ['last name', 'lastname', 'sobrenome'],
  email: ['email', 'e-mail', 'email address', 'emailaddress', 'wizards account email', 'wizards email'],
}

function headerIndex(header: string[], aliases: string[]): number {
  return header.findIndex(h => aliases.includes(h.toLowerCase().trim()))
}

export function parsePlayerList<K extends string = never>(text: string, extraColumns: Record<K, string[]> = {} as Record<K, string[]>): ListedPlayer<K>[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  if (lines.length === 0) return []
  const sep = detectSeparator(lines)
  const rows = lines.map(l => (sep ? splitCsvLine(l, sep) : [l]))
  const extraKeys = Object.keys(extraColumns) as K[]

  const header = rows[0]!
  const idx = {
    name: headerIndex(header, BASE_ALIASES.name),
    firstName: headerIndex(header, BASE_ALIASES.firstName),
    lastName: headerIndex(header, BASE_ALIASES.lastName),
    email: headerIndex(header, BASE_ALIASES.email),
  }
  const extraIdx = extraKeys.map(k => headerIndex(header, extraColumns[k]))
  const hasHeader = Object.values(idx).some(i => i >= 0) || extraIdx.some(i => i >= 0)
  const body = hasHeader ? rows.slice(1) : rows

  const players: ListedPlayer<K>[] = []
  for (const row of body) {
    let name = ''
    let email: string | undefined
    const extra: Partial<Record<K, string>> = {}

    if (hasHeader) {
      name = idx.name >= 0 ? row[idx.name] ?? '' : ''
      if (!name && (idx.firstName >= 0 || idx.lastName >= 0)) {
        name = [row[idx.firstName] ?? '', row[idx.lastName] ?? ''].join(' ').trim()
      }
      email = idx.email >= 0 ? row[idx.email] : row.find(c => EMAIL.test(c))
      extraKeys.forEach((k, i) => {
        const value = extraIdx[i]! >= 0 ? row[extraIdx[i]!] : undefined
        if (value) extra[k] = value
      })
    }
    else {
      const emailCell = row.find(c => EMAIL.test(c))
      email = emailCell?.match(EMAIL)?.[0]
      const nameCell = row.find(c => c && c !== emailCell) ?? emailCell ?? ''
      name = nameCell.replace(EMAIL, '').replace(/[<>()]/g, '').trim()
      if (row.length > 2) {
        const rest = row.filter(c => c !== emailCell && c !== nameCell)
        extraKeys.forEach((k, i) => {
          if (rest[i]) extra[k] = rest[i]
        })
      }
    }

    email = email?.match(EMAIL)?.[0]
    if (!name && email) name = email.split('@')[0]!
    if (!name) continue
    players.push({ name, email, extra })
  }
  return players
}
