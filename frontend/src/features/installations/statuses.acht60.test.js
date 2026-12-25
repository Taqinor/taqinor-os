import { describe, it, expect } from 'vitest'
import { canMoveStatus, etapesOffertes } from './statuses'
import { exempleContrat } from '../../test/fixtures/contractSamples'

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

describe('etapesOffertes — clé `etapes_offertes` servie (contrat `chantier_etapes_offertes`)', () => {
  const servi = (variante) => exempleContrat('installations', 'chantier_etapes_offertes', variante)

  it.each([
    ['Directeur', 'exemple', 'materiel_commande', ['signe', 'materiel_commande', 'planifie', 'en_cours', 'installe', 'receptionne', 'cloture']],
    ['équipe', 'exemple_equipe', 'materiel_commande', ['signe', 'materiel_commande', 'planifie']],
    ['équipe, bon pas envoyé', 'exemple_signe_sans_bon_envoye_equipe', 'signe', ['signe']],
    ['Directeur, clôturé', 'exemple_cloture_directeur', 'cloture', ['signe', 'materiel_commande', 'planifie', 'en_cours', 'installe', 'receptionne', 'cloture']],
    ['équipe, clôturé', 'exemple_cloture_equipe', 'cloture', ['cloture']],
  ])('%s : la liste du serveur remplace la règle de l’écran, avec l’étape actuelle', (_, variante, statut, attendues) => {
    for (const directeur of [false, true]) {
      expect(etapesOffertes({ statut, ...servi(variante) }, directeur)).toEqual(attendues)
    }
  })

  it('absente (la liste des chantiers ne la sert pas) ou nulle : la règle d’avant', () => {
    expect(etapesOffertes({ statut: 'planifie', etapes_offertes: null })).toEqual(etapesOffertes({ statut: 'planifie' }))
    expect(etapesOffertes({ statut: 'planifie' }, true)).toContain('cloture')
  })
})
