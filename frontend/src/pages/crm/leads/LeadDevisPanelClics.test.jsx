// V-E-18 — « Le chemin "fiche lead → devis → WhatsApp" reste à 4 clics, 0 champ,
// 0 changement de page. » Les vrais écrans (onglet Devis, panneau, boîte d'envoi)
// reliés comme dans LeadWorkspace, API mockées ; chaque clic passe par `cliquer`.
// Le 4e clic est l'envoi DANS WhatsApp, hors de l'ERP : compté, pas joué.
// Run : npx vitest run src/pages/crm/leads/LeadDevisPanelClics.test.jsx
import { useState } from 'react'
import { it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation } from 'react-router-dom'
import ConfirmProvider from '../../../providers/ConfirmProvider'
import { makeStoreGenerateur } from '../../../test/generateurEmbarque'
import { leadState } from '../../../test/devisTabHarness'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/ventesApi', async () => (await import('../../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../../api/crmApi', async () => (await import('../../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../../api/stockApi', async () => (await import('../../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../../features/ventes/autoQuote', async (original) => ({
  ...(await original()), createAutoQuote: vi.fn(),
}))

// Le dessin du PDF (pdf.js) n'existe pas sous jsdom ; il n'entre dans aucun clic.
vi.mock('../../../features/ventes/PdfCanvas', () => ({ default: () => null }))

import ventesApi from '../../../api/ventesApi'
import * as autoQuote from '../../../features/ventes/autoQuote'
import DevisTab from '../../../features/crm/workspace/DevisTab'
import LeadDevisPanel from './LeadDevisPanel'

const ENVOI_DANS_WHATSAPP = 1
const etat = leadState()

function FicheLead() {
  const [mode, setMode] = useState(null)
  return (
    <>
      <output data-testid="adresse">{useLocation().pathname}</output>
      <DevisTab state={etat} wa={{ selected: [], langue: 'fr', preview: null }} onAction={(nom, intention) => nom === 'open-devis' && setMode(intention?.mode ?? intention)} />
      {mode && <LeadDevisPanel lead={etat.server} mode={mode} onClose={() => setMode(null)} onDevisChanged={() => {}} />}
    </>
  )
}

beforeEach(() => {
  const devis = { ...exempleContrat('ventes', 'devis_modifiabilite', 'exemple_brouillon'), id: 42 }
  autoQuote.createAutoQuote.mockResolvedValue({ devis, alertes: [] })
  ventesApi.creerDevisAuto.mockResolvedValue({ data: { devis, ...devis, alertes: [] } })
  ventesApi.getDevisById.mockResolvedValue({ data: devis })
  ventesApi.getProposalPdf.mockResolvedValue({ data: new Blob(['%PDF-1.4'], { type: 'application/pdf' }) })
  ventesApi.shareLinkDevis.mockResolvedValue({ data: { token: 'tok', path: '/proposition/karim/tok', niveau: 'standard' } })
  window.URL.createObjectURL = vi.fn(() => 'blob:pdf')
  window.URL.revokeObjectURL = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
})

it('fiche lead → devis → WhatsApp : 4 clics, 0 champ, 0 changement de page', async () => {
  const user = userEvent.setup()
  const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
  const saisies = vi.fn()
  document.addEventListener('input', saisies)
  let clics = 0
  const cliquer = async (bouton) => { clics += 1; await user.click(bouton) }
  render(
    <Provider store={makeStoreGenerateur({ permissions: ['devis_creer'] })}>
      <MemoryRouter initialEntries={['/crm/leads/7']}><ConfirmProvider><FicheLead /></ConfirmProvider></MemoryRouter>
    </Provider>,
  )
  await cliquer(screen.getByRole('button', { name: 'Devis automatique' }))
  await cliquer(await screen.findByTestId('ldp-envoyer'))
  await cliquer(await screen.findByRole('button', { name: 'WhatsApp' }))
  await waitFor(() => expect(ouvrir).toHaveBeenCalledWith(expect.stringMatching(/wa\.me|whatsapp/), '_blank', 'noopener'))
  expect(clics + ENVOI_DANS_WHATSAPP).toBe(4)
  expect(saisies).not.toHaveBeenCalled()
  expect(screen.getByTestId('adresse')).toHaveTextContent('/crm/leads/7')
  document.removeEventListener('input', saisies)
})
