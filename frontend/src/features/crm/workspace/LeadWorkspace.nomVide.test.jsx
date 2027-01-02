/* Nom vidé : l'avis se pose sous le corps (rien ne saute), et rien n'est proposé à renvoyer. */
import '../../../test/ficheSansDevis'
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import { renderAvecConfirmation, serveurFichesVersionnees } from '../../../test/leadWorkspaceHarness'
import crmApi from '../../../api/crmApi'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace({
  villeStatut: vi.fn(() => Promise.resolve({ data: { statut: 'connue' } })),
}))

installerHooksLeadWorkspace()

const FICHE = { id: 1, nom: 'El Exemple', stage: 'CONTACTED', is_archived: false, telephone: '0612345678', lock_version: 1 }

describe('Nom vidé', () => {
  it('l’avis est après le corps de la fiche, « Non enregistré » reste sans « Réessayer »', async () => {
    const serveur = serveurFichesVersionnees({ ...FICHE })
    renderAvecConfirmation({ ...FICHE }, { role: 'admin' })
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
    await screen.findByTestId('lw-identity-rail')
    const nom = await waitFor(() => {
      const champ = document.querySelector('#lf-nom')
      expect(champ).not.toBeNull()
      return champ
    })
    fireEvent.change(nom, { target: { value: '' } })
    fireEvent.blur(nom)
    const titre = await screen.findByText('1 champ à corriger', undefined, { timeout: 4000 })
    const corps = document.querySelector('.lw-body')
    expect(corps.compareDocumentPosition(titre) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(corps.contains(titre)).toBe(false)
    await waitFor(() => expect(document.querySelector('.lw-etat')).toHaveTextContent('Non enregistré'))
    expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull()
    expect(serveur.patchs).toEqual([])
  })
})
