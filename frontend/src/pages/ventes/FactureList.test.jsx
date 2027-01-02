import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, cleanup, render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import CONTRAT_VENTE from '../../../../backend/django_core/apps/facturation/contract_samples/facture_situation_vente.json'
import CONTRAT_FACTURE from '../../../../backend/django_core/apps/facturation/contract_samples/facture_encaissable.json'

// AFAC26 — les réponses simulées du lien de paiement sont LUES dans le contrat
// partagé `lien_paiement.json` (AFAC20), plus un payload inventé.
const CONTRAT_LIEN = JSON.parse(readFileSync(join(
  dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'backend',
  'django_core', 'apps', 'facturation', 'contract_samples', 'lien_paiement.json'), 'utf8')).exemple
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), message: vi.fn(), info: vi.fn() }))
vi.mock('../../ui/Toaster', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: toastMock }
})

// WR2b — la liste des factures ne doit toucher aucun réseau pendant le test :
// on neutralise le thunk de chargement (le composant le dispatche au montage).
vi.mock('../../features/ventes/store/ventesSlice', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    fetchFactures: () => ({ type: 'ventes/fetchFactures/noop' }),
  }
})

// WR2b — espionne lienPaiementFacture / dgiExportFacture / dgiConformiteFacture
// / bulkFactures (le pouvoir de la liste factures complétant WR2).
vi.mock('../../api/ventesApi', async (importOriginal) =>
  (await import('../../test/etendreApi')).etendreApi(importOriginal, {
    lienPaiementFacture: vi.fn(() => Promise.resolve({
      // montant figé à la création ≠ montant_a_payer : l'écran annonce le second.
      data: { ...CONTRAT_LIEN, montant: '5000.00', montant_a_payer: '900.00' },
    })),
    dgiExportFacture: vi.fn(() => Promise.resolve({
      data: new Blob(['<xml/>'], { type: 'application/xml' }),
    })),
    dgiConformiteFacture: vi.fn(() => Promise.resolve({ data: { conforme: true, problemes: [] } })),
    // VNT46 — quittance d'UN paiement (GET paiements/<id>/recu-pdf/).
    recuPdfPaiement: vi.fn(() => Promise.resolve({
      data: new Blob(['%PDF'], { type: 'application/pdf' }),
      headers: { 'content-disposition': 'inline; filename="Quittance_REC-1.pdf"' },
    })),
    bulkFactures: vi.fn(() => Promise.resolve({
      data: { 1: { ok: true, detail: 'Émise.' } },
    })),
    // La fiche à côté de la liste : détail et relances.
    getFacture: vi.fn(() => Promise.resolve({ data: {} })),
    getRelancesFacture: vi.fn(() => Promise.resolve({ data: [] })),
    relancerFacture: vi.fn(() => Promise.resolve({ data: {} })),
    libererRetenueFacture: vi.fn(),
    getEcartBalanceAgee: vi.fn(() => Promise.resolve({ data: null })),
    patchFacture: vi.fn(() => Promise.resolve({ data: { id: 121 } })),
  }))

vi.mock('../../api/parametresApi', async (importOriginal) =>
  (await import('../../test/mocksVentesEcrans.js')).parametresApiProfil(await importOriginal(), { dgi_export_actif: false }))

// WIR21 — vues sauvegardées côté serveur (remplace le localStorage FG11).
vi.mock('../../api/importApi', () => ({ default: { exportList: vi.fn(() => Promise.resolve({ data: new Blob() })) } }))
vi.mock('../../api/uxviewsApi', async () =>
  (await import('../../test/mocksVentesEcrans.js')).uxviewsApiVide({ id: 1, ecran: 'ventes.factures' }))

vi.mock('../../api/axios', async () => (await import('../../test/mocksFicheFacture.js')).axiosVide())
const ecran = vi.hoisted(() => ({ telephone: false }))
vi.mock('../../hooks/useEstTelephone', () => ({ default: () => ecran.telephone }))

import api from '../../api/axios'
import FactureList from './FactureList'
import { confirmationEmission } from '../../features/ventes/confirmationEmission'
import ventesApi from '../../api/ventesApi'
import parametresApi from '../../api/parametresApi'
import uxviewsApi from '../../api/uxviewsApi'
import importApi from '../../api/importApi'
// ARC53 — FactureList rend son tableau via le moteur `ui/datatable` (useDensity),
// qui EXIGE un <ThemeProvider> dans l'arbre (présent en prod via <Layout>). Ajout
// de wrapper de HARNAIS uniquement — aucune assertion n'est modifiée.
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

// ASEC64 — les gestes d'argent lisent le droit `encaisser` (porté par défaut ici).
function makeStore({ factures = [], loading = false, error = null, role = 'admin', permissions = ['encaisser'] } = {}) {
  return configureStore({
    reducer: {
      ventes: (state = { factures, loading, error }) => state,
      auth: (state = { role, permissions }) => state,
    },
  })
}

function renderList(opts) {
  const store = makeStore(opts)
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/ventes/factures']}>
        <ThemeProvider>
          <FactureList />
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

// Kanban, langue WhatsApp et vues enregistrées vivent sous « Filtres ».
const ouvrirFiltres = async () => fireEvent.click(await screen.findByRole('button', { name: 'Filtres' }))
const payerEnLigne = async (reference) => {
  // Au clavier : `userEvent.setup()` remplacerait le presse-papier simulé par le test.
  const menu = within(screen.getByText(reference).closest('tr')).getByRole('button', { name: /Autres actions/ })
  fireEvent.keyDown(menu, { key: 'Enter' })
  fireEvent.click(await screen.findByRole('menuitem', { name: /Payer en ligne/ }))
}

describe('FactureList — lien profond ?id= ouvert directement', () => {
  it('attend la liste avant de chercher la facture, puis ouvre sa fiche', async () => {
    const f = { id: 77, reference: 'FAC-2026-07-0077', client_nom: 'ACME', statut: 'emise',
      date_emission: '2026-07-01', date_echeance: '2026-08-01', total_ttc: 5000, montant_paye: 0, montant_du: 5000 }
    const base = makeStore({ factures: [] }).getState()
    const store = configureStore({
      reducer: (etat = base, action) => (action.type === 'essai/charge'
        ? { ...etat, ventes: { ...etat.ventes, factures: [f] } } : etat),
      middleware: (d) => d({ serializableCheck: false, immutableCheck: false }),
    })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/ventes/factures?id=77']}>
          <ThemeProvider>
            <FactureList />
          </ThemeProvider>
        </MemoryRouter>
      </Provider>,
    )
    expect(screen.queryByTestId('facture-panneau')).not.toBeInTheDocument()
    act(() => { store.dispatch({ type: 'essai/charge' }) })
    expect(await screen.findByRole('complementary', { name: 'Facture FAC-2026-07-0077' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Factures' })).toBeInTheDocument()
  })
})

const baseFacture = {
  id: 1, reference: 'FAC-2026-07-0001', client_nom: 'ACME', statut: 'emise',
  date_emission: '2026-07-01', date_echeance: '2026-08-01',
  total_ttc: 5000, montant_paye: 0, montant_du: 5000,
}

describe('FactureList — AERR15 : raccourci « a » de la fiche facture', () => {
  it('boîte par-dessus le formulaire : « a » ne génère pas', async () => {
    // AERR15 (C-AERR-013) — mutant : retirer `{ scopeRef }` ⇒ échec.
    const pdf = vi.spyOn(ventesApi, 'genererPdfFacture').mockResolvedValue({ data: {} })
    // Brouillon : « Nouveau client » (la boîte posée par-dessus) n'est actif
    // qu'en brouillon (horsBrouillon ⇒ bouton désactivé).
    const f = { id: 5, reference: 'FAC-AERR15', client_nom: 'ACME', statut: 'brouillon',
      date_emission: '2026-07-01', date_echeance: '2026-08-01', total_ttc: 5000, montant_paye: 0, montant_du: 5000 }
    render(
      <Provider store={makeStore({ factures: [f], permissions: ['encaisser', 'ventes_modifier'] })}>
        <MemoryRouter initialEntries={['/ventes/factures?id=5']}>
          <ThemeProvider><FactureList /></ThemeProvider>
        </MemoryRouter>
      </Provider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Éditer' }))
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: /Nouveau client/ }))
    // La boîte du dessus rend celle du formulaire aria-hidden : on compte les deux.
    await waitFor(() => expect(screen.getAllByRole('dialog', { hidden: true }).length).toBeGreaterThan(1))
    fireEvent.keyDown(document.body, { key: 'a' })
    await new Promise((r) => setTimeout(r, 0))
    expect(pdf).not.toHaveBeenCalled()
    pdf.mockRestore()
  })
})

describe('FactureList — AERR17 : émettre une ligne demande confirmation', () => {
  it('Émettre d\'une ligne brouillon : confirmation nommée, Annuler ⇒ aucune émission', async () => {
    // AERR17 (C-AERR-015) — mutant : retirer le `confirmMsg` ⇒ échec.
    const emettre = vi.spyOn(ventesApi, 'emettreFacture').mockResolvedValue({ data: {} })
    const { ConfirmProvider } = await import('../../providers/ConfirmProvider.jsx')
    const f = { ...baseFacture, id: 12, reference: 'BROUILLON-12', statut: 'brouillon', total_ttc: 5000 }
    render(
      <Provider store={makeStore({ factures: [f] })}>
        <MemoryRouter initialEntries={['/ventes/factures']}>
          <ThemeProvider><ConfirmProvider><FactureList /></ConfirmProvider></ThemeProvider>
        </MemoryRouter>
      </Provider>,
    )
    const row = screen.getByText('BROUILLON-12').closest('tr')
    fireEvent.click(within(row).getByRole('button', { name: /Émettre/ }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('Émettre la facture BROUILLON-12')
    expect(boite).toHaveTextContent('Un numéro légal lui sera attribué.')
    fireEvent.click(within(boite).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(emettre).not.toHaveBeenCalled()
    emettre.mockRestore()
  })
})

describe('FactureList — AERR20 : « Marquer payée sans détail »', () => {
  it('l’aperçu PDF nomme le document : type et référence', async () => {
    const user = userEvent.setup()
    renderList({ factures: [{ ...baseFacture, id: 43, reference: 'FAC-2026-11-0043', fichier_pdf: 'factures/x.pdf' }], permissions: ['encaisser', 'ventes_pdf'] })
    const row = screen.getByText('FAC-2026-11-0043').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Autres actions/ }))
    await user.click(await screen.findByText('Aperçu du PDF'))
    expect(await screen.findByRole('dialog', { name: 'Aperçu — Facture FAC-2026-11-0043' })).toBeInTheDocument()
  })

  it('motif vide : boîte ouverte + erreur sous Motif ; refus serveur : motif gardé', async () => {
    // AERR20 (C-AERR-018) — mutant : remettre `setPayeeSecheMotif('')` avant le test ⇒ échec.
    const marquer = vi.spyOn(ventesApi, 'marquerPayeeFacture')
      .mockRejectedValue({ response: { status: 400, data: { detail: 'Refusé.' } } })
    const user = userEvent.setup()
    renderList({ factures: [{ ...baseFacture, id: 42, reference: 'FAC-2026-11-0042' }] })
    const row = screen.getByText('FAC-2026-11-0042').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Autres actions/ }))
    await user.click(await screen.findByTestId('marquer-payee'))
    const boite = await screen.findByRole('alertdialog')
    await user.click(within(boite).getByRole('button', { name: 'Marquer payée quand même' }))
    expect(within(boite).getByText(/Motif obligatoire/)).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(marquer).not.toHaveBeenCalled()

    await user.type(within(boite).getByLabelText(/Motif/), 'virement hors ERP')
    await user.click(within(boite).getByRole('button', { name: 'Marquer payée quand même' }))
    await waitFor(() => expect(marquer).toHaveBeenCalledWith(42, 'virement hors ERP'))
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled())
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(within(screen.getByRole('alertdialog')).getByLabelText(/Motif/)).toHaveValue('virement hors ERP')
    marquer.mockRestore()
  })
})

describe('FactureList — WIR21 : vues sauvegardées côté serveur', () => {
  it('affiche le bouton « Vues » (ViewsManagerPopover) et charge les vues serveur', async () => {
    renderList({ factures: [baseFacture] })
    await ouvrirFiltres()
    expect(await screen.findByTestId('uxviews-open-btn')).toBeInTheDocument()
    await waitFor(() => expect(uxviewsApi.listSavedViews).toHaveBeenCalledWith('ventes.factures', expect.objectContaining({ page: 1 })))
  })

  it('« Enregistrer cette vue » crée une SavedView serveur (ecran ventes.factures)', async () => {
    const promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('Factures en retard')
    renderList({ factures: [baseFacture] })
    await ouvrirFiltres()
    fireEvent.click(await screen.findByRole('button', { name: /Enregistrer cette vue/ }))
    await waitFor(() => expect(uxviewsApi.createSavedView).toHaveBeenCalledWith(expect.objectContaining({
      ecran: 'ventes.factures', nom: 'Factures en retard', visibilite: 'PERSONNELLE',
    })))
    promptSpy.mockRestore()
  })
})

describe('FactureList — AERR1 : relecture en cours ou ratée après un geste', () => {
  it('relecture rejetée : les lignes restent, avis + Réessayer, boîte Paiement montée', async () => {
    const trois = [1, 2, 3].map((i) => ({ ...baseFacture, id: i, reference: `FAC-AERR1-000${i}` }))
    const base = makeStore({ factures: trois }).getState()
    const store = configureStore({
      reducer: (etat = base, action) => {
        if (action.type === 'essai/relecture') return { ...etat, ventes: { ...etat.ventes, loading: true, error: null } }
        if (action.type === 'essai/rejet') return { ...etat, ventes: { ...etat.ventes, loading: false, error: 'Réseau' } }
        return etat
      },
      middleware: (d) => d({ serializableCheck: false, immutableCheck: false }),
    })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/ventes/factures']}>
          <ThemeProvider><FactureList /></ThemeProvider>
        </MemoryRouter>
      </Provider>,
    )
    const row = screen.getByText('FAC-AERR1-0001').closest('tr')
    fireEvent.click(within(row).getByRole('button', { name: /Encaisser/ }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    act(() => { store.dispatch({ type: 'essai/relecture' }) })
    expect(screen.getByText('FAC-AERR1-0003')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    act(() => { store.dispatch({ type: 'essai/rejet' }) })
    for (const i of [1, 2, 3]) expect(screen.getByText(`FAC-AERR1-000${i}`)).toBeInTheDocument()
    const avis = screen.getByTestId('factures-pas-a-jour')
    expect(avis).toHaveTextContent('Liste pas à jour')
    // La boîte Paiement est modale : le reste de la page est aria-hidden.
    expect(within(avis).getByRole('button', { name: 'Réessayer', hidden: true })).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByText('Erreur de chargement')).toBeNull()
  })
})

describe('FactureList — T4-X8-015 : un droit manquant n’est pas une panne', () => {
  it('403 : « Accès refusé », la phrase du droit, ni Réessayer ni Nouvelle facture', async () => {
    renderList({ error: { detail: "Vous n'avez pas la permission.", error: { code: 'permission_denied' } } })
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument()
    expect(screen.getByText(/Vous n'avez pas le droit d'ouvrir les factures\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Nouvelle facture/ })).toBeNull()
    expect(screen.queryByText('Erreur de chargement')).toBeNull()
  })

  it('une autre panne garde « Erreur de chargement » + Réessayer', async () => {
    renderList({ error: 'Réseau' })
    expect(await screen.findByText('Erreur de chargement')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})

describe('FactureList — WR2b : « Payer en ligne »', () => {
  it('crée le lien de paiement et le copie au presse-papier', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderList({ factures: [{ ...baseFacture }] })
    await payerEnLigne('FAC-2026-07-0001')
    await waitFor(() => {
      expect(ventesApi.lienPaiementFacture).toHaveBeenCalledWith(1)
    })
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(CONTRAT_LIEN.pay_url)
    })
  })

  it('Payer en ligne, writeText rejeté : pas de « Création … impossible », action Ouvrir', async () => {
    // AERR10 (C-AERR-010) — mutant : remettre la copie dans le `try` commun ⇒ échec.
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(() => Promise.reject(new Error('refus'))) }, configurable: true })
    toastMock.error.mockClear()
    renderList({ factures: [{ ...baseFacture }] })
    await payerEnLigne('FAC-2026-07-0001')
    // Le toast du lien est cherché parmi tous les appels : un toast réseau parasite
    // (« Connexion perdue ») peut arriver après lui sous charge (file de merge #1389).
    const appels = toastMock.error.mock.calls
    await waitFor(() => expect(appels.some(([m]) => String(m).includes(CONTRAT_LIEN.pay_url))).toBe(true))
    expect(appels.some(([m]) => /Création du lien de paiement impossible/.test(String(m)))).toBe(false)
    const [, opts] = appels.find(([m]) => String(m).includes(CONTRAT_LIEN.pay_url))
    expect(opts?.action?.label).toBe('Ouvrir')
  })

  it('le toast annonce montant_a_payer', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(() => Promise.resolve()) }, configurable: true })
    renderList({ factures: [{ ...baseFacture }] })
    await payerEnLigne('FAC-2026-07-0001')
    await waitFor(() => expect(toastMock.success).toHaveBeenCalled())
    const msg = toastMock.success.mock.calls.at(-1)[0]
    expect(msg).toMatch(/900,00/)
    expect(msg).not.toMatch(/5\s?000/)
  })

  it('pas de Payer en ligne si exigible nul', async () => {
    renderList({
      factures: [{ ...baseFacture, id: 3, reference: 'FAC-RETENUE', montant_du: 10000, montant_exigible: '0.00' }],
    })
    const row = screen.getByText('FAC-RETENUE').closest('tr')
    await userEvent.setup().click(within(row).getByRole('button', { name: /Autres actions/ }))
    await screen.findByRole('menu')
    expect(screen.queryByRole('menuitem', { name: /Payer en ligne/ })).toBeNull()
    expect(within(row).getByRole('button', { name: /Encaisser/, hidden: true })).toBeInTheDocument()
  })

  it('pas de Payer en ligne quand la facture est déjà soldée', async () => {
    renderList({
      factures: [{ ...baseFacture, id: 2, reference: 'FAC-SOLDEE', montant_du: 0, encaissable: false }],
    })
    const row = screen.getByText('FAC-SOLDEE').closest('tr')
    await userEvent.setup().click(within(row).getByRole('button', { name: /Autres actions/ }))
    await screen.findByRole('menu')
    expect(screen.queryByRole('menuitem', { name: /Payer en ligne/ })).toBeNull()
  })
})

describe('FactureList — WR2b : Export DGI + badge conformité (gated par dgi_export_actif)', () => {
  it('masque le bouton Export DGI et la conformité quand le flag société est OFF', async () => {
    const user = userEvent.setup()
    renderList({ factures: [{ ...baseFacture }] })
    await waitFor(() => expect(parametresApi.getProfile).toHaveBeenCalled())
    const row = screen.getByText('FAC-2026-07-0001').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Autres actions/ }))
    await screen.findByRole('menu')
    expect(screen.queryByText(/Conformité DGI/)).toBeNull()
    expect(screen.queryByText(/Export DGI/)).toBeNull()
  })

  it('offre la conformité et l\'action Export DGI quand le flag société est ON', async () => {
    const user = userEvent.setup()
    parametresApi.getProfile.mockResolvedValueOnce({ data: { dgi_export_actif: true } })
    // ADRG18 — l'Export DGI exige `ventes_export` (code de sa route).
    renderList({ factures: [{ ...baseFacture }], permissions: ['encaisser', 'ventes_export'] })
    const row = await screen.findByText('FAC-2026-07-0001').then(el => el.closest('tr'))
    await user.click(within(row).getByRole('button', { name: /Autres actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Conformité DGI/ })).toBeVisible()
    const exportItem = await screen.findByRole('menuitem', { name: /Export DGI/ })
    await user.click(exportItem)
    await waitFor(() => {
      expect(ventesApi.dgiExportFacture).toHaveBeenCalledWith(1)
    })
  })

  it('« Conformité DGI » appelle le contrôle DGI (aucun statut modifié)', async () => {
    parametresApi.getProfile.mockResolvedValueOnce({ data: { dgi_export_actif: true } })
    renderList({ factures: [{ ...baseFacture }] })
    const row = await screen.findByText('FAC-2026-07-0001').then(el => el.closest('tr'))
    await userEvent.setup().click(within(row).getByRole('button', { name: /Autres actions/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: /Conformité DGI/ }))
    await waitFor(() => {
      expect(ventesApi.dgiConformiteFacture).toHaveBeenCalledWith(1)
    })
  })
})

describe('FactureList — WR2b : barre d\'actions en masse (bulkFactures)', () => {
  beforeEach(() => { ventesApi.bulkFactures.mockClear() })

  it('sélectionne une facture puis lance « Émettre » en masse via bulkFactures', async () => {
    renderList({
      factures: [
        { ...baseFacture, id: 1, reference: 'FAC-BULK-1', statut: 'brouillon' },
        { ...baseFacture, id: 2, reference: 'FAC-BULK-2', statut: 'brouillon' },
      ],
    })
    const row1 = screen.getByText('FAC-BULK-1').closest('tr')
    fireEvent.click(within(row1).getByRole('checkbox', { name: /Sélectionner la facture FAC-BULK-1/ }))

    const bulkBar = screen.getByRole('region', { name: 'Actions factures en masse' })
    expect(within(bulkBar).getByText('1')).toBeVisible()
    // AERR7 — l'émission en masse est confirmée (repli hors provider : window.confirm).
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    fireEvent.click(within(bulkBar).getByRole('button', { name: 'Émettre' }))

    await waitFor(() => {
      expect(ventesApi.bulkFactures).toHaveBeenCalledWith('emettre', [1])
    })
    confirmSpy.mockRestore()
  })

  it('Émettre en masse : confirmation nommée, Annuler ⇒ aucun bulkFactures', async () => {
    // AERR7 (C-AERR-007) — mutant : retirer l'`await confirm(` ⇒ échec.
    const { ConfirmProvider } = await import('../../providers/ConfirmProvider.jsx')
    const store = makeStore({
      factures: [
        { ...baseFacture, id: 1, reference: 'FAC-BULK-1', statut: 'brouillon' },
        { ...baseFacture, id: 2, reference: 'FAC-BULK-2', statut: 'brouillon' },
      ],
    })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/ventes/factures']}>
          <ThemeProvider><ConfirmProvider><FactureList /></ConfirmProvider></ThemeProvider>
        </MemoryRouter>
      </Provider>,
    )
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tout sélectionner' }))
    const bulkBar = screen.getByRole('region', { name: 'Actions factures en masse' })
    fireEvent.click(within(bulkBar).getByRole('button', { name: 'Émettre' }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('Émettre 2 factures ?')
    expect(boite).toHaveTextContent('FAC-BULK-1, FAC-BULK-2')
    fireEvent.click(within(boite).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(ventesApi.bulkFactures).not.toHaveBeenCalled()
    expect(within(bulkBar).getByText('2')).toBeVisible()

    fireEvent.click(within(bulkBar).getByRole('button', { name: 'Émettre' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(ventesApi.bulkFactures).toHaveBeenCalledWith('emettre', [1, 2]))
  })

  it('bulk partiel : raison de la refusée affichée, sélection = la refusée', async () => {
    // AERR8 (C-AERR-008) — mutant : remettre `clearSelection()` en échec partiel ⇒ échec.
    ventesApi.bulkFactures.mockResolvedValueOnce({
      data: { 1: { ok: true }, 2: { ok: true }, 3: { ok: false, detail: 'ICE du client manquant.' } },
    })
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderList({
      factures: [1, 2, 3].map(i => ({ ...baseFacture, id: i, reference: `FAC-LOT-${i}`, statut: 'brouillon' })),
    })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tout sélectionner' }))
    const bulkBar = screen.getByRole('region', { name: 'Actions factures en masse' })
    fireEvent.click(within(bulkBar).getByRole('button', { name: 'Émettre' }))
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled())
    const msg = toastMock.error.mock.calls.at(-1)[0]
    expect(msg).toMatch(/FAC-LOT-3 : ICE du client manquant\./)
    expect(msg).not.toMatch(/FAC-LOT-1/)
    await waitFor(() => expect(within(bulkBar).getByText('1')).toBeVisible())
    expect(screen.getByRole('checkbox', { name: /Sélectionner la facture FAC-LOT-3/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Sélectionner la facture FAC-LOT-1/ })).not.toBeChecked()
    confirmSpy.mockRestore()
  })

  it('tout sélectionner coche toutes les lignes filtrées', () => {
    renderList({
      factures: [
        { ...baseFacture, id: 1, reference: 'FAC-ALL-1' },
        { ...baseFacture, id: 2, reference: 'FAC-ALL-2' },
      ],
    })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tout sélectionner' }))
    const bulkBar = screen.getByRole('region', { name: 'Actions factures en masse' })
    expect(within(bulkBar).getByText('2')).toBeVisible()
  })
})

describe('FactureList — ZFAC9 : bascule Liste/Kanban', () => {
  it('la vue Liste (tableau) est affichée par défaut', () => {
    renderList({ factures: [{ ...baseFacture }] })
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.queryByTestId('facture-kanban-board')).not.toBeInTheDocument()
  })

  it('basculer sur Kanban masque le tableau et regroupe par colonne (même onglet/dérivation)', async () => {
    const user = userEvent.setup()
    renderList({
      factures: [
        { ...baseFacture, id: 1, reference: 'FAC-K-1', statut: 'brouillon' },
        { ...baseFacture, id: 2, reference: 'FAC-K-2', statut: 'payee', montant_du: 0 },
      ],
    })
    await ouvrirFiltres()
    await user.click(screen.getByRole('button', { name: /Kanban/ }))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByTestId('facture-kanban-board')).toBeInTheDocument()
    expect(screen.getByTestId('fkb-count-brouillon')).toHaveTextContent('1')
    expect(screen.getByTestId('fkb-count-payee')).toHaveTextContent('1')
    expect(screen.getByText('FAC-K-1')).toBeInTheDocument()
    expect(screen.getByText('FAC-K-2')).toBeInTheDocument()
  })

  it('revenir sur Liste réaffiche le tableau', async () => {
    const user = userEvent.setup()
    renderList({ factures: [{ ...baseFacture }] })
    await ouvrirFiltres()
    await user.click(screen.getByRole('button', { name: /Kanban/ }))
    await user.click(screen.getByRole('button', { name: /^Liste/ }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('table')).toBeInTheDocument()
  })
})

describe('AERR138 — date du jour au rendu', () => {
  it("horloge avancée d'un jour : Kanban en retard et encaissement groupé à la nouvelle date", async () => {
    // C-AERR-VER1-102 — mutant : relire `today` du module ⇒ FAC-9 hors « en retard ».
    // 2099 : après tout chargement réel du module ; midi UTC = même jour à Casablanca (UTC+0 ou +1).
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2099-11-14T12:00:00Z'))
    try {
      const user = userEvent.setup()
      renderList({ factures: [{ ...baseFacture, id: 9, client: 9, reference: 'FAC-9', date_echeance: '2099-11-14' }] })
      vi.setSystemTime(new Date('2099-11-15T12:00:00Z'))
      await ouvrirFiltres()
    await user.click(screen.getByRole('button', { name: /Kanban/ }))
      expect(screen.getByTestId('fkb-count-en_retard')).toHaveTextContent('1')
      await user.click(screen.getByRole('button', { name: /^Liste/ }))
      await user.keyboard('{Escape}')
      await user.click(screen.getByRole('checkbox', { name: 'Tout sélectionner' }))
      const barre = await screen.findByRole('region', { name: 'Actions factures en masse' })
      await user.click(within(barre).getByRole('button', { name: 'Encaissement groupé' }))
      expect(within(await screen.findByRole('dialog')).getByLabelText('Date')).toHaveValue('2099-11-15')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('FactureList — VX142(a) : toolbar « Exporter » unique, plus de window.prompt', () => {
  it('le menu « Exporter » regroupe Exporter Excel / Journal comptable / Export comptable / Audit numérotation', async () => {
    const user = userEvent.setup()
    const promptSpy = vi.spyOn(window, 'prompt')
    // ADRG18 — « Exporter Excel » exige `ventes_export` (code de sa route).
    renderList({ factures: [{ ...baseFacture }], permissions: ['encaisser', 'ventes_export'] })
    await user.click(screen.getByRole('button', { name: /^Exporter$/ }))
    expect(screen.getByRole('menuitem', { name: /Exporter Excel/ })).toBeVisible()
    expect(screen.getByRole('menuitem', { name: /Journal comptable/ })).toBeVisible()
    expect(screen.getByRole('menuitem', { name: /Export comptable/ })).toBeVisible()
    expect(screen.getByRole('menuitem', { name: /Audit numérotation/ })).toBeVisible()
    expect(promptSpy).not.toHaveBeenCalled()
  })

  it('« Journal comptable… » ouvre un Dialog mois/trimestre, jamais window.prompt', async () => {
    const user = userEvent.setup()
    const promptSpy = vi.spyOn(window, 'prompt')
    renderList({ factures: [{ ...baseFacture }] })
    await user.click(screen.getByRole('button', { name: /^Exporter$/ }))
    await user.click(screen.getByRole('menuitem', { name: /Journal comptable/ }))
    expect(screen.getByRole('heading', { name: 'Journal comptable' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Mois' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Trimestre' })).toBeVisible()
    expect(promptSpy).not.toHaveBeenCalled()
  })

  it('à 00:30 le 1er décembre (heure du Maroc), le journal propose 2025-12', async () => {
    // AERR18 (C-AERR-016) — mutant : remettre `toISOString().slice(0, 7)` ⇒ échec (UTC = la veille).
    vi.useFakeTimers({ toFake: ['Date'] })
    // 2025 et non 2026 : UTC+1 dans TOUTES les bases tz (avant le décret 2.26.530
    // du 20/09/2026 — la base tz du runner CI place fin 2026 à UTC+0 ; cf. dateLocale.test.mjs).
    vi.setSystemTime(new Date('2025-11-30T23:30:00Z')) // 00:30 à Casablanca (UTC+1)
    try {
      const user = userEvent.setup()
      renderList({ factures: [{ ...baseFacture }] })
      await user.click(screen.getByRole('button', { name: /^Exporter$/ }))
      await user.click(screen.getByRole('menuitem', { name: /Journal comptable/ }))
      expect(await screen.findByLabelText('Mois du journal')).toHaveValue('2025-12')
    } finally {
      vi.useRealTimers()
    }
  })

  it('« Export comptable… » ouvre un Dialog à deux champs date, jamais window.prompt', async () => {
    const user = userEvent.setup()
    const promptSpy = vi.spyOn(window, 'prompt')
    renderList({ factures: [{ ...baseFacture }] })
    await user.click(screen.getByRole('button', { name: /^Exporter$/ }))
    await user.click(screen.getByRole('menuitem', { name: /Export comptable/ }))
    expect(screen.getByRole('heading', { name: 'Export comptable' })).toBeVisible()
    expect(screen.getByLabelText('Date de début')).toBeVisible()
    expect(screen.getByLabelText('Date de fin')).toBeVisible()
    expect(promptSpy).not.toHaveBeenCalled()
  })
})

describe('FactureList — VX142(b) : l’action du moment d’abord', () => {
  it('une facture brouillon montre « Émettre » en PREMIER bouton de la rangée', () => {
    renderList({
      factures: [{ ...baseFacture, id: 2, reference: 'FAC-NBA-1', statut: 'brouillon', montant_du: 0 }],
    })
    const row = screen.getByText('FAC-NBA-1').closest('tr')
    const actionsCell = row.cells[row.cells.length - 1]
    const buttons = within(actionsCell).getAllByRole('button')
    expect(buttons[0]).toHaveAccessibleName(/Émettre/)
    // Une seule occurrence du bouton Émettre (pas de doublon plus loin dans la rangée).
    expect(within(actionsCell).getAllByRole('button', { name: /Émettre/ })).toHaveLength(1)
  })

  it('une facture émise partiellement payée montre « Encaisser » en PREMIER, sans doublon', () => {
    renderList({
      factures: [{
        ...baseFacture, id: 3, reference: 'FAC-NBA-2', statut: 'emise',
        date_echeance: '2099-01-01', montant_paye: 1000, montant_du: 4000,
      }],
    })
    const row = screen.getByText('FAC-NBA-2').closest('tr')
    const actionsCell = row.cells[row.cells.length - 1]
    const buttons = within(actionsCell).getAllByRole('button')
    expect(buttons[0]).toHaveAccessibleName(/Encaisser/)
    // « Enregistrer paiement » (position historique) ne réapparaît pas à côté.
    expect(within(actionsCell).queryByRole('button', { name: /Enregistrer paiement/ })).toBeNull()
  })
})

/* ============================================================================
   ARC49-FIX — LA LISTE DES FACTURES SUR TÉLÉPHONE
   Bug de production : sous 768 px, /ventes/factures n'affichait RIEN. Le moteur
   `ui/datatable` masque son conteneur `data-dt-table` (`hidden dt-desktop:block`)
   et ne compensait par le repli en cartes `data-dt-cards` que si l'écran ne
   passe ni `renderRow`, ni `hideMobileCards`, ni `groupBy` — or FactureList
   passe `renderRow`. Ni table, ni carte : écran blanc. L'invariant GÉNÉRIQUE est
   gardé dans src/ui/datatable/DataTable.test.jsx (§ ARC49-FIX) ; ce test-ci le
   verrouille sur l'ÉCRAN réellement signalé.
   ========================================================================== */
describe('FactureList — ARC49-FIX : la liste reste visible sur téléphone (< 768 px)', () => {
  it('les lignes de factures restent peintes sous 768 px', () => {
    const { container } = renderList({ factures: [baseFacture] })
    const conteneurTable = container.querySelector('[data-dt-table]')
    expect(conteneurTable).toBeTruthy()
    // FactureList passe `renderRow` : le moteur n'émet AUCUNE carte mobile.
    expect(container.querySelector('[data-dt-cards]')).toBeNull()
    // La table est donc le SEUL rendu possible des lignes : son conteneur ne
    // doit pas porter `hidden` (display:none à TOUTE largeur), sinon l'écran est
    // littéralement vide sur téléphone.
    expect(conteneurTable.className.split(/\s+/)).not.toContain('hidden')
    // …et c'est bien lui qui porte la facture.
    expect(within(conteneurTable).getByText('FAC-2026-07-0001')).toBeInTheDocument()
    // Le rendu « cartes » sur téléphone vient de la CSS `.data-table`
    // (@media max-width:768px, index.css : thead masqué + td::before =
    // attr(data-label)) — règles inopérantes tant qu'un ANCÊTRE est masqué.
    expect(conteneurTable.querySelector('table').className).toContain('data-table')
  })
})


/* ============================================================================
   VNT46 (D-VNT-1) — gestes de la facture dans la LISTE : Annuler / Supprimer
   réservés au palier responsable/admin (PEUT_ANNULER côté serveur), Supprimer
   seulement sur un BROUILLON-<id>, un Reçu PAR paiement encaissé.
   ========================================================================== */
describe('FactureList — VNT46 : annuler / supprimer / reçu par paiement', () => {
  const brouillonProvisoire = {
    ...baseFacture, id: 5, reference: 'BROUILLON-5', statut: 'brouillon', total_ttc: 14700, montant_du: 14700,
  }
  const brouillonLegal = { ...brouillonProvisoire, id: 6, reference: 'FAC-2026-10-0006' }

  it('Commercial : ni Annuler ni Supprimer dans le menu', async () => {
    const user = userEvent.setup()
    renderList({ factures: [brouillonProvisoire, baseFacture], role: 'normal' })
    for (const ref of ['BROUILLON-5', 'FAC-2026-07-0001']) {
      const row = screen.getByText(ref).closest('tr')
      await user.click(within(row).getByTitle("Plus d'actions"))
      await screen.findByRole('menu')
      expect(screen.queryByTestId('annuler-facture')).toBeNull()
      expect(screen.queryByTestId('supprimer-brouillon')).toBeNull()
      await user.keyboard('{Escape}')
    }
  })

  it('responsable : Supprimer sur BROUILLON-<id>, pas sur un brouillon à numéro légal', async () => {
    const user = userEvent.setup()
    renderList({ factures: [brouillonProvisoire, brouillonLegal], role: 'responsable' })
    let row = screen.getByText('BROUILLON-5').closest('tr')
    await user.click(within(row).getByTitle("Plus d'actions"))
    expect(await screen.findByTestId('supprimer-brouillon')).toBeInTheDocument()
    expect(screen.getByTestId('annuler-facture')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    row = screen.getByText('FAC-2026-10-0006').closest('tr')
    await user.click(within(row).getByTitle("Plus d'actions"))
    await screen.findByTestId('annuler-facture')
    expect(screen.queryByTestId('supprimer-brouillon')).toBeNull()
  })

  it('Reçu : un bouton par paiement encaissé, appelle GET paiements/<id>/recu-pdf/', async () => {
    const user = userEvent.setup()
    const payee = { ...baseFacture, id: 7, reference: 'FAC-2026-07-0007', montant_paye: 5000, montant_du: 0,
      paiements: [
        { id: 31, statut: 'encaisse', montant: '5000.00', date_paiement: '2026-07-10', numero_recu: 'REC-1' },
        { id: 32, statut: 'rejete', montant: '900.00', date_paiement: '2026-07-11' },
      ] }
    renderList({ factures: [payee] })
    await user.click(screen.getByRole('button', { name: 'ACME' }))
    const boutons = within(await screen.findByTestId('facture-panneau')).getAllByTestId('recu-paiement')
    expect(boutons).toHaveLength(1)
    await user.click(boutons[0])
    await waitFor(() => expect(ventesApi.recuPdfPaiement).toHaveBeenCalledWith(31))
  })
})

describe('confirmation d’émission', () => {
  it('annonce un numéro à un brouillon sans numéro', () => {
    expect(confirmationEmission({ reference: 'BROUILLON-4', total_ttc: '100' }))
      .toContain('Un numéro légal lui sera attribué.')
  })
  it('n’en annonce aucun à une facture qui a déjà le sien', () => {
    const texte = confirmationEmission({ reference: 'FAC-202610-0004', total_ttc: '100' })
    expect(texte).not.toContain('sera attribué')
    expect(texte).toContain('Elle garde son numéro FAC-202610-0004.')
  })
})

/* La liste des factures : compte, total, recherche et tri gardés dans l'adresse ; une
   facture s'ouvre à côté de la liste avec les MÊMES montants ; au téléphone elle la remplace. */
const facture = (id, client_nom, statut, total_ttc, montant_du, plus = {}) => ({
  id, reference: `FAC-202612-000${id}`, client: id, client_nom, statut, total_ttc, montant_du,
  montant_paye: String(Number(total_ttc) - Number(montant_du)), type_facture: 'acompte', encaissable: true,
  date_emission: '2026-12-01', date_echeance: '2099-01-31', jours_retard: 0, paiements: [], ...plus,
})
const FACTURES = [
  facture(1, 'Mme Hind Squalli', 'emise', '67000.00', '37000.00', {
    devis: 388, paiements: [{ id: 9, montant: '30000.00', mode_display: 'Chèque', date_paiement: '2026-12-21', statut: 'encaisse' }],
  }),
  facture(2, 'M. Karim Bennis', 'en_retard', '25950.00', '25950.00', { jours_retard: 12, date_echeance: '2026-12-20' }),
  facture(3, 'Riad Zellige', 'payee', '37800.00', '0.00'),
  facture(4, 'Ferme Oulad Zidane', 'annulee', '40000.00', '0.00'),
]

// Retenue de garantie : montants et décompte lus dans le contrat du serveur.
const RETENUE = {
  ...facture(121, 'Riad Atlas', 'en_retard', '12000.00', '12000.00', { jours_retard: 30 }), ...CONTRAT_FACTURE.exemple_retenue_garantie,
}

const Adresse = () => <output data-testid="adresse">{useLocation().search}</output>
const adresse = () => screen.getByTestId('adresse').textContent
function ouvrir(search = '', factures = FACTURES, permissions = undefined) {
  return render(
    <Provider store={makeStore({ factures, permissions })}><MemoryRouter initialEntries={[`/ventes/factures${search}`]}>
      <ThemeProvider><FactureList /><Adresse /></ThemeProvider>
    </MemoryRouter></Provider>,
  )
}
const clients = () => screen.getAllByRole('row').slice(1).map((l) => FACTURES.find((f) => l.textContent.includes(f.client_nom)).id)
const fiche = () => screen.getByTestId('facture-panneau')

const preparerFiche = () => {
  vi.clearAllMocks()
  ecran.telephone = false
  ventesApi.getFacture.mockResolvedValue({ data: CONTRAT_VENTE.exemple })
  ventesApi.getRelancesFacture.mockResolvedValue({ data: [] })
  api.get.mockResolvedValue({ data: [] })
}

describe('Factures — la liste', () => {
  beforeEach(preparerFiche)

  it('les plus en retard d’abord, le reste à payer de la vue en tête, une annulée à part', () => {
    ouvrir()
    expect(clients()).toEqual([2, 1, 3])
    expect(screen.getByTestId('factures-total')).toHaveTextContent(/^3 factures, reste à payer 62\s950\sMAD$/)
    for (const nom of ['Toutes 3', 'En retard 1', 'À payer 2', 'Payées 1', 'Annulées 1']) {
      expect(screen.getByRole('tab', { name: nom })).toBeInTheDocument()
    }
  })

  it('onglet, recherche et tri s’écrivent dans l’adresse, et le total les suit', async () => {
    const user = userEvent.setup()
    ouvrir()
    await user.click(screen.getByRole('tab', { name: 'À payer 2' }))
    await user.click(screen.getByRole('button', { name: 'Reste à payer' }))
    expect(clients()).toEqual([1, 2])
    await user.type(screen.getByRole('searchbox'), 'bennis')
    expect(clients()).toEqual([2])
    expect(screen.getByTestId('factures-total')).toHaveTextContent(/^1 facture, reste à payer 25\s950\sMAD$/)
    expect(Object.fromEntries(new URLSearchParams(adresse()))).toEqual({ vue: 'a_payer', tri: '-reste', q: 'bennis' })
  })

  it('la même adresse rend la même liste', () => {
    ouvrir('?vue=a_payer&tri=client')
    expect(clients()).toEqual([2, 1])
    expect(screen.getByRole('tab', { name: /^À payer/ })).toHaveAttribute('data-state', 'active')
  })

  it('la dernière relance et le tri par date sont sur la liste, sans ouvrir de facture', async () => {
    const user = userEvent.setup()
    ouvrir('', [
      { ...FACTURES[0], derniere_relance: '2026-12-28', date_emission: '2026-12-02' },
      { ...RETENUE, date_emission: '2026-12-09' },
    ])
    expect(screen.getByRole('button', { name: 'Mme Hind Squalli' }).closest('tr')).toHaveTextContent(/relancée le 28\/12/)
    expect(screen.getByRole('button', { name: 'Riad Atlas' }).closest('tr')).toHaveTextContent(/message préparé le 21\/12/)
    await user.click(screen.getByRole('button', { name: 'Type et date' }))
    expect(adresse()).toBe('?tri=-date')
    await user.click(screen.getByRole('button', { name: 'Type et date' }))
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Mme Hind Squalli')
  })

  it('le lien de la page « À faire » n’ouvre que les factures à relancer', () => {
    ouvrir('?vue=en_retard&etat=a_relancer', [RETENUE, { ...FACTURES[1], a_relancer: false }])
    expect(screen.getByTestId('factures-total')).toHaveTextContent(/^1 facture/)
    expect(screen.getByRole('button', { name: 'Riad Atlas' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'M. Karim Bennis' })).toBeNull()
  })
})

describe('Factures — la fiche à côté', () => {
  beforeEach(preparerFiche)

  it('s’ouvre avec la liste encore là et dit les mêmes montants que la ligne', async () => {
    const user = userEvent.setup()
    ouvrir()
    await user.click(screen.getByRole('button', { name: 'Mme Hind Squalli' }))
    expect(adresse()).toBe('?id=1')
    expect(clients()).toEqual([2, 1, 3])
    const ligne = screen.getByRole('button', { name: 'Mme Hind Squalli' }).closest('tr')
    expect(ligne).toHaveTextContent(/37\s000\sMAD/)
    expect(fiche()).toHaveTextContent(/Montant de la facture67\s000\sMAD/)
    expect(fiche()).toHaveTextContent(/Chèque du 21\/12.*30\s000\sMAD/)
    expect(fiche()).toHaveTextContent(/Reste sur cette facture37\s000\sMAD/)
    expect(await within(fiche()).findByText('Toute la vente')).toBeInTheDocument()
    await waitFor(() => expect(fiche()).toHaveTextContent(/Total du devis49\s000\sMAD/))
    expect(within(fiche()).getByRole('link', { name: /DEV-202610-0021/ })).toHaveAttribute('href', '/ventes/devis?devis=388')
  })

  it('suivante et précédente suivent l’ordre de la liste ; Fermer rend la liste', async () => {
    const user = userEvent.setup()
    ouvrir('?id=2')
    expect(within(fiche()).getByText('1 sur 3')).toBeInTheDocument()
    expect(within(fiche()).getByRole('button', { name: 'Facture précédente' })).toBeDisabled()
    await user.click(within(fiche()).getByRole('button', { name: 'Facture suivante' }))
    expect(within(fiche()).getByRole('heading', { name: 'Mme Hind Squalli' })).toBeInTheDocument()
    await user.click(within(fiche()).getByRole('button', { name: 'Fermer la facture' }))
    expect(screen.queryByTestId('facture-panneau')).toBeNull()
    expect(adresse()).toBe('')
  })

  it('une relance préparée n’est dite envoyée qu’après confirmation', async () => {
    api.get.mockResolvedValue({ data: [{ id: 1, kind: 'note', body: 'Lien WhatsApp (rappel) généré', created_at: '2026-12-28T10:00:00Z' }] })
    const user = userEvent.setup()
    ouvrir('?id=2')
    expect(await within(fiche()).findByText(/Message préparé le 28\/12.*Envoyé \?/)).toBeInTheDocument()
    expect(within(fiche()).queryByText(/^Envoyée le/)).toBeNull()
    ventesApi.getRelancesFacture.mockResolvedValue({ data: [{ id: 3, date: '2026-12-28', niveau_nom: '' }] })
    await user.click(within(fiche()).getByRole('button', { name: 'Oui, envoyé' }))
    expect(ventesApi.relancerFacture).toHaveBeenCalledWith(2, { note: 'Message WhatsApp envoyé au client' })
    expect(await within(fiche()).findByText(/^Envoyée le 28\/12/)).toBeInTheDocument()
  })

  it('au téléphone : des cartes aux valeurs nommées, et la fiche prend toute la page', async () => {
    ecran.telephone = true
    const user = userEvent.setup()
    ouvrir()
    const carte = screen.getByRole('button', { name: 'Mme Hind Squalli' }).closest('tr')
    expect(carte).toHaveTextContent(/Reste 37\s000\sMAD/)
    expect(carte).toHaveTextContent(/total 67\s000/)
    await user.click(screen.getByRole('button', { name: 'Mme Hind Squalli' }))
    expect(screen.queryByRole('table')).toBeNull()
    await user.click(within(fiche()).getByRole('button', { name: 'Retour à la liste' }))
    expect(screen.getByRole('table', { name: 'Factures' })).toBeInTheDocument()
  })

  it('`?facture=` (Encaissements, « À faire ») ouvre la fiche ; la fermer vide l’adresse', async () => {
    const user = userEvent.setup()
    ouvrir('?facture=2')
    expect(within(fiche()).getByRole('heading', { name: 'M. Karim Bennis' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mme Hind Squalli' }))
    expect(adresse()).toBe('?id=1')
    await user.click(within(fiche()).getByRole('button', { name: 'Fermer la facture' }))
    expect(screen.queryByTestId('facture-panneau')).toBeNull()
    expect(adresse()).toBe('')
  })

  it('retenue de garantie : même reste à l’en-tête, sur la ligne et dans la fiche, et la retenue est nommée', () => {
    ouvrir('?facture=121', [RETENUE])
    expect(screen.getByTestId('factures-total')).toHaveTextContent(/reste à payer 10\s800\sMAD, et 1\s200\sMAD de retenues de garantie$/)
    const ligne = screen.getByRole('button', { name: 'Riad Atlas' }).closest('tr')
    expect(ligne).toHaveTextContent(/10\s800\sMAD\+ retenue de garantie 1\s200/)
    expect(fiche()).toHaveTextContent(/Retenue de garantie, due plus tard− 1\s200\sMAD/)
    expect(fiche()).toHaveTextContent(/Reste sur cette facture10\s800\sMAD/)
  })

  it('payée 9 000 avec 1 000 de retenue à la source : la fiche liste la retenue, pas seulement « reste 0 »', () => {
    const decompte = { facture: '10000.00', paiements: '9000.00', retenues_subies: '1000.00', reste: '0.00' }
    ouvrir('?id=5', [facture(5, 'Hôtel Nour', 'payee', '10000.00', '0.00', { decompte,
      paiements: [{ id: 8, montant: '9000.00', mode_display: 'Virement', date_paiement: '2026-12-21', statut: 'encaisse' }] })])
    expect(fiche()).toHaveTextContent(/− 9\s000\sMAD.*Retenue à la source− 1\s000\sMAD.*Reste sur cette facture0\sMAD/)
  })

  it('« Toute la vente » dit le jour où le devis a été accepté', async () => {
    ouvrir('?id=1', [{ ...FACTURES[0], devis_accepte_le: '2026-12-13' }])
    expect(await within(fiche()).findByText(/^accepté le 13\/12/)).toBeInTheDocument()
  })
})

/* Relecture croisée du 02/01/2027 : une facture émise garde son formulaire, le papier garde
   les noms, et l'en-tête compte comme l'onglet. */
describe('Factures — formulaire, impression et comptes', () => {
  beforeEach(preparerFiche)

  it('la fiche d’une facture émise ouvre conditions, commande du client, note et pièces jointes', async () => {
    const user = userEvent.setup()
    ouvrir('?id=2')
    await user.click(within(fiche()).getByRole('button', { name: 'Conditions, note et pièces jointes' }))
    const formulaire = await screen.findByRole('dialog', { name: 'Éditer — FAC-202612-0002' })
    for (const champ of ['Conditions et mode de paiement', 'Référence de commande du client', 'Note interne']) {
      expect(within(formulaire).getByLabelText(champ)).toBeEnabled()
    }
    expect(within(formulaire).getByText('Pièces jointes')).toBeInTheDocument()
  })

  it('le menu d’une facture émise mène au même formulaire', async () => {
    const user = userEvent.setup()
    ouvrir()
    await user.click(screen.getByRole('button', { name: 'Autres actions pour M. Karim Bennis' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Conditions, note et pièces jointes' }))
    expect(await screen.findByRole('dialog', { name: 'Éditer — FAC-202612-0002' })).toBeInTheDocument()
  })

  it('la retenue de garantie se libère depuis la fiche', async () => {
    ventesApi.libererRetenueFacture.mockResolvedValue({ data: { ...RETENUE, retenue_garantie_mad: '1200.00', retenue_liberee_le: '2026-12-31', montant_exigible: '12000.00', lock_version: 8 } })
    const user = userEvent.setup()
    ouvrir('?id=121', [{ ...RETENUE, retenue_garantie_mad: '1200.00', retenue_liberee_le: null, lock_version: 7, montant_ht: '10000.00' }])
    await user.click(within(fiche()).getByRole('button', { name: 'Libérer la retenue de garantie' }))
    const date = await screen.findByLabelText('Date de réception définitive')
    expect(date).toHaveFocus()
    fireEvent.change(date, { target: { value: '2026-12-31' } })
    await user.click(screen.getByTestId('fc-liberer-retenue'))
    expect(await screen.findByText(/libérée le 2026-12-31/)).toBeInTheDocument()
    expect(ventesApi.libererRetenueFacture).toHaveBeenCalledWith(121, '2026-12-31')
    // Enregistrer la note juste après part avec la version que la libération a servie.
    await user.type(screen.getByLabelText('Note interne'), 'Réception faite')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(ventesApi.patchFacture).toHaveBeenCalledWith(121, expect.objectContaining({ note: 'Réception faite', lock_version: 8 })))
  })

  it('sans retenue, la libération n’est pas proposée', () => {
    ouvrir('?id=2')
    expect(within(fiche()).queryByRole('button', { name: 'Libérer la retenue de garantie' })).toBeNull()
  })

  it('le nom du client et les titres de colonne restent sur le papier', () => {
    ouvrir()
    const table = screen.getByRole('table', { name: 'Factures' })
    for (const nom of ['Client', 'Type et date', 'Total TTC', 'Reste à payer', 'M. Karim Bennis']) {
      expect(within(table).getByRole('button', { name: nom })).toHaveClass('a-imprimer')
    }
  })

  it('au téléphone : recherche, menu, retour, suivante, échéance et croix font 44 px', async () => {
    ecran.telephone = true
    ouvrir('?id=2')
    for (const nom of ['Retour à la liste', 'Facture précédente', 'Facture suivante', 'Autres actions pour M. Karim Bennis', /^Modifier l’échéance/]) {
      expect(within(fiche()).getByRole('button', { name: nom })).toHaveClass('max-md:min-w-11')
    }
    expect((await within(fiche()).findByText('Historique'))).toHaveClass('max-md:py-3')
    fireEvent.click(within(fiche()).getByRole('button', { name: 'Retour à la liste' }))
    expect(screen.getByRole('searchbox')).toHaveClass('max-md:h-11')
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../styles/deploy/01-base.css'), 'utf8')
    expect(css).toMatch(/\[role="dialog"\] > button\[aria-label="Fermer"\]::before \{[^}]*inset: 0 -10px/)
  })

  it.each([
    ['?facture=4', 'Toutes 3', /^3 factures, reste à payer 62\s950\sMAD$/],
    ['?vue=payees&facture=2', 'Payées 1', /^1 facture, reste à payer 0\sMAD$/],
  ])('%s : la facture du lien est montrée, l’en-tête compte comme l’onglet', (lien, onglet, total) => {
    ouvrir(lien)
    expect(screen.getByRole('tab', { name: onglet })).toHaveAttribute('data-state', 'active')
    expect(screen.getByTestId('factures-total')).toHaveTextContent(total)
    expect(document.getElementById(`facture-row-${lien.at(-1)}`)).toBeInTheDocument()
    expect(within(fiche()).queryByText(/ sur \d/)).toBeNull()
  })

  it('« Toutes » dit qu’une annulée répond à la recherche, et y mène', async () => {
    const user = userEvent.setup()
    ouvrir()
    expect(screen.queryByTestId('annulees-trouvees')).toBeNull()
    await user.type(screen.getByRole('searchbox'), 'zidane')
    expect(screen.getByTestId('annulees-trouvees')).toHaveTextContent('1 facture annulée correspond aussi : « Toutes » ne les montre pas.')
    await user.click(screen.getByRole('button', { name: 'Voir l’annulée' }))
    expect(clients()).toEqual([4])
    expect(screen.queryByTestId('annulees-trouvees')).toBeNull()
  })
})

/* « Fix all four now » (Reda, 02/01/2027) : gestes en masse, Excel, vues enregistrées ;
   et « Keep both, explain » : l'écart avec la balance âgée. */
describe('Factures — sélection, Excel, vues et balance âgée', () => {
  beforeEach(preparerFiche)
  const DROITS = ['encaisser', 'ventes_modifier', 'ventes_pdf', 'ventes_export']
  const avecDroits = (search) => ouvrir(search, FACTURES, DROITS)
  const cocher = (user, ref) => user.click(screen.getByRole('checkbox', { name: `Sélectionner la facture ${ref}` }))
  const barre = () => screen.queryByRole('region', { name: 'Actions factures en masse' })

  it.each([
    ['onglet', async (user) => user.click(screen.getByRole('tab', { name: 'En retard 1' }))],
    ['recherche', async (user) => user.type(screen.getByRole('searchbox'), 'bennis')],
  ])('changer de %s décoche les factures sorties de l’écran, le dit, et le geste ne vise que les autres', async (_nom, changer) => {
    const user = userEvent.setup()
    avecDroits()
    await cocher(user, 'FAC-202612-0001')
    await cocher(user, 'FAC-202612-0002')
    await changer(user)
    expect(clients()).toEqual([2])
    expect(barre()).toHaveTextContent('1 facture sélectionnée')
    expect(barre()).toHaveTextContent('1 décochée : plus à l’écran.')
    ventesApi.bulkFactures.mockClear()
    await user.click(within(barre()).getByRole('button', { name: 'Générer le PDF' }))
    expect(ventesApi.bulkFactures).toHaveBeenCalledWith('generer-pdf', [2])
  })

  it('une sélection entièrement sortie de l’écran ferme la barre, et ne revient pas avec l’onglet', async () => {
    const user = userEvent.setup()
    avecDroits()
    await cocher(user, 'FAC-202612-0001')
    await user.click(screen.getByRole('tab', { name: 'Payées 1' }))
    expect(barre()).toBeNull()
    expect(screen.getByText('1 décochée : plus à l’écran.')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Toutes 3' }))
    expect(barre()).toBeNull()
  })

  it('« Exporter Excel » envoie les lignes de l’onglet, filtrées, dans l’ordre de l’écran', async () => {
    const user = userEvent.setup()
    avecDroits('?vue=a_payer&tri=-reste')
    await user.click(screen.getByRole('button', { name: 'Exporter' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Exporter Excel' }))
    expect(importApi.exportList).toHaveBeenLastCalledWith('factures', [1, 2])
  })

  it('un onglet vide n’exporte rien (le serveur lirait « toutes »)', async () => {
    const user = userEvent.setup()
    avecDroits('?q=introuvable')
    await user.click(screen.getByRole('button', { name: 'Exporter' }))
    expect(await screen.findByRole('menuitem', { name: 'Exporter Excel' })).toHaveAttribute('aria-disabled', 'true')
  })

  const VUE = { id: 9, nom: 'Bennis', visibilite: 'PERSONNELLE', ecran: 'ventes.factures', est_defaut_role: false, mienne: true,
    configuration: { vue: 'a_payer', etat: '', type: '', q: 'bennis', tri: '-reste' } }

  it('une vue enregistrée garde et rend sa recherche et son tri', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'prompt').mockReturnValue('Bennis')
    ouvrir('?vue=a_payer&tri=-reste&q=bennis')
    await ouvrirFiltres()
    await user.click(await screen.findByRole('button', { name: /Enregistrer cette vue/ }))
    await waitFor(() => expect(uxviewsApi.createSavedView).toHaveBeenLastCalledWith(expect.objectContaining({ configuration: VUE.configuration })))
    cleanup()

    uxviewsApi.listSavedViews.mockResolvedValue({ data: { results: [VUE] } })
    ouvrir()
    await ouvrirFiltres()
    await user.click(await screen.findByTestId('uxviews-open-btn'))
    await user.click(await screen.findByRole('button', { name: 'Bennis' }))
    expect(Object.fromEntries(new URLSearchParams(adresse()))).toEqual({ vue: 'a_payer', q: 'bennis', tri: '-reste' })
    expect(clients()).toEqual([2])
    expect(screen.getByDisplayValue('bennis')).toBeInTheDocument()
    cleanup()

    // La vue préférée, relue à l'ouverture des filtres, n'efface pas la recherche en cours.
    ouvrir('?q=squalli')
    await ouvrirFiltres()
    await screen.findByTestId('uxviews-open-btn')
    await act(async () => {})
    expect(adresse()).toBe('?q=squalli')
    uxviewsApi.listSavedViews.mockResolvedValue({ data: { results: [] } })
    localStorage.clear()
  })

  it('l’en-tête dit, montant par montant, pourquoi la balance âgée diffère ; rien dans un onglet partiel', async () => {
    ventesApi.getEcartBalanceAgee.mockResolvedValue({ data: {
      reste_a_payer: '62950.00', balance_agee: '38200.00', retenues: '1200.00', exclues_relances: '0.00', contestees: '25950.00' } })
    const user = userEvent.setup()
    ouvrir()
    expect(await screen.findByTestId('ecart-balance')).toHaveTextContent(
      /^La balance âgée affiche 38\s200,00\sMAD : elle ajoute 1\s200,00\sMAD de retenues de garantie et laisse de côté 25\s950,00\sMAD de factures contestées, soit 24\s750,00\sMAD de moins\.$/)
    await user.click(screen.getByRole('tab', { name: 'En retard 1' }))
    expect(screen.queryByTestId('ecart-balance')).toBeNull()
    ventesApi.getEcartBalanceAgee.mockResolvedValue({ data: null })
  })
})
