/* « À régler par l'administrateur » ne se dit pas à l'administrateur : à lui, l'écran dit où régler. */
import '../../../test/ficheSansDevis'
import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import { renderAvecConfirmation, serveurFichesVersionnees } from '../../../test/leadWorkspaceHarness'
import crmApi from '../../../api/crmApi'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace({
  villeStatut: vi.fn(() => Promise.resolve({ data: { statut: 'connue' } })),
}))

installerHooksLeadWorkspace()

const FICHE = {
  id: 1, nom: 'El Exemple', prenom: 'Yasmine', stage: 'CONTACTED', is_archived: false,
  telephone: '0612345678', lock_version: 1, devis: [],
  devis_auto: {
    pret: true, manquants: [], message: null,
    catalogue_ci: { pret: false, manquants: ['Coffret DC (fiche produit)', 'Comptage (fiche produit)'] },
  },
}

async function ouvrir(auth) {
  serveurFichesVersionnees({ ...FICHE })
  renderAvecConfirmation({ ...FICHE }, auth)
  await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
  return screen.findByTestId('lw-identity-rail')
}

describe('Devis automatique bloqué par des prix manquants', () => {
  it.each([
    ['administrateur', { role: 'admin' }],
    ['directeur', { role: 'responsable', role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'crm_modifier'] }],
  ])('%s : dit où régler, avec les liens, en une seule phrase', async (_, auth) => {
    const rail = await ouvrir(auth)
    await waitFor(() => expect(rail).toHaveTextContent(
      '2 postes sans prix — à régler dans Paramètres (prestations) ou Produits (articles).',
    ))
    // Le réglage n’est dit qu’une fois, jamais sur une seconde ligne.
    expect(rail.textContent.match(/à régler|Régler dans/gi)).toHaveLength(1)
    expect(rail).not.toHaveTextContent('par l’administrateur')
    expect(rail).not.toHaveTextContent('par l\'administrateur')
    expect(within(rail).getByRole('link', { name: 'Paramètres' })).toHaveAttribute('href', '/parametres')
    expect(within(rail).getByRole('link', { name: 'Produits' })).toHaveAttribute('href', '/stock')
  })

  it('commercial : la phrase reste, sans lien vers un réglage', async () => {
    const rail = await ouvrir({ role: 'normal', role_nom: 'Commercial', permissions: ['crm_modifier'] })
    await waitFor(() => expect(rail).toHaveTextContent('2 postes sans prix — à régler par l\'administrateur'))
    expect(within(rail).queryByRole('link', { name: 'Paramètres' })).toBeNull()
  })
})
