// Lecteurs aval (suite 4) — la composition des LIGNES envoyée à l'aperçu de la
// conception lit le rôle rangé (`parRole` : `classe_par_role` servi, ou nouveau
// devis) : 30 « CS7N-715TB » rangés panneau, l'hybride « SUN-80K » rangé, deux
// « BOS-B Pro-A3 16 kWh » rangées batterie. Sans drapeau (devis envoyé avant la
// coupure) : la composition d'hier, octet pour octet. Des noms ordinaires : la même.
import { describe, expect, it } from 'vitest'
import { compositionDesLignes } from './useConceptionEcran'

const ranges = [
  { designation: 'Canadian Solar TOPBiHiKu7 CS7N-715TB', quantite: 30, produit: 5, role_devis: 'panneau' },
  { designation: 'DEYE SUN-80K-SG02HP3-EU-EM6', quantite: 1, produit: 7, role_devis: 'onduleur_hybride' },
  { designation: 'Deye BOS-B Pro-A3 16 kWh', quantite: 2, produit: 9, role_devis: 'batterie' },
]
const ordinaires = [
  { designation: 'Panneau Jinko 710W', quantite: 30, produit: 5, role_devis: '' },
  { designation: 'Onduleur hybride Deye 10kW', quantite: 1, produit: 7, role_devis: '' },
  { designation: 'Batterie Lithium Pylontech 5kWh', quantite: 2, produit: 9, role_devis: '' },
]

describe('compositionDesLignes — suite 4', () => {
  it('lit les lignes rangées quand le devis classe par rôle', () => {
    expect(compositionDesLignes(ranges, 'avec', [], { parRole: true })).toEqual({
      nb_panneaux: 30, panneau_produit_id: 5, onduleur_produit_id: 7, batterie_kwh: 32,
    })
  })
  it('avant la coupure : la composition d’hier', () => {
    expect(compositionDesLignes(ranges, 'avec', [], { parRole: false }))
      .toEqual(compositionDesLignes(ranges, 'avec', []))
    expect(compositionDesLignes(ranges, 'avec', [])).toBeNull()
  })
  it('des noms ordinaires : la même composition avec ou sans drapeau', () => {
    const attendu = { nb_panneaux: 30, panneau_produit_id: 5, onduleur_produit_id: 7, batterie_kwh: 10 }
    expect(compositionDesLignes(ordinaires, 'avec', [], { parRole: true })).toEqual(attendu)
    expect(compositionDesLignes(ordinaires, 'avec', [])).toEqual(attendu)
  })
})
