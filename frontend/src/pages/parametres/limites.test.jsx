import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import contrat from '../../../../backend/django_core/apps/parametres/contract_samples/tables/bornes_reglages.json'
import { Input } from '../../ui'
import {
  LIMITES, LIMITES_CONDITION_PAIEMENT, LIMITES_TARIF, LIMITES_TAUX_TVA,
} from './limites'
import { Field } from './peComponents'
import { ErreursChamps } from './valeursAvant'

/* Chaque réglage chiffré dit sa limite AVANT le refus, et la même que celle
   que le serveur tient (la table est comparée des deux côtés). */

afterEach(cleanup)

const servies = (ecran) => Object.fromEntries(
  Object.entries(contrat[ecran]).map(([champ, { limite }]) => [champ, limite]))

describe('les limites dites à l’écran', () => {
  it.each([
    ['profil', LIMITES], ['tarif', LIMITES_TARIF],
    ['taux_tva', LIMITES_TAUX_TVA], ['condition_paiement', LIMITES_CONDITION_PAIEMENT],
  ])('%s : celles du serveur', (ecran, limites) => {
    expect(limites).toEqual(servies(ecran))
  })

  it.each(Object.entries(LIMITES))('%s : limite sous le champ, puis refus sous le champ', (champ, limite) => {
    const rendu = (refus) => (
      <ErreursChamps.Provider value={refus}>
        <Field label="Réglage" champ={champ}><Input type="number" defaultValue="1" /></Field>
      </ErreursChamps.Provider>
    )
    const { rerender } = render(rendu({}))
    const saisie = screen.getByLabelText('Réglage')
    expect(saisie).toHaveAccessibleDescription(limite)
    expect(saisie).not.toHaveAttribute('aria-invalid', 'true')
    rerender(rendu({ [champ]: 'Trop grand.' }))
    expect(saisie).toHaveAttribute('aria-invalid', 'true')
    expect(saisie).toHaveAccessibleDescription(`Trop grand. ${limite}`)
  })
})

describe('un champ a toujours un nom', () => {
  it('sans libellé, le texte d’attente le nomme', () => {
    render(<Field champ="code"><Input placeholder="Code" /></Field>)
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-label', 'Code')
  })
})
