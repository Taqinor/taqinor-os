// ACAL726 c2b — la légende imprimée par le rapport d'ombrage utilise la rampe « atelier »
// (bleu nuit → or). Les 5 stops du contrat partagé (`stops_atelier`, RVB 0-255) doivent être
// exactement la couleur que l'outil calcule à ces positions (`couleurAccesActive`, palette atelier).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { couleurAccesActive } from '@rooflib/shadingEngine'

/* global process */
// Vitest tourne depuis `frontend/` (jsdom : `import.meta.url` n'est pas un chemin de fichier).
const CONTRAT = JSON.parse(readFileSync(resolve(process.cwd(),
  '../backend/django_core/apps/calepinage/contract_samples/legende_acces_solaire.json'), 'utf8'))

describe('légende du rapport d\'ombrage : rampe atelier', () => {
  it('les 5 stops du contrat sont la couleur de la palette atelier de l\'outil', () => {
    const stops = CONTRAT.exemple.stops_atelier
    expect(stops).toHaveLength(5)
    for (const { acces, rgb255 } of stops) {
      const { r, g, b } = couleurAccesActive(acces, 'atelier')
      expect([r * 255, g * 255, b * 255].map(Math.round)).toEqual(rgb255)
    }
  })
})
