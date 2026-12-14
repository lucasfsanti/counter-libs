/**
 * Arte atrás de um nome (jogador, comandante, personagem): o ponto de interesse
 * da imagem (rosto ou recorte inteligente) e a posição da arte para que ele
 * apareça. Regras puras, sem saber de onde vem a imagem.
 */

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)
const clamp01 = (v: number) => clamp(v, 0, 1)

export type FocusSource = 'face' | 'smart' | 'manual' | 'default'

export interface ArtFocus {
  /** Ponto de interesse, em fração da largura/altura da arte (0–1). */
  fx: number
  fy: number
  source: FocusSource
}

/** Sem análise ainda: centro, um pouco acima do meio (onde costuma estar o personagem). */
export const DEFAULT_FOCUS: ArtFocus = { fx: 0.5, fy: 0.4, source: 'default' }

export interface FaceBox { x: number; y: number; width: number; height: number; score: number }

/** Confiança mínima do detector de rostos; abaixo disso há muitos falsos positivos em ilustrações. */
export const FACE_MIN_SCORE = 0.2

/**
 * Escolhe o rosto principal (confiança × tamanho) e devolve o foco na altura
 * dos olhos. `undefined` quando não há rosto confiável.
 */
export function focusFromFaces(faces: FaceBox[], imageWidth: number, imageHeight: number): ArtFocus | undefined {
  const valid = faces.filter(f => f.score >= FACE_MIN_SCORE && f.width > 0 && f.height > 0)
  if (!valid.length || !imageWidth || !imageHeight) return undefined
  const best = valid.reduce((a, b) => (b.score * Math.sqrt(b.width * b.height) > a.score * Math.sqrt(a.width * a.height) ? b : a))
  return {
    fx: clamp01((best.x + best.width / 2) / imageWidth),
    fy: clamp01((best.y + best.height * 0.45) / imageHeight),
    source: 'face',
  }
}

export interface ArtInput {
  /** Tamanho natural da arte. */
  iw: number
  ih: number
  focus: ArtFocus
}

export interface ArtPlacement {
  /** Região (faixa horizontal) do componente ocupada por esta arte, em px. */
  left: number
  width: number
  /** Posição e tamanho da imagem dentro da região, em px. */
  img: { left: number; top: number; width: number; height: number }
}

/**
 * Posiciona a arte numa região para o foco cair em `tx` (normalmente o meio da
 * faixa onde a arte já está visível), sempre cobrindo a região inteira.
 * Rostos permitem um zoom maior que o recorte inteligente.
 */
export function placeArt(art: ArtInput, regionWidth: number, height: number, tx: number): ArtPlacement['img'] {
  const { iw, ih, focus } = art
  const fx = clamp(focus.fx, 0.001, 0.999)
  const cover = Math.max(regionWidth / iw, height / ih)
  const zmax = focus.source === 'face' || focus.source === 'manual' ? 2.2 : 1.9
  const need = Math.max(cover * 1.15, tx / (fx * iw), (regionWidth - tx) / ((1 - fx) * iw))
  const s = Math.min(need, cover * zmax)
  const width = iw * s
  const h = ih * s
  return {
    width,
    height: h,
    left: clamp(tx - fx * width, regionWidth - width, 0),
    top: clamp(height / 2 - focus.fy * h, height - h, 0),
  }
}

/**
 * Layout das artes no componente do nome:
 * - uma arte: cobre o componente; o foco vai para o meio da faixa depois do nome;
 * - duas artes (partner/background): dividem o componente no meio, com uma
 *   transição suave de `blend` px; cada uma tem o foco no meio da sua metade visível.
 * `nameEnd` é onde termina o texto do nome (px a partir da esquerda).
 */
export function layoutArts(arts: ArtInput[], width: number, height: number, nameEnd: number): { blend: number; regions: ArtPlacement[] } {
  if (!arts.length || width <= 0 || height <= 0) return { blend: 0, regions: [] }
  const fs = clamp(nameEnd, 0, width)
  if (arts.length === 1) {
    const tx = (fs + width) / 2
    return { blend: 0, regions: [{ left: 0, width, img: placeArt(arts[0]!, width, height, tx) }] }
  }
  const mid = width / 2
  const blend = Math.round(Math.min(160, width * 0.2))
  const first = { left: 0, right: mid + blend / 2, v0: Math.min(fs, mid - 40), v1: mid }
  const second = { left: mid - blend / 2, right: width, v0: mid, v1: width }
  return {
    blend,
    regions: [first, second].map((g, i) => {
      const w = g.right - g.left
      return { left: g.left, width: w, img: placeArt(arts[i]!, w, height, (g.v0 + g.v1) / 2 - g.left) }
    }),
  }
}
