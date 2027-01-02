import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import contrat from '../../../../backend/django_core/apps/parametres/contract_samples/tables/bornes_reglages.json'
import { Input } from '../../ui'
import {
  LIMITES, LIMITES_CONDITION_PAIEMENT, LIMITES_TARIF, LIMITES_TAUX_TVA, PLAGES_TARIF,
} from './limites'
import { Field } from './peComponents'
import { SeuilsEtReglagesCiFields } from './AvanceSection'
import { CHAMPS_SEUILS_8221, REGLAGES_CI_NOMBRES } from './reglagesCi'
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

  it('tarif : les plages refusées avant envoi sont celles du serveur', () => {
    for (const [champ, [mini, maxi]] of Object.entries(PLAGES_TARIF)) {
      const servi = contrat.tarif[champ]
      if (!servi) continue
      expect([champ, mini]).toEqual([champ, servi.mini])
      if (servi.maxi !== null) expect([champ, maxi]).toEqual([champ, servi.maxi])
    }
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

describe('Calculs, chantiers et champs', () => {
  it.each([...CHAMPS_SEUILS_8221, ...REGLAGES_CI_NOMBRES].map(c => c.champ))(
    '%s : la limite est reliée à la case, le refus se lit une seule fois', (champ) => {
      const refus = { [champ]: 'Valeur refusée.' }
      const rendu = (erreurs) => (
        <ErreursChamps.Provider value={erreurs}>
          <SeuilsEtReglagesCiFields form={{}} set={() => {}} erreur={erreurs} />
        </ErreursChamps.Provider>
      )
      const { container, rerender } = render(rendu({}))
      const saisie = () => container.querySelector(`[name="${champ}"]`)
      expect(saisie()).toHaveAccessibleDescription(expect.stringContaining(LIMITES[champ]))
      rerender(rendu(refus))
      expect(screen.getAllByText('Valeur refusée.')).toHaveLength(1)
      expect(saisie()).toHaveAccessibleDescription(expect.stringContaining('Valeur refusée.'))
    })
})

describe('un champ a toujours un nom', () => {
  it('sans libellé, le texte d’attente le nomme', () => {
    render(<Field champ="code"><Input placeholder="Code" /></Field>)
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-label', 'Code')
  })
})
