/* « Ne plus contacter » annule la relance prévue : la fiche le demande, le dit, laisse revenir en arrière. */
import '../../../test/ficheSansDevis'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { installerHooksLeadWorkspace, mockMatchMedia } from '../../../test/leadWorkspaceMocks'
import { renderAvecConfirmation, serveurFichesVersionnees } from '../../../test/leadWorkspaceHarness'
import crmApi from '../../../api/crmApi'
import { toastWithUndo } from '../../../lib/toast'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace({
  villeStatut: vi.fn(() => Promise.resolve({ data: { statut: 'connue' } })),
}))
vi.mock('../../../lib/toast', async (orig) => ({ ...(await orig()), toastWithUndo: vi.fn() }))

installerHooksLeadWorkspace()

const FICHE = {
  id: 1, nom: 'El Exemple', prenom: 'Yasmine', stage: 'CONTACTED', is_archived: false,
  telephone: '0612345678', ne_plus_contacter: false, lock_version: 1,
}
const ETAPE = {
  ...exempleContrat('crm', 'relance_etape_v2').results[0],
  id: 7, statut: 'a_faire', canal: 'appel', libelle: 'Deuxième appel', due_date: '2099-01-12',
}

async function ouvrir(surcharge = {}) {
  const lead = { ...FICHE, ...surcharge }
  const serveur = serveurFichesVersionnees(lead)
  crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { count: 1, results: [ETAPE] } })
  renderAvecConfirmation(lead, { role: 'admin' })
  await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
  await screen.findByTestId('lw-identity-rail')
  return serveur
}
const choisir = async (nom) => {
  const bandeau = screen.getByTestId('lw-bandeau')
  await userEvent.click(within(bandeau).getByRole('button', { name: "Plus d'actions" }))
  await userEvent.click(await screen.findByRole('menuitem', { name: nom }))
}

describe('« Ne plus contacter » depuis le menu', () => {
  it('demande d’abord, en nommant la relance qui sera perdue ; « Annuler » n’écrit rien', async () => {
    const serveur = await ouvrir()
    await choisir('Ne plus contacter')
    const question = await screen.findByRole('alertdialog')
    expect(question).toHaveTextContent('El Exemple')
    expect(question).toHaveTextContent('Deuxième appel')
    expect(question).toHaveTextContent(/ne la rétablira pas/)
    await userEvent.click(within(question).getByRole('button', { name: 'Annuler' }))
    expect(serveur.patchs).toEqual([])
  })

  it('confirmé : enregistré tout de suite, avec un message et un « Annuler »', async () => {
    const serveur = await ouvrir()
    await choisir('Ne plus contacter')
    const question = await screen.findByRole('alertdialog')
    await userEvent.click(within(question).getByRole('button', { name: 'Ne plus contacter' }))
    await waitFor(() => expect(toastWithUndo).toHaveBeenCalled())
    expect(serveur.fiche().ne_plus_contacter).toBe(true)
    const [{ message, description, onUndo }] = toastWithUndo.mock.calls[0]
    expect(message).toContain('ne plus contacter')
    expect(description).toContain('Deuxième appel')
    onUndo()
    await waitFor(() => expect(serveur.fiche().ne_plus_contacter).toBe(false))
  })

  it.each([['ordinateur', false], ['téléphone', true]])('%s : pendant le blocage, « Appeler » reste, sans or', async (_, mobile) => {
    mockMatchMedia(mobile)
    await ouvrir({ ne_plus_contacter: true })
    const boutons = await screen.findAllByRole('button', { name: /Appeler/, hidden: true })
    const dores = document.querySelectorAll('.cs-action__principal--dore, .lw-pouce--appeler')
    expect(boutons.length).toBeGreaterThan(0)
    expect(dores).toHaveLength(0)
  })
})

describe('« Ne plus contacter » depuis la case du Suivi commercial', () => {
  const cocher = async () => {
    const caseOpposition = await screen.findByRole('checkbox', { name: 'Ne plus contacter', hidden: true })
    await userEvent.click(caseOpposition)
    return caseOpposition
  }

  it('demande la même confirmation que le menu ; « Annuler » n’écrit rien et la case reste décochée', async () => {
    const serveur = await ouvrir()
    const caseOpposition = await cocher()
    const question = await screen.findByRole('alertdialog')
    expect(question).toHaveTextContent('Deuxième appel')
    expect(question).toHaveTextContent(/ne la rétablira pas/)
    await userEvent.click(within(question).getByRole('button', { name: 'Annuler' }))
    expect(caseOpposition).not.toBeChecked()
    expect(serveur.patchs).toEqual([])
  })

  it('confirmé : le même enregistrement immédiat et le même « Annuler » que le menu', async () => {
    const serveur = await ouvrir()
    await cocher()
    const question = await screen.findByRole('alertdialog')
    await userEvent.click(within(question).getByRole('button', { name: 'Ne plus contacter' }))
    await waitFor(() => expect(toastWithUndo).toHaveBeenCalled())
    expect(serveur.fiche().ne_plus_contacter).toBe(true)
    toastWithUndo.mock.calls[0][0].onUndo()
    await waitFor(() => expect(serveur.fiche().ne_plus_contacter).toBe(false))
  })
})
