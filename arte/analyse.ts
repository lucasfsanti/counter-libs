/**
 * Acha o ponto de interesse de uma arte, no navegador: primeiro um detector de
 * rostos (SSD MobileNet v1, face-api); sem rosto confiável, o recorte
 * inteligente (smartcrop). As duas bibliotecas só carregam na primeira análise.
 *
 * O modelo do detector fica em `public/models` do app (a URL entra em
 * `modelsUrl`, ex.: `${baseURL}models`). Sem ele, só o recorte inteligente.
 */
import { focusFromFaces, type ArtFocus } from './focus'

type FaceApi = typeof import('@vladmandic/face-api')
let faceApi: Promise<FaceApi | null> | null = null

function loadFaceApi(modelsUrl: string): Promise<FaceApi | null> {
  faceApi ??= (async () => {
    try {
      const api = await import('@vladmandic/face-api')
      // Os tipos do face-api não expõem tf.ready(), mas ele existe e escolhe o backend (WebGL ou CPU).
      await (api.tf as unknown as { ready: () => Promise<void> }).ready()
      await api.nets.ssdMobilenetv1.loadFromUri(modelsUrl)
      return api
    }
    catch (e) {
      console.warn('[arte] Detector de rostos indisponível; usando só o recorte inteligente.', e)
      return null
    }
  })()
  return faceApi
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Falha ao carregar ${url}`))
    img.src = url
  })
}

/** Ponto de interesse da arte em `url`. Falha (rejeita) se a imagem não carregar, ex.: sem internet. */
export async function analyseArt(url: string, modelsUrl: string): Promise<ArtFocus> {
  const img = await loadImage(url)
  const api = await loadFaceApi(modelsUrl)
  if (api) {
    try {
      const detections = await api.detectAllFaces(img, new api.SsdMobilenetv1Options({ minConfidence: 0.2, maxResults: 10 }))
      const focus = focusFromFaces(detections.map(d => ({ x: d.box.x, y: d.box.y, width: d.box.width, height: d.box.height, score: d.score })), img.naturalWidth, img.naturalHeight)
      if (focus) return focus
    }
    catch (e) {
      console.warn('[arte] Falha na detecção de rostos.', e)
    }
  }
  const smartcrop = (await import('smartcrop')).default
  const { topCrop: c } = await smartcrop.crop(img, { width: 240, height: 120, minScale: 0.45 })
  return { fx: (c.x + c.width / 2) / img.naturalWidth, fy: (c.y + c.height / 2) / img.naturalHeight, source: 'smart' }
}
