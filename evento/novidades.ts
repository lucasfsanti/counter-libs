/**
 * Avisos de novidades para os organizadores: cada aviso tem um id que dá a
 * ordem (`AAAA-MM-DD`, com sufixo `-b` para um segundo no mesmo dia) e itens.
 * A janela abre sozinha com os que o organizador ainda não marcou como lidos.
 * A lista de avisos é de cada app; aqui ficam os tipos e as regras.
 */

export interface ItemNovidade {
  /** Começo do item, em destaque. */
  titulo: string
  /** O resto da frase. */
  texto: string
}

export interface Novidade {
  /** Identificador que dá a ordem: `AAAA-MM-DD`, com sufixo (`-b`) para um segundo aviso no mesmo dia. */
  id: string
  itens: ItemNovidade[]
}

/** Do mais recente para o mais antigo (pelo id). */
export function ordenarNovidades(lista: readonly Novidade[]): Novidade[] {
  return [...lista].sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
}

/** Avisos que a janela deve abrir sozinha: os que ainda não foram marcados como lidos, do mais recente para o mais antigo. */
export function novidadesNaoLidas(lista: readonly Novidade[], lidas: Iterable<string>): Novidade[] {
  const set = new Set(lidas)
  return ordenarNovidades(lista).filter(n => !set.has(n.id))
}

/**
 * Junta os avisos lidos guardados neste navegador com os da conta no banco e
 * diz quais ainda precisam subir (marcados aqui sem internet ou antes da tabela
 * existir).
 */
export function juntarLidas(local: Iterable<string>, remoto: Iterable<string>): { lidas: string[], aEnviar: string[] } {
  const r = new Set(remoto)
  const lidas = [...new Set([...r, ...local])].sort()
  return { lidas, aEnviar: lidas.filter(id => !r.has(id)) }
}

/** Lê a lista de avisos lidos guardada no navegador, ignorando o que não for uma lista de textos. */
export function lerLidas(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
  }
  catch {
    return []
  }
}
