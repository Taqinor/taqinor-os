import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../../api/axios'
import ConfirmProvider from '../../providers/ConfirmProvider'
import VirementEffectue from '../portail/client/VirementEffectue'
import DevisDossier from '../portail/dossier/DevisDossier'
import PortailClientSav from '../portail/client/PortailClientSav'
import InterventionRapportPublicPage from '../../pages/installations/InterventionRapportPublicPage'
import InterventionSuiviPublicPage from '../../pages/installations/InterventionSuiviPublicPage'
import TicketSuiviPage from '../../pages/sav/TicketSuiviPage'
import { Card } from '../../ui'
import { SANS_REPONSE } from './envoi'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(() => Promise.resolve({ data: {} })) } }))

const ouvrir = (page) => render(
  <MemoryRouter initialEntries={['/p/tok']}>
    <ConfirmProvider><Routes><Route path="/p/:token" element={page} /></Routes></ConfirmProvider>
  </MemoryRouter>)

beforeEach(() => { sessionStorage.clear(); vi.clearAllMocks() })

describe('A11Y — pages par lien', () => {
  it.each([['suivi', <InterventionSuiviPublicPage key="s" />], ['compte rendu', <InterventionRapportPublicPage key="r" />], ['ticket', <TicketSuiviPage key="t" />]])(
    'A11Y-1 : lien mort (%s) — un seul contenu principal, un titre de niveau 1', async (...[, page]) => {
      api.get.mockRejectedValue({ response: { status: 404, data: {} } })
      ouvrir(page)
      expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
      expect(screen.getAllByRole('main')).toHaveLength(1)
    })

  it('A11Y-2 : ouvrir un formulaire y met le clavier ; annuler le rend au bouton ; jamais au chargement', () => {
    const devis = { id: 2, reference: 'DEV-2', statut: 'envoye', url: null, repondable: true, reponse: null }
    render(<DevisDossier token="a" devis={[devis]} onRepondu={() => {}} />)
    expect(document.body).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Demander une modification' }))
    expect(screen.getByRole('textbox')).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.getByRole('button', { name: 'Demander une modification' })).toHaveFocus()
  })

  it('A11Y-3 : le bouton du virement nomme sa facture', () => {
    render(<VirementEffectue facture={{ id: 1, reference: 'FAC-1', montant_du: '1200.00' }} onAnnonce={() => {}} />)
    expect(screen.getByRole('button', { name: 'J’ai effectué le virement de la facture FAC-1' })).toBeInTheDocument()
  })

  it('A11Y-4 : une carte de liste est un élément de liste', () => {
    render(<ul><Card as="li">a</Card></ul>)
    expect(screen.getByRole('listitem')).toHaveTextContent('a')
  })
})

it('RES-6 : demande SAV du portail sans réponse — on le dit, et la page rechargée garde le texte', async () => {
  api.get.mockResolvedValue({ data: { results: [] } })
  api.post.mockRejectedValueOnce(new Error('Network Error'))
  const { unmount } = ouvrir(<PortailClientSav />)
  fireEvent.change(await screen.findByLabelText('Sujet'), { target: { value: 'Onduleur muet' } })
  fireEvent.click(screen.getByRole('button', { name: 'Envoyer la demande' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(SANS_REPONSE))
  unmount()
  ouvrir(<PortailClientSav />)
  expect(await screen.findByLabelText('Sujet')).toHaveValue('Onduleur muet')
})
