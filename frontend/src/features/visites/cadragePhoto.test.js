// AVPH1 — cadrage par emplacement et emplacement suivant manquant.
import { describe, it, expect } from 'vitest'
import { CADRAGE_GENERIQUE, cadragePourEmplacement, emplacementSuivantManquant } from './cadragePhoto'

const categories = [
  { categorie: 'toiture', slots: [
    { code: 'toiture_vue_generale', libelle: 'Vue générale du toit', requis: true, etat: 'ok' },
    { code: 'toiture_obstacles', libelle: 'Obstacles et ombrages', requis: true, etat: 'manquant' },
  ] },
  { categorie: 'tableau', slots: [
    { code: 'tableau_ouvert', libelle: 'Tableau ouvert', requis: true, etat: 'a_refaire' },
    { code: 'cheminement_parcours', libelle: 'Parcours', requis: false, etat: 'manquant' },
  ] },
]

describe('cadragePhoto — AVPH1', () => {
  it('exemples demandés : compteur, tableau, mètre sur le chevron ; générique sinon', () => {
    expect(cadragePourEmplacement('comptage_plaque')).toBe('Compteur en gros plan, chiffres lisibles.')
    expect(cadragePourEmplacement('tableau_ouvert')).toBe('Tableau ouvert, étiquettes et calibres lisibles.')
    expect(cadragePourEmplacement('toiture_structure_dessous')).toBe('Mètre visible sur le chevron ou la panne.')
    expect(cadragePourEmplacement('inconnu')).toBe(CADRAGE_GENERIQUE)
  })

  it('suivant = prochain requis manquant ou à refaire, autre catégorie comprise', () => {
    expect(emplacementSuivantManquant(categories, 'toiture_obstacles'))
      .toEqual({ categorie: 'tableau', code: 'tableau_ouvert', libelle: 'Tableau ouvert' })
  })

  it('reprend au début, saute les OK et les optionnels, jamais l’emplacement courant', () => {
    expect(emplacementSuivantManquant(categories, 'tableau_ouvert'))
      .toEqual({ categorie: 'toiture', code: 'toiture_obstacles', libelle: 'Obstacles et ombrages' })
  })

  it('plus rien de requis à prendre ⇒ null', () => {
    const seul = [{ categorie: 'toiture', slots: [
      { code: 'a', libelle: 'A', requis: true, etat: 'manquant' },
      { code: 'b', libelle: 'B', requis: true, etat: 'ok' },
    ] }]
    expect(emplacementSuivantManquant(seul, 'a')).toBeNull()
  })
})
