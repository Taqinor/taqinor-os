/* ACAL1654 (D2 du R87) — « Du soleil au réseau », niveau expert : un motif distinct n'est dit qu'UNE fois par poste.
   Deux étapes d'un même poste portent la même phrase serveur (accès solaire par module) : la ligne ne la répète pas. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('../atelier/modeExpert', () => ({ useModeExpert: () => [true, vi.fn()] }))

import CartePostesPertes from './CartePostesPertes'

const OMBRE = 'L’ombre sur chaque panneau n’est pas encore calculée : champ manquant « accès solaire de chaque module (ombrage) ».'
const AUTRE = 'Aucune ombre lointaine saisie.'

function cascadeAvec(etapes) {
  return {
    postes_lisibles: {
      arrivee_pct: 80,
      postes: [{ poste: 'ombres_proches', libelle: 'Ombres proches', perte_pct: null, statut: 'non_compte', etapes }],
    },
    etapes: [],
    total_pct: 20,
  }
}

describe('CartePostesPertes — un motif une seule fois par poste (ACAL1654)', () => {
  afterEach(cleanup)

  it('deux étapes au même motif ⇒ une seule phrase', () => {
    render(<CartePostesPertes cascade={cascadeAvec([
      { etape: 'ombrage_proche', motif_omission: OMBRE }, { etape: 'ombrage_module', motif_omission: OMBRE },
    ])} />)
    const texte = screen.getByTestId('acal696-motif-ombres_proches').textContent
    expect(texte.split(OMBRE)).toHaveLength(2)
    expect(texte).toBe(OMBRE)
  })

  it('motifs distincts : tous gardés, dans l’ordre servi, séparés d’un espace', () => {
    render(<CartePostesPertes cascade={cascadeAvec([
      { etape: 'a', motif_omission: OMBRE }, { etape: 'b', motif_omission: AUTRE }, { etape: 'c', motif_omission: OMBRE },
    ])} />)
    expect(screen.getByTestId('acal696-motif-ombres_proches').textContent).toBe(`${OMBRE} ${AUTRE}`)
  })
})
