import { describe, it, expect } from 'vitest'
import { tuilesClient } from './vueClient.helpers'

/* ACAL2164 — « Montrer au client » accorde la tuile des panneaux : un seul panneau posé se lit « 1 panneau ». */
const documentDe = (n) => ({
  zones: [{ id: 'z1', geometry: { panels: Array.from({ length: n }, (_, i) => ({ cx: i, cy: 0 })) } }],
})
const tuilePanneaux = (n) => tuilesClient(documentDe(n), null, null).find((t) => t.cle === 'panneaux')

describe('tuile des panneaux montrée au client', () => {
  it('écrit « panneau » au singulier pour un seul panneau', () => {
    expect(tuilePanneaux(1)).toMatchObject({ valeur: '1', libelle: 'panneau' })
  })

  it('garde le pluriel à partir de deux', () => {
    expect(tuilePanneaux(2).libelle).toBe('panneaux')
  })
})
