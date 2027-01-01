import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import DevisTab from './DevisTab'
import { dateRelanceJ3 } from './devisTabLogique'
import { toast } from '../../../ui'
import { leadState, ouvrirEnvoi, installerHooksDevisTab } from '../../../test/devisTabHarness'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

/* ACAL1243 — sorti de `DevisTab.test.jsx` (fichier gelé, C20) : presse-papier
   refusé APRÈS l'envoi. Même harnais que ce fichier (mêmes mocks d'API, même
   `renderTab`, même `ouvrirEnvoi`), réduit à ce que ce cas lit. */

const { shareLinkDevis, updateLead, getLead } = vi.hoisted(() => ({
  // L5F-280 — la fiche relue juste avant de poser la relance, et son écriture.
  updateLead: vi.fn(() => Promise.resolve({ data: {} })),
  getLead: vi.fn(() => Promise.resolve({ data: {} })),
  // L5/L-NIV-UI/L-INTPREV — mint/réutilisation du ShareLink (format de POST .../share-link/).
  shareLinkDevis: vi.fn(() => Promise.resolve({
    data: {
      token: 'tok-abc', path: '/proposition/karim/tok-abc',
      token_interne: 'tok-int-xyz', path_interne: '/proposition/karim/tok-int-xyz',
      niveau: 'standard', otp_lecture: false,
    },
  })),
}))
vi.mock('../../../api/ventesApi', async () => ({
  default: {
    apercuFacturerVente: vi.fn(), shareLinkDevis,
    getOffresTaillesDevis: vi.fn(() => Promise.resolve({ data: { editable: false } })),
    reviserDevis: vi.fn(() => Promise.resolve({ data: { id: 99, reference: 'DEV-V2' } })),
    envoyerEmailDevis: vi.fn(() => Promise.resolve({ data: { statut: 'envoye' } })),
    // AGEN12 — la conception servie du lead (aucune par défaut : rien à dire).
    getConceptionLead: vi.fn(() => Promise.reject(new Error('conception_absente'))),
    ...(await import('../../../test/mocksVentesEcrans.js')).gestesFactureVente(),
  },
}))
vi.mock('../../../utils/pdfBlob', async (orig) => (await import('../../../test/mocksVentesEcrans.js')).pdfBlobSansOuverture(await orig()))
vi.mock('../../../api/installationsApi', () => ({ default: { createFromDevis: vi.fn() } }))
vi.mock('../../../api/stockApi', () => ({
  default: { getProduits: vi.fn(() => Promise.resolve({ data: { results: [], count: 0, next: null } })) },
}))
vi.mock('../../../api/crmApi', () => ({
  default: {
    whatsappDevis: vi.fn(() => Promise.resolve({ data: {} })),
    whatsappDevisApercu: vi.fn(),
    noterLead: vi.fn(() => Promise.resolve({ data: {} })),
    updateLead,
    getLead,
    getLeadSalleVenteAnalytics: () => Promise.resolve({ data: null }),
  },
}))



function renderTab(props = {}) {
  return render(
    <MemoryRouter>
      <DevisTab
        state={leadState()}
        onAction={vi.fn()}
        wa={{ selected: [], langue: 'fr', preview: null }}
        onWaToggle={vi.fn()} onWaLangue={vi.fn()} onWaPreview={vi.fn()} onWaReset={vi.fn()}
        {...props}
      />
    </MemoryRouter>,
  )
}


installerHooksDevisTab()

describe('L5 — Page client / WhatsApp / Aperçu interne (par devis, via le dialogue d’envoi)', () => {
  const devis1 = {
    id: 1, reference: 'DEV-1', statut: 'envoye', total_ttc: '5000',
    date_creation: '2026-01-01', chantier: null,
  }

  it('ACAL1243 — presse-papier refusé après l’envoi : « Devis envoyé — copiez le lien ci-dessous », lien montré, aucune erreur de lien/connexion même si le rafraîchissement échoue', async () => {
    const user = userEvent.setup()
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn(() => Promise.reject(new Error('NotAllowedError'))) },
      configurable: true, writable: true,
    })
    const onAction = vi.fn(() => Promise.reject(new Error('La connexion a expiré')))
    renderTab({ state: leadState({ devis: [devis1] }), onAction })
    await ouvrirEnvoi(user, { avance: false })
    await user.click(screen.getByRole('button', { name: /Copier le lien/ }))
    expect(await screen.findByTestId('envoi-lien-client'))
      .toHaveValue('https://taqinor.ma/proposition/karim/tok-abc')
    expect(await screen.findByText(/Devis envoyé — copiez le lien ci-dessous/)).toBeInTheDocument()
    await waitFor(() => expect(onAction).toHaveBeenCalledWith('refresh'))
    expect(screen.queryByText(/Lien de la page client indisponible|La connexion a expiré/)).toBeNull()
  })
})

// Placé ici : `DevisTab.test.jsx` est gelé (C20), même harnais.
describe('A3-02 — fiche d’exemple : la section devis porte le repère de chacun de ses gestes', () => {
  it('les trois repères sur la fiche d’exemple, aucun ailleurs', () => {
    const repere = (nom) => screen.getByRole('button', { name: nom }).getAttribute('data-aide')
    // A4-10 — devis automatique prêt : « premier devis » désigne le bouton qui aboutit en un geste.
    const gestes = () => [repere('Devis automatique'), repere(/Aperçu interne/), repere(/Envoyer au client/)]
    const devis = [{ id: 1, reference: 'DEV-2026-001', statut: 'brouillon', total_ttc: '15000', date_creation: '2026-01-05' }]
    const { unmount } = renderTab({ state: leadState({ devis, exemple: true }) })
    expect(gestes()).toEqual(['geste-creer-devis', 'geste-voir-pdf-devis', 'geste-envoyer-devis'])
    unmount()
    const autre = renderTab({ state: leadState({ devis }) })
    expect(gestes()).toEqual([null, null, null])
    autre.unmount()
    // Pas prêt : le repère reste sur l’édition complète, seul chemin ouvert.
    renderTab({ state: leadState({ exemple: true, devis_auto: { pret: false, manquants: [] } }) })
    expect(repere(/Nouveau devis \(édition complète\)/)).toBe('geste-creer-devis')
  })
})

const RAISON_OPPOSE = 'Ce client ne veut plus être contacté : pas de message WhatsApp.'

describe('D-CHL5-61 — client qui ne veut plus être contacté : l’onglet Devis', () => {
  const devis1 = {
    id: 1, reference: 'DEV-1', statut: 'envoye', total_ttc: '5000',
    date_creation: '2026-01-01', chantier: null,
  }
  const oppose = (devis, plus = {}) => leadState({ devis: [devis], ne_plus_contacter: true, ...plus })

  it('envoi groupé : ni case, ni bouton, ni aperçu ; la raison s’affiche', () => {
    renderTab({
      state: oppose(devis1),
      wa: { selected: [1], langue: 'fr', preview: { message: 'Bonjour', links: [], wa_url: 'https://wa.me/1' } },
    })
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /pour WhatsApp/ })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText(RAISON_OPPOSE)).toBeInTheDocument()
  })

  it('« Envoyer au client » : plus de WhatsApp, e-mail et copie du lien restent', async () => {
    const user = userEvent.setup()
    renderTab({ state: oppose(devis1, { email: 'karim@ex.ma' }) })
    await ouvrirEnvoi(user, { avance: false })
    const boite = within(screen.getByRole('dialog'))
    expect(boite.queryByRole('button', { name: 'WhatsApp' })).toBeNull()
    expect(boite.getByTestId('envoi-canaux-indisponibles').textContent).toBe(RAISON_OPPOSE)
    expect(boite.getByRole('button', { name: /E-mail/ })).toBeEnabled()
    expect(boite.getByRole('button', { name: /Copier le lien/ })).toBeEnabled()
  })

  it('facture : « WhatsApp » disparaît avec sa raison, « E-mail » reste', () => {
    const ex = exempleContrat('ventes', 'vente_etat', 'exemple_acompte_paye_solde_a_faire')
    renderTab({ state: oppose({ ...devis1, id: ex.id, reference: ex.reference, statut: 'accepte', vente: ex.vente }) })
    const facture = within(screen.getByTestId('facture-vente-118'))
    expect(facture.queryByRole('button', { name: 'WhatsApp' })).toBeNull()
    expect(facture.getByText(RAISON_OPPOSE)).toBeInTheDocument()
    expect(facture.getByRole('button', { name: 'E-mail' })).toBeInTheDocument()
  })
})

describe('L5F-280 — relance J+3 posée à l’envoi, sans moteur de fiche', () => {
  const devis1 = {
    id: 1, reference: 'DEV-1', statut: 'brouillon', total_ttc: '5000',
    date_creation: '2026-01-01', chantier: null,
  }

  // Sans moteur de fiche (`onAction` absent) : l'envoi relit la fiche et envoie la version.
  const envoyerAvecRelance = async () => {
    const user = userEvent.setup()
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn(() => Promise.resolve()) }, configurable: true, writable: true,
    })
    updateLead.mockClear()
    renderTab({ state: leadState({ devis: [devis1] }), onAction: undefined })
    await ouvrirEnvoi(user, { avance: false })
    await user.click(screen.getByRole('checkbox', { name: 'Proposer une relance J+3' }))
    await user.click(screen.getByRole('button', { name: /Copier le lien/ }))
  }

  it('L5F-280 : la relance part avec la version de la fiche relue', async () => {
    getLead.mockResolvedValueOnce({ data: { lock_version: 4, relance_date: null } })
    await envoyerAvecRelance()
    await waitFor(() => expect(updateLead).toHaveBeenCalledWith(7, { relance_date: dateRelanceJ3(), lock_version: 4 }))
  })

  it('L5F-280 : une date posée entre-temps par un collègue n’est pas écrasée', async () => {
    getLead.mockResolvedValueOnce({ data: { lock_version: 5, relance_date: '2026-11-20' } })
    await envoyerAvecRelance()
    expect(await screen.findByText(/Relance déjà planifiée le .* conservée/)).toBeInTheDocument()
    expect(updateLead).not.toHaveBeenCalled()
  })

  it('L5F-280 : refus 409, dit en clair, rien n’est annoncé planifié', async () => {
    const erreur = vi.spyOn(toast, 'error')
    getLead.mockResolvedValueOnce({ data: { lock_version: 4 } })
    updateLead.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'La fiche a changé.' } } })
    await envoyerAvecRelance()
    await waitFor(() => expect(erreur).toHaveBeenCalledWith('Relance non planifiée : La fiche a changé.'))
    expect(screen.queryByText(/Relance planifiée le/)).toBeNull()
    erreur.mockRestore()
  })
})
