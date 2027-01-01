// Nouveau fichier car : les deux entrées de « Relancer la cadence » face au 409 : la confirmation et la colonne
// d'identité y sont simulées.
// L5F-213 — « Relancer la cadence » a deux entrées (menu « ⋯ » de la fiche et
// section Suivi commercial) : un 409 du serveur pose la MÊME question des deux
// côtés (même texte, mêmes boutons, même suite). Réponses et corps = contrat
// COMMITTÉ `apps/crm/contract_samples/lead_relance_initialiser.json`.
import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent, waitFor, within } from '@testing-library/react'
import { installerHooksLeadWorkspace, LEAD_A, ouvrirGroupe } from '../../../test/leadWorkspaceMocks'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { documentContrat } from '../../../test/fixtures/contractSamples'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui/confirm'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace({ initialiserRelance: vi.fn(), getLeadPhotoToit: vi.fn(() => Promise.resolve({ data: {} })) }))
vi.mock('../../../ui/confirm', async (importOriginal) => {
  const reel = await importOriginal()
  return { ...reel, toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(), dismiss: vi.fn() }) }
})
vi.mock('./IdentityRail', async () => (await import('../../../test/leadWorkspaceMocks'))
  .identityRailMock([[['relance-cadence'], 'Menu relance']]))

const CONTRAT = documentContrat('crm', 'lead_relance_initialiser')
const refus = (status, data) => Promise.reject({ response: { status, data } })

installerHooksLeadWorkspace()

async function ouvrir() {
  renderLeadWorkspace({ lead: LEAD_A })
  await ouvrirGroupe('origine')
  return screen.findByTestId('lf-relance-cadence')
}
const question = () => screen.findByTestId('lf-relance-confirmation')
const boutons = (el) => within(el).getAllByRole('button', { hidden: true }).map((b) => b.textContent)
// Les `id` générés diffèrent d'un montage à l'autre : on compare le visible.
const texte = (el) => el.textContent

describe('L5F-213 — un 409 pose la même question depuis le menu et la section', () => {
  it('même texte, mêmes boutons', async () => {
    crmApi.initialiserRelance.mockImplementation(() => refus(409, CONTRAT.exemple))
    const boutonSection = await ouvrir()

    fireEvent.click(boutonSection)
    const depuisSection = await question()
    const attendu = { texte: texte(depuisSection), boutons: boutons(depuisSection) }
    fireEvent.click(within(depuisSection).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByTestId('lf-relance-confirmation')).toBeNull())

    fireEvent.click(screen.getByRole('button', { name: 'Menu relance', hidden: true }))
    const depuisMenu = await question()
    expect(depuisMenu).toHaveAttribute('role', 'alertdialog')
    expect(texte(depuisMenu)).toBe(attendu.texte)
    expect(boutons(depuisMenu)).toEqual(attendu.boutons)
    expect(depuisMenu).toHaveTextContent(CONTRAT.exemple.erreurs.confirmer_remplacement[0])
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('même suite : motif, confirmation, succès, question fermée', async () => {
    crmApi.initialiserRelance
      .mockImplementationOnce(() => refus(409, CONTRAT.exemple))
      .mockImplementation(() => Promise.resolve({ data: [{ id: 1 }] }))
    await ouvrir()
    fireEvent.click(screen.getByRole('button', { name: 'Menu relance' }))
    const q = await question()
    const confirmer = within(q).getByTestId('lf-relance-confirmer')
    expect(confirmer).toBeDisabled()
    fireEvent.change(within(q).getByTestId('lf-remplacement-motif'), {
      target: { value: CONTRAT.corps_confirme.motif },
    })
    fireEvent.click(confirmer)
    await waitFor(() => expect(crmApi.initialiserRelance).toHaveBeenLastCalledWith(
      1, CONTRAT.corps_confirme, { suppressErrorToast: true }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Cadence relancée.'))
    await waitFor(() => expect(screen.queryByTestId('lf-relance-confirmation')).toBeNull())
  })

  it('un autre refus se dit une fois, sans question', async () => {
    crmApi.initialiserRelance.mockImplementation(() => refus(403, {}))
    await ouvrir()
    fireEvent.click(screen.getByRole('button', { name: 'Menu relance' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('lf-relance-confirmation')).toBeNull()
  })
})
