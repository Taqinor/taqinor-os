// AVPH1 — mesures pures du contrôle qualité photo (sans canvas).
import { describe, it, expect } from 'vitest'
import {
  PHOTO_GRAND_COTE_MAX, SEUIL_FLOU, SEUIL_SOMBRE,
  jugerQualite, mesurerPixels, messageQualite, tailleCapture, analyserSource,
} from './qualitePhoto'

function image(w, h, f) {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const v = f(x, y)
      const i = (y * w + x) * 4
      data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255
    }
  }
  return data
}

describe('qualitePhoto — AVPH1', () => {
  it('tailleCapture garde ≥ 2000 px et borne à 2560, sans jamais agrandir', () => {
    expect(PHOTO_GRAND_COTE_MAX).toBeGreaterThanOrEqual(2000)
    expect(tailleCapture(4032, 3024)).toEqual({ width: 2560, height: 1920 })
    expect(tailleCapture(3024, 4032)).toEqual({ width: 1920, height: 2560 })
    expect(tailleCapture(1920, 1080)).toEqual({ width: 1920, height: 1080 })
  })

  it('image uniforme sombre ⇒ sombre et floue', () => {
    const m = mesurerPixels(image(40, 30, () => 12), 40, 30)
    expect(m.luminance).toBeLessThan(SEUIL_SOMBRE)
    expect(m.nettete).toBeLessThan(SEUIL_FLOU)
    expect(jugerQualite(m)).toEqual({ sombre: true, floue: true })
  })

  it('damier clair ⇒ ni sombre ni floue', () => {
    const m = mesurerPixels(image(40, 30, (x, y) => ((x + y) % 2 ? 240 : 60)), 40, 30)
    expect(jugerQualite(m)).toEqual({ sombre: false, floue: false })
  })

  it('dégradé doux et clair ⇒ floue seulement', () => {
    const m = mesurerPixels(image(40, 30, (x) => 120 + x), 40, 30)
    expect(jugerQualite(m)).toEqual({ sombre: false, floue: true })
  })

  it('mesure impossible ⇒ rien à signaler (jamais bloquant)', () => {
    expect(jugerQualite(null)).toEqual({ sombre: false, floue: false })
    expect(mesurerPixels(null, 10, 10)).toBeNull()
    expect(analyserSource({}, 0, 0)).toEqual({ sombre: false, floue: false })
  })

  it('messages : un par cas, aucun si bonne photo', () => {
    expect(messageQualite({ sombre: false, floue: false })).toBeNull()
    expect(messageQualite({ sombre: true, floue: false })).toMatch(/sombre/i)
    expect(messageQualite({ sombre: false, floue: true })).toMatch(/floue/i)
    expect(messageQualite({ sombre: true, floue: true })).toMatch(/sombre et floue/i)
  })
})
