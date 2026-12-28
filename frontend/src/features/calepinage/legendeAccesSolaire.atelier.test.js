// ACAL726 c2b / L93 (ACAL1835) — la palette de l'atelier est celle de la maquette v2 : sept tons FRANCS (LANGAGE.md,
// « Ensoleillement d'un module », du moins au plus), portés par les panneaux ET par la barre de la légende.
import { describe, it, expect } from 'vitest'
import { barreAcces, couleurAccesActive } from '@rooflib/shadingEngine'

const TONS = ['#00224e', '#2a3f6d', '#575d6d', '#7d7c78', '#a59c74', '#d2c060', '#fee838']
const hexa = (a) => {
  const { r, g, b } = couleurAccesActive(a, 'atelier')
  return `#${[r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`
}
const rgb = (h) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',')})`

describe('ensoleillement : les sept tons de la maquette v2', () => {
  it('un panneau porte l’un des sept tons, jamais une teinte intermédiaire', () => {
    expect(TONS.map((_, i) => hexa(i / 6))).toEqual(TONS)
    const vus = new Set(Array.from({ length: 1001 }, (_, i) => hexa(i / 1000)))
    expect([...vus]).toEqual(TONS)
  })

  it('la barre de la légende : sept bandes égales de ces tons, sans fondu', () => {
    const barre = barreAcces('atelier')
    TONS.forEach((t, i) => {
      const [de, a] = [i, i + 1].map((k) => `${+((100 * k) / 7).toFixed(2)}%`)
      expect(barre).toContain(`${rgb(t)} ${de}, ${rgb(t)} ${a}`)
    })
    // la palette du site public ne bouge pas
    expect(barreAcces('site')).toBe('linear-gradient(90deg, rgb(255,0,0) 0%, rgb(255,255,0) 50%, rgb(0,255,0) 100%)')
  })
})
