import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import DevisTab from './DevisTab'
import { leadState, installerHooksDevisTab } from '../../../test/devisTabHarness'
import { panneauxPourKwc, PANEL_W_DEFAUT } from '../../ventes/solar.js'

/* Nouveau fichier car : `DevisTab.test.jsx` dépasse le plafond de taille d'un
   fichier. La saisie de la puissance cible dans l'onglet Devis, et la
   conversion kWc → panneaux. */

vi.mock('../../../api/ventesApi', () => ({
  default: { getConceptionLead: () => Promise.reject(new Error('conception_absente')) },
}))
vi.mock('../../../api/crmApi', () => ({
  default: { getLeadSalleVenteAnalytics: () => Promise.resolve({ data: null }) },
}))

installerHooksDevisTab()

function renderTab({ state = leadState() } = {}) {
  const onAction = vi.fn()
  render(
    <MemoryRouter>
      <DevisTab state={state} onAction={onAction} wa={{ selected: [], langue: 'fr', preview: null }} />
    </MemoryRouter>,
  )
  return { onAction }
}

describe('Puissance cible (kWc) — jamais arrondie ni rejetée à la saisie', () => {
  it('champ nommé, texte décimal, facultatif, « auto » quand vide', () => {
    renderTab()
    const champ = screen.getByLabelText('Puissance cible (kWc)')
    expect(champ).toBe(screen.getByTestId('lw-devis-kwc'))
    expect(champ).toHaveAttribute('type', 'text')
    expect(champ).toHaveAttribute('inputmode', 'decimal')
    expect(champ).toHaveAttribute('placeholder', 'auto')
    expect(champ).not.toBeRequired()
    expect(champ).not.toHaveAttribute('pattern')
    expect(champ).not.toHaveAttribute('step')
  })

  it('« 6,5 » reste affiché et part en 6.5 : aucun palier de 5 kWc, aucun avis', async () => {
    const user = userEvent.setup()
    const { onAction } = renderTab()
    const champ = screen.getByLabelText(/Puissance cible/)
    await user.type(champ, '6,5')
    expect(champ).toHaveValue('6,5')
    await user.tab()
    // La sortie du champ réécrit la même valeur, au point.
    expect(champ).toHaveValue('6.5')
    expect(screen.queryByText(/Palier/i)).toBeNull()
    await user.click(screen.getByRole('button', { name: /Devis automatique/ }))
    expect(onAction.mock.calls).toEqual([['open-devis', { mode: 'auto', targetKwc: '6.5' }]])
  })

  it('« Remise %… » emporte la cible ; « Modifiable » ouvre le générateur sans elle', async () => {
    const user = userEvent.setup()
    const { onAction } = renderTab({ state: leadState({ devis_auto: { pret: true, manquants: [] } }) })
    await user.type(screen.getByLabelText(/Puissance cible/), '3')
    await user.click(screen.getByRole('button', { name: /Devis modifiable/ }))
    await user.click(screen.getByText('Remise %…'))
    expect(onAction).toHaveBeenLastCalledWith('open-devis', { mode: 'remise', targetKwc: '3' })
    await user.click(screen.getByTestId('lw-devis-edition'))
    expect(onAction).toHaveBeenLastCalledWith('open-devis', 'edit')
  })

  // Conversion kWc → panneaux : un PLAFOND, stable à l'aller-retour.
  it('plafond de panneaux : 3 → 5, 5 → 8, 6 → 9, 6,5 → 10, et aller-retour stable jusqu’à 60', () => {
    expect(PANEL_W_DEFAUT).toBe(710)
    expect([3, 5, 6, 6.5].map((kwc) => panneauxPourKwc(kwc, 710))).toEqual([5, 8, 9, 10])
    const nombres = Array.from({ length: 60 }, (_, i) => i + 1)
    expect(nombres.map((nb) => panneauxPourKwc((nb * 710) / 1000, 710))).toEqual(nombres)
  })
})
