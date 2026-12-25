import { describe, it, expect } from 'vitest'
import { canMoveStatus, etapesOffertes } from './statuses'

// ACHT60 — rester sur place n'est pas un mouvement ; un clôturé peut encore
// être ciblé vers « Réceptionné » (le serveur exige alors le motif de
// réouverture, saisi à l'écran).
describe('canMoveStatus — ACHT60', () => {
  it('canMoveStatus(x, x) est faux', () => {
    for (const s of ['signe', 'planifie', 'installe', 'receptionne', 'cloture']) {
      expect(canMoveStatus(s, s)).toBe(false)
    }
  })

  it('un seul pas avant/arrière reste permis', () => {
    expect(canMoveStatus('installe', 'receptionne')).toBe(true)
    expect(canMoveStatus('cloture', 'receptionne')).toBe(true)
    expect(canMoveStatus('signe', 'planifie')).toBe(false)
  })
})

describe('etapesOffertes — `etapes_permises` servi', () => {
  it('servie, la liste du serveur remplace la règle de l’écran, Directeur ou non', () => {
    const chantier = { statut: 'planifie', etapes_permises: ['en_cours', 'installe', 'inconnue'] }
    for (const directeur of [false, true]) {
      expect(etapesOffertes(chantier, directeur)).toEqual(['planifie', 'en_cours', 'installe'])
    }
    expect(etapesOffertes({ statut: 'planifie', etapes_permises: [] }, true)).toEqual(['planifie'])
  })

  it('absente ou nulle : la règle d’avant', () => {
    expect(etapesOffertes({ statut: 'planifie', etapes_permises: null })).toEqual(etapesOffertes({ statut: 'planifie' }))
    expect(etapesOffertes({ statut: 'planifie' }, true)).toContain('cloture')
  })
})
