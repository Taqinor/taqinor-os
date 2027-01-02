// Nouveau fichier car : règle d'étape et validation à la création jugées fiche montée avec le vrai dialogue de
// confirmation.
import { describe, it, expect, vi } from 'vitest'
import { renderAvecConfirmation, renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import crmApi from '../../../api/crmApi'
import { SIGNED_STAGE } from '../stages'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import LeadWorkspace from './LeadWorkspace'

/* L5F-201 — comportement de la fiche AVANT de sortir la règle d'étape et la
   validation de création dans des fichiers purs : question posée en quittant
   « Signé » et erreurs affichées à la création. */
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('./IdentityRail', async () => {
  const etapes = await import('../stages')
  return (await import('../../../test/leadWorkspaceMocks')).identityRailMock([
    [['change-stage', etapes.COLD_STAGE], 'vers-froid'],
  ])
})
vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace({
  getLeadPhotoToit: () => Promise.resolve({ data: { visite_id: null, url: null, texture_calage: null } }),
}))

installerHooksLeadWorkspace()

const renderSigne = () => renderAvecConfirmation({ ...LEAD_A, stage: SIGNED_STAGE })

// Le recul ordinaire (question, « Ramener », « Annuler ») est déjà figé par
// LeadWorkspace.shortcuts.test.jsx (« LW16 — reculer d’étape se confirme »).
describe('L5F-201 — quitter « Signé »', () => {
  it('vers Froid : refus dit tout de suite, avec quoi faire ; ni confirmation, ni raison, ni écriture', async () => {
    renderSigne()
    fireEvent.click(screen.getByText('vers-froid'))
    const dialogue = await screen.findByRole('alert')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Raison de mise au Froid' })).not.toBeInTheDocument()
    expect(dialogue).toHaveTextContent('Cette fiche est signée : elle ne passe pas au Froid.')
    expect(dialogue).toHaveTextContent('Revenez d’abord sur la signature en choisissant une autre étape.')
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })
})

describe('L5F-201 — validation à la création', () => {
  const saisir = (id, value) => fireEvent.change(document.querySelector(id), { target: { value } })
  const soumettre = () => fireEvent.submit(document.getElementById('lw-create-form'))

  it('nom vide, e-mail invalide : les deux erreurs s’affichent, rien n’est créé', async () => {
    renderLeadWorkspace()
    saisir('#lf-email', 'pas-un-email')
    soumettre()
    expect(await screen.findByText('Nom requis')).toBeInTheDocument()
    expect(screen.getByText('Email invalide')).toBeInTheDocument()
    expect(crmApi.createLead).not.toHaveBeenCalled()
  })

  it('perdu sans motif : le motif est exigé, rien n’est créé', async () => {
    renderLeadWorkspace()
    saisir('#lf-nom', 'Essai')
    saisir('#lf-telephone', '0600000000')
    fireEvent.click(screen.getByRole('checkbox', { name: /Perdu/ }))
    soumettre()
    expect(await screen.findByText('Indiquez le motif de perte')).toBeInTheDocument()
    expect(crmApi.createLead).not.toHaveBeenCalled()
  })
})
