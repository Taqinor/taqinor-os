// Nouveau fichier car : un seul libellé de facture vérifié d'un coup sur trois composants ; il n'appartient au fichier
// d'aucun d'eux.
// L5F-198 — la facture porte UN seul nom dans la fiche, choisi par la case « été différent ».
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('./useConceptionLead', () => ({ default: () => ({ statut: 'vide', donnees: null }) }))

import BandeauChampsFaux from './BandeauChampsFaux'
import BandeauConflit from './BandeauConflit'
import ChiffresDossier from './ChiffresDossier'

afterEach(cleanup)

describe.each([
  [true, 'Facture d’hiver'],
  [false, 'Facture mensuelle'],
])('L5F-198 — été différent : %s', (ete, nom) => {
  it('le bandeau des champs faux', () => {
    render(<BandeauChampsFaux errors={{ facture_hiver: 'Nombre attendu.' }} eteDifferente={ete} />)
    expect(screen.getByRole('button').textContent).toContain(`« ${nom} (MAD/mois) »`)
  })

  it('le bandeau de conflit', () => {
    render(<BandeauConflit conflits={[{ champ: 'facture_hiver', valeurServeur: '1', valeurSaisie: '2' }]} eteDifferente={ete} />)
    expect(screen.getByRole('group', { name: `${nom} (MAD/mois)` })).toBeInTheDocument()
  })

  it('le chiffre du dossier', () => {
    render(<ChiffresDossier state={{ server: { id: 1, ete_differente: ete }, draft: {} }} />)
    expect(screen.getByTestId('chiffre-facture').textContent).toContain(nom)
  })
})
