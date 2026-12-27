import { describe, it, expect, vi, beforeEach, afterEach, onTestFinished } from 'vitest'
import { cleanup, render, screen, within, act, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'

// J141 — la liste des devis ne doit toucher aucun réseau pendant le test : on
// neutralise le thunk de chargement (le composant le dispatche au montage).
// QG1 — genererPdfDevis renvoie une action « thunk-like » : dispatch(...) doit
// rester chaînable en .unwrap() (comme le vrai createAsyncThunk) pour que
// genererUnPdf() poursuive jusqu'au polling dans le test dédié plus bas.
vi.mock('../../features/ventes/store/ventesSlice', async (importOriginal) =>
  (await import('../../test/devisListMocks.js')).ventesSliceMock(importOriginal))

// WR1 — espionne l'appel réseau du refus dédié (jamais un PATCH statut direct).
// QG1 — espionne getDevisById (polling) + telechargerPdfDevis (ouverture auto).
// QG10 — getVarianteConfig (pré-remplit le %) + dupliquerVariante (création).
// WR2 — shareLinkDevis (« Copier le lien proposition »).
// QX22 — whatsappPreviewDevis (aperçu lecture seule) + whatsappDevis (envoi réel).
vi.mock('../../api/ventesApi', async (importOriginal) =>
  (await import('../../test/etendreApi')).etendreApi(importOriginal, {
    refuserDevis: vi.fn(() => Promise.resolve({ data: { statut: 'refuse' } })),
    getDevisById: vi.fn(() => Promise.resolve({ data: { fichier_pdf: '/media/devis/DEV-PDF-AUTO.pdf' } })),
    // WIR217 — le sondage PDF lit l'ETAT du rendu (pret/en_cours/echec), et
    // non plus le devis entier : un echec definitif etait invisible.
    etatPdfDevis: vi.fn(() => Promise.resolve({
      data: { devis: 99, statut: 'pret', fichier_pdf: true, erreur: null, date: null },
    })),
    // WIR225 — le panneau de comparaison est servi par le SERVEUR (le groupe
    // complet de variantes), plus par une chaine reconstruite localement.
    getVariantes: vi.fn(() => Promise.resolve({ data: [] })),
    // WIR274 — fil du devis + composeur de note manuelle (`noterDevis`
    // n'etait appele que par l'auto-note de relance WhatsApp, VX222).
    historiqueDevis: vi.fn(() => Promise.resolve({ data: [] })),
    noterDevis: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    accepterDevis: vi.fn(() => Promise.resolve({ data: {} })),
    telechargerPdfDevis: vi.fn(() => Promise.resolve({
      data: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      headers: {},
    })),
    getVarianteConfig: vi.fn(() => Promise.resolve({ data: { variante_pct: '25.00' } })),
    dupliquerVariante: vi.fn(() => Promise.resolve({ data: [] })),
    // GAMMES — création de la SŒUR « gamme » (devis frère complet).
    dupliquerVarianteGamme: vi.fn(() => Promise.resolve({
      data: { source: {}, gamme: {}, gammes: [] },
    })),
    shareLinkDevis: vi.fn(() => Promise.resolve({ data: { token: 'tok123', path: '/proposition/tok123' } })),
    whatsappPreviewDevis: vi.fn(() => Promise.resolve({ data: { wa_url: 'https://wa.me/212600000000', message: 'Bonjour' } })),
    whatsappDevis: vi.fn(() => Promise.resolve({ data: { statut: 'envoye' } })),
    // QJR659 — partager le PDF (feuille native résolue) vaut envoi.
    partagePdfDevis: vi.fn(() => Promise.resolve({ data: { devis_statut: 'envoye' } })),
    // ADVS14 — le PDF partagé est celui de pdf-partage (lien et QR de signature).
    pdfAPartagerDevis: vi.fn(() => Promise.resolve({
      data: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      headers: {},
    })),
    // VX216(a) — « Réviser (nouvelle version) », mocké pour ne jamais
    // toucher le réseau réel dans le test du toast.warning associé.
    reviserDevis: vi.fn(() => Promise.resolve({ data: {} })),
    // QJR624 — l'acompte personnalisé du dialogue PDF est PATCHé dans
    // l'échéancier du devis avant le rendu.
    patchDevis: vi.fn(() => Promise.resolve({ data: {} })),
  }))

// QX26 — motifs de perte (taxonomie CRM, endpoint company-scoped existant).
vi.mock('../../api/crmApi', async (importOriginal) =>
  (await import('../../test/etendreApi')).etendreApi(importOriginal, {
    getMotifsPerte: vi.fn(() => Promise.resolve({
      data: [{ id: 5, nom: 'Trop cher' }, { id: 6, nom: 'Choisi un concurrent' }],
    })),
  }))

// WIR21 — vues sauvegardées côté serveur (remplace le localStorage FG11).
vi.mock('../../api/uxviewsApi', async () =>
  (await import('../../test/mocksVentesEcrans.js')).uxviewsApiVide({ id: 1, ecran: 'ventes.devis' }))

import DevisList from './DevisList'
import { renderListAvecStore } from './devisList.testHelpers.jsx'
import ventesApi from '../../api/ventesApi'
import { fetchDevis } from '../../features/ventes/store/ventesSlice'
import crmApi from '../../api/crmApi'
import uxviewsApi from '../../api/uxviewsApi'
import parametresApi from '../../api/parametresApi'
import { toast } from '../../ui'
// ARC49 — DevisList rend désormais son tableau via le moteur `ui/datatable`, qui
// lit la densité via useDensity() et EXIGE donc un <ThemeProvider> dans l'arbre
// (comme en production, où <Layout> l'enveloppe). Ajout de wrapper de HARNAIS
// uniquement — aucune assertion n'est modifiée.
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { formatMAD } from '../../lib/format'
import { exempleContrat, documentContrat } from '../../test/fixtures/contractSamples'
// NTI18N12 — bascule de locale réelle pour le bloc de tests « calendrier
// hégirien » en fin de fichier (I18nProvider n'est PAS monté ailleurs dans
// ce fichier : useI18n() y retombe sur son repli hors-provider, locale='fr').
import { I18nProvider } from '../../i18n'

// Réducteurs minimaux : seules les tranches lues par l'écran (ventes + auth).
// QG10 — l'écran lit aussi auth.role_nom + auth.permissions (useHasPermission).
// PEM — ce que la prise en main dit de la personne : « non accordé » sauf test qui dit le contraire.
const lirePriseEnMain = vi.fn()
vi.mock('../../features/onboarding/priseEnMain/priseEnMainApi', async (importOriginal) => ({
  ...(await importOriginal()),
  lirePriseEnMain: (...a) => lirePriseEnMain(...a),
}))

function makeStore({
  devis = [], loading = false, error = null, role = 'admin',
  role_nom = 'Directeur', permissions = [],
} = {}) {
  return configureStore({
    reducer: {
      ventes: (state = { devis, loading, error }) => state,
      auth: (state = { role, role_nom, permissions }) => state,
    },
  })
}

function renderList(opts, initialEntries = ['/ventes/devis']) {
  const store = makeStore(opts)
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={initialEntries}>
        <ThemeProvider>
          <DevisList />
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

describe('DevisList — états de chargement (J141)', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.runOnlyPendingTimers(); vi.useRealTimers() })

  it('garde l\'en-tête « Devis » visible pendant le chargement (pas de spinner plein écran)', () => {
    renderList({ loading: true })
    // L'en-tête de page reste présent — la mise en page ne saute pas au retour des données.
    expect(screen.getByRole('heading', { name: 'Devis' })).toBeVisible()
  })

  it('affiche un squelette de tableau (et non les vraies lignes) après le seuil', () => {
    renderList({ loading: true })
    // useDelayedLoading bascule sur le squelette à 500 ms (act() flush React).
    act(() => { vi.advanceTimersByTime(600) })
    const table = document.querySelector('table.data-table')
    expect(table).not.toBeNull()
    // Des cellules squelette sont rendues (placeholders animés), aucune vraie référence.
    // VX132 — le pulse Tailwind a été remplacé par le balayage CSS `.skeleton-shimmer`.
    expect(table.querySelector('.skeleton-shimmer, [class*="skeleton-shimmer"]')).not.toBeNull()
  })
})

describe('DevisList — relecture en cours ou ratée (AERR2)', () => {
  const trois = [1, 2, 3].map(i => ({
    id: i, reference: `DEV-AERR2-000${i}`, client_nom: 'ACME', statut: i === 1 ? 'brouillon' : 'envoye',
    date_creation: '2026-07-01', total_ttc: 1000 * i, nb_options: 1, version: 1,
  }))

  it('store loading: true puis error avec 3 devis chargés : les lignes restent, avis + Réessayer', () => {
    const { unmount } = renderList({ loading: true, devis: trois })
    expect(screen.getByText('DEV-AERR2-0002')).toBeVisible()
    expect(screen.queryByTestId('devis-pas-a-jour')).toBeNull()
    unmount()
    renderList({ loading: false, error: 'Network Error', devis: trois })
    expect(screen.getByText('DEV-AERR2-0003')).toBeVisible()
    const avis = screen.getByTestId('devis-pas-a-jour')
    expect(avis.textContent).toContain('Liste pas à jour')
    fetchDevis.mockClear()
    fireEvent.click(within(avis).getByRole('button', { name: 'Réessayer' }))
    expect(fetchDevis).toHaveBeenCalled()
  })
})

describe('DevisList — un délai dépassé se dit en français (T4-U1-011)', () => {
  it('« timeout of 20000ms exceeded » rangé par le slice : jamais affiché, phrase claire + Réessayer', () => {
    renderList({ loading: false, error: 'timeout of 20000ms exceeded', devis: [] })
    expect(document.body.textContent).not.toMatch(/timeout of/)
    expect(screen.getByText(/Le serveur met plus de temps que prévu/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeVisible()
  })
})

describe('DevisList — raccourci « a » sous une boîte (AERR14)', () => {
  it('modale d\'acceptation ouverte : « a » n\'ouvre pas la boîte PDF', async () => {
    const defile = vi.spyOn(window.HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {})
    renderList({
      devis: [{
        id: 77, reference: 'DEV-AERR14', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 5000, nb_options: 2, version: 1, is_active: true,
      }],
      permissions: ['ventes_valider'],
    }, ['/ventes/devis?devis=77'])
    fireEvent.click(within(screen.getByText('DEV-AERR14').closest('tr')).getByRole('button', { name: /Accepter/ }))
    await screen.findByText(/Accepter le devis — DEV-AERR14/)
    fireEvent.keyDown(document.body, { key: 'a' })
    expect(screen.queryByText(/Générer le PDF — DEV-AERR14/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByText(/Accepter le devis — DEV-AERR14/)).toBeNull())
    fireEvent.keyDown(document.body, { key: 'a' })
    expect(await screen.findByText(/Générer le PDF — DEV-AERR14/)).toBeTruthy()
    defile.mockRestore()
  })
})

describe('DevisList — approuver la remise (AERR16)', () => {
  it('Approuver la remise : confirmation nommée, Annuler ⇒ aucun POST', async () => {
    const user = userEvent.setup()
    const approuver = vi.spyOn(ventesApi, 'approuverRemise').mockResolvedValue({ data: {} })
    const demande = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderList({
      devis: [{
        id: 88, reference: 'DEV-2026-11-0007', client_nom: 'ACME', statut: 'brouillon',
        date_creation: '2026-11-01', total_ttc: 5000, nb_options: 1, version: 1,
        remise_globale: '12.00', remise_approuvee: false,
      }],
    })
    const row = screen.getByText('DEV-2026-11-0007').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Approuver la remise/ }))
    await waitFor(() => expect(demande).toHaveBeenCalledWith(
      'Approuver la remise de 12 % du devis DEV-2026-11-0007 ?'))
    expect(approuver).not.toHaveBeenCalled()
    demande.mockRestore()
    approuver.mockRestore()
  })
})

describe('DevisList — rendu des données (J141)', () => {
  it('rend les vraies lignes avec une pastille de statut quand le chargement est terminé', () => {
    renderList({
      loading: false,
      devis: [{
        id: 1, reference: 'DEV-2026-07-0001', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 12000, nb_options: 1, version: 1,
      }],
    })
    const cell = screen.getByText('DEV-2026-07-0001')
    expect(cell).toBeVisible()
    // La pastille de statut (StatusPill) restitue le libellé français dans la
    // ligne du tableau (le libellé apparaît aussi dans les cartes de résumé).
    const row = cell.closest('tr')
    expect(within(row).getByText('Envoyé')).toBeVisible()
  })
})

describe('DevisList — PVAB : devis à deux options, total « sans / avec »', () => {
  it('affiche les DEUX totaux séparés par « / » quand la comparaison est servie', () => {
    renderList({
      loading: false,
      devis: [{
        id: 41, reference: 'DEV-202608-0015', client_nom: 'ACME', statut: 'brouillon',
        date_creation: '2026-08-20', total_ttc: 77584, total_affiche: 42180,
        nb_options: 2, version: 1,
        comparaison_options: {
          nb_options: 2,
          sans: { ttc: 42180, ht_net: 35150, remise: 1850 },
          avec: { ttc: 60250, ht_net: 50208, remise: 2642 },
          roi: { prod_kwh: null, eco_s_ann: null, eco_a_ann: null, roi_s: null, roi_a: null },
        },
      }],
    })
    const row = screen.getByText('DEV-202608-0015').closest('tr')
    const cellule = row.querySelector('td[data-label="Total TTC"]')
    // Les deux montants, dans l'ordre sans / avec — jamais la somme 77 584.
    expect(cellule.textContent).toContain(`${formatMAD(42180)} / ${formatMAD(60250)}`)
    expect(cellule.textContent).not.toContain(formatMAD(77584))
    expect(within(row).getByText('2 options')).toBeVisible()
  })

  it('sans comparaison servie, retombe sur total_affiche (jamais total_ttc sommé)', () => {
    renderList({
      loading: false,
      devis: [{
        id: 42, reference: 'DEV-202608-0016', client_nom: 'ACME', statut: 'brouillon',
        date_creation: '2026-08-20', total_ttc: 77584, total_affiche: 42180,
        nb_options: 2, version: 1, comparaison_options: null,
      }],
    })
    const row = screen.getByText('DEV-202608-0016').closest('tr')
    const cellule = row.querySelector('td[data-label="Total TTC"]')
    expect(cellule.textContent).toContain(formatMAD(42180))
    expect(cellule.textContent).not.toContain(formatMAD(77584))
  })
})

describe('DevisList — WIR21 : vues sauvegardées côté serveur', () => {
  const oneDevis = [{
    id: 1, reference: 'DEV-2026-07-0001', client_nom: 'ACME', statut: 'envoye',
    date_creation: '2026-07-01', total_ttc: 12000, nb_options: 1, version: 1,
  }]

  it('affiche le bouton « Vues » (ViewsManagerPopover) au lieu des chips localStorage', async () => {
    renderList({ loading: false, devis: oneDevis })
    expect(await screen.findByTestId('uxviews-open-btn')).toBeInTheDocument()
    await waitFor(() => expect(uxviewsApi.listSavedViews).toHaveBeenCalledWith('ventes.devis', expect.objectContaining({ page: 1 })))
  })

  it('« Enregistrer cette vue » crée une SavedView serveur (ecran ventes.devis)', async () => {
    const promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('Mes devis envoyés')
    renderList({ loading: false, devis: oneDevis })
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer cette vue/ }))
    await waitFor(() => expect(uxviewsApi.createSavedView).toHaveBeenCalledWith(expect.objectContaining({
      ecran: 'ventes.devis', nom: 'Mes devis envoyés', visibilite: 'PERSONNELLE',
    })))
    promptSpy.mockRestore()
  })
})

describe('DevisList — U5 : factures + bon de commande générés', () => {
  it('affiche des chips facture (réf + statut) et bon de commande dans la ligne', () => {
    renderList({
      loading: false,
      devis: [{
        id: 7, reference: 'DEV-2026-07-0007', client_nom: 'ACME', statut: 'accepte',
        date_creation: '2026-07-01', total_ttc: 50000, nb_options: 1, version: 1,
        factures_liees: [
          { id: 11, reference: 'FAC-2026-07-0011', statut: 'emise', statut_display: 'Émise', type_facture: 'acompte' },
        ],
        bon_commande_etat: { exists: true, id: 5, reference: 'BC-2026-07-0005', statut: 'confirme', statut_display: 'Confirmé', mismatch: false },
      }],
    })
    const row = screen.getByText('DEV-2026-07-0007').closest('tr')
    // La facture liée apparaît avec sa référence et son libellé de statut.
    expect(within(row).getByText(/FAC-2026-07-0011/)).toBeVisible()
    expect(within(row).getByText(/Émise/)).toBeVisible()
    // Le bon de commande lié apparaît aussi.
    expect(within(row).getByText('BC-2026-07-0005')).toBeVisible()
  })

  it('n\'affiche aucune chip document quand le devis n\'a ni facture ni BC', () => {
    renderList({
      loading: false,
      devis: [{
        id: 8, reference: 'DEV-2026-07-0008', client_nom: 'ACME', statut: 'brouillon',
        date_creation: '2026-07-01', total_ttc: 1000, nb_options: 1, version: 1,
        factures_liees: [], bon_commande_etat: { exists: false, mismatch: false },
      }],
    })
    const row = screen.getByText('DEV-2026-07-0008').closest('tr')
    expect(within(row).queryByText(/FAC-/)).toBeNull()
    expect(within(row).queryByText(/^BC-/)).toBeNull()
  })
})

describe('DevisList — U7 : révisions remplacées masquées par défaut', () => {
  const data = () => ([
    {
      id: 1, reference: 'DEV-V1', client_nom: 'ACME', statut: 'envoye',
      date_creation: '2026-07-01', total_ttc: 1000, nb_options: 1, version: 1,
      is_active: false, superseded_by_ref: 'DEV-V2',
    },
    {
      id: 2, reference: 'DEV-V2', client_nom: 'ACME', statut: 'envoye',
      date_creation: '2026-07-02', total_ttc: 1200, nb_options: 1, version: 2,
      is_active: true, version_parent_ref: 'DEV-V1',
    },
  ])

  it('masque la révision remplacée (is_active=false) par défaut', () => {
    renderList({ loading: false, devis: data() })
    // La version courante est visible…
    expect(screen.getByText('DEV-V2')).toBeVisible()
    // …mais la version remplacée n'apparaît pas comme une ligne « vivante ».
    expect(screen.queryByText('DEV-V1')).toBeNull()
  })

  it('réaffiche la révision remplacée, badgée « Remplacé », via la bascule', () => {
    renderList({ loading: false, devis: data() })
    const toggle = screen.getByRole('button', { name: /Voir les versions remplacées \(1\)/ })
    fireEvent.click(toggle)
    const row = screen.getByText('DEV-V1').closest('tr')
    expect(within(row).getByText('Remplacé')).toBeVisible()
    // Le lien « remplacé par DEV-V2 » est présent dans la ligne remplacée.
    expect(within(row).getByText('DEV-V2')).toBeVisible()
  })

  it('P95-04 — la recherche montre le devis ACCEPTÉ en cours de révision, jamais un autre remplacé', () => {
    const [v1, v2] = data()
    renderList({ loading: false, devis: [{ ...v1, statut: 'accepte' }, v2, { ...v1, id: 3, reference: 'DEV-V1-ENVOYE' }] })
    expect(screen.queryByText('DEV-V1')).toBeNull()
    fireEvent.change(screen.getByPlaceholderText(/Rechercher/i), { target: { value: 'DEV-V1' } })
    expect(within(screen.getByText('DEV-V1').closest('tr')).getByText('Remplacé')).toBeVisible()
    expect(screen.queryByText('DEV-V1-ENVOYE')).toBeNull()
  })
})

describe('DevisList — WR1/QX26 : refus passe par l\'action dédiée refuser() avec motif obligatoire', () => {
  it('ouvre une modale de motif obligatoire (jamais un window.prompt optionnel)', async () => {
    renderList({
      loading: false,
      permissions: ['ventes_valider'],
      devis: [{
        id: 42, reference: 'DEV-REFUS', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 5000, nb_options: 1, version: 1,
      }],
    })
    const row = screen.getByText('DEV-REFUS').closest('tr')
    fireEvent.click(within(row).getByRole('button', { name: /Refuser/ }))
    await waitFor(() => {
      expect(screen.getByText(/Refuser le devis — DEV-REFUS/)).toBeVisible()
    })
    // Le bouton de confirmation reste désactivé sans motif choisi.
    expect(screen.getByRole('button', { name: /Confirmer le refus/ })).toBeDisabled()
  })

  it('appelle ventesApi.refuserDevis avec le motif choisi (jamais un PATCH statut direct)', async () => {
    const user = userEvent.setup()
    renderList({
      loading: false,
      permissions: ['ventes_valider'],
      devis: [{
        id: 42, reference: 'DEV-REFUS', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 5000, nb_options: 1, version: 1,
      }],
    })
    const row = screen.getByText('DEV-REFUS').closest('tr')
    fireEvent.click(within(row).getByRole('button', { name: /Refuser/ }))
    await waitFor(() => expect(crmApi.getMotifsPerte).toHaveBeenCalled())
    await user.click(screen.getByRole('combobox'))
    await waitFor(() => expect(screen.getByText('Trop cher')).toBeVisible())
    await user.click(screen.getByText('Trop cher'))
    await user.click(screen.getByRole('button', { name: /Confirmer le refus/ }))
    await waitFor(() => {
      // ADEV44 — le NOM du motif (contrat devis_refuser.json), plus son id.
      expect(ventesApi.refuserDevis).toHaveBeenCalledWith(42, { motif: 'Trop cher' })
    })
  })
})

describe('DevisList — QG1 : ouverture automatique du PDF après « Générer »', () => {
  it('ouvre le PDF tout seul dès que le polling détecte fichier_pdf (pas de second clic)', async () => {
    // jsdom n'implémente pas createObjectURL/revokeObjectURL par défaut.
    const createObjectURL = vi.fn(() => 'blob:mock-url')
    const revokeObjectURL = vi.fn()
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    renderList({
      loading: false,
      devis: [{
        id: 99, reference: 'DEV-PDF-AUTO', client_nom: 'ACME', statut: 'brouillon',
        date_creation: '2026-07-01', total_ttc: 3000, nb_options: 1, version: 1,
      }],
    })

    const row = screen.getByText('DEV-PDF-AUTO').closest('tr')
    fireEvent.click(within(row).getByTitle('Générer le PDF (choix du format)'))

    // La modale de format s'ouvre — on lance la génération.
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /Générer/ }))

    // Le polling (setTimeout réel 2s) voit fichier_pdf prêt et télécharge
    // automatiquement le PDF sans action supplémentaire de l'utilisateur.
    await waitFor(() => {
      expect(ventesApi.telechargerPdfDevis).toHaveBeenCalledWith(99)
    }, { timeout: 8000 })
    await waitFor(() => { expect(clickSpy).toHaveBeenCalled() })

    clickSpy.mockRestore()
  }, 15000)
})

// ACAL1236 — un sondage `etat-pdf` manqué (502) replanifie au même pas ; après
// 5 manqués de suite, le dialogue le dit (« Réessayer ») et le sondage s'arrête.
describe('DevisList — ACAL1236 : le sondage du PDF survit à un sondage manqué', () => {
  const panne = Object.assign(new Error('Request failed with status code 502'), { response: { status: 502 } })
  const avancer = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const lancer = async () => {
    renderList({ loading: false, devis: [{ id: 99, reference: 'DEV-PDF-502', client_nom: 'ACME', statut: 'brouillon', date_creation: '2026-07-01', total_ttc: 3000, nb_options: 1, version: 1 }] })
    fireEvent.click(within(screen.getByText('DEV-PDF-502').closest('tr')).getByTitle('Générer le PDF (choix du format)'))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Générer/ }))
  }
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    ventesApi.etatPdfDevis.mockClear()
    ventesApi.telechargerPdfDevis.mockClear()
  })
  afterEach(() => { vi.useRealTimers() })

  it('un 502 puis prêt ⇒ le sondage reprend et le PDF est téléchargé', async () => {
    ventesApi.etatPdfDevis.mockRejectedValueOnce(panne)
    await lancer()
    await avancer(2000)
    expect(ventesApi.etatPdfDevis).toHaveBeenCalledTimes(1)
    await avancer(2000)
    expect(ventesApi.etatPdfDevis).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(ventesApi.telechargerPdfDevis).toHaveBeenCalledWith(99))
  })

  it('5 sondages manqués de suite ⇒ « la vérification du PDF a échoué » + Réessayer, puis arrêt', async () => {
    const erreur = vi.spyOn(toast, 'error')
    onTestFinished(() => erreur.mockRestore())
    for (let i = 0; i < 5; i += 1) ventesApi.etatPdfDevis.mockRejectedValueOnce(panne)
    await lancer()
    for (let i = 0; i < 5; i += 1) await avancer(2000)
    const dit = erreur.mock.calls.find(([m]) => /la vérification du PDF a échoué/.test(m))
    expect(dit?.[1]?.action?.label).toBe('Réessayer')
    await avancer(30000)
    expect(ventesApi.etatPdfDevis).toHaveBeenCalledTimes(5)
    expect(ventesApi.telechargerPdfDevis).not.toHaveBeenCalled()
  })
})

describe('DevisList — U8 : état du bon de commande + incohérence', () => {
  // APX17 — les signaux SECONDAIRES du statut (option acceptée, proposition
  // signée, état du BC, incohérence, boucle « pris en charge ») ne sont plus
  // EMPILÉS dans la cellule : ils vivent dans un Popover « Détails », ce qui
  // rend la hauteur de ligne stable (et le scroll juste au-delà de ~100 devis,
  // le moteur DataTable estimant une hauteur constante). L'anomalie de BC
  // reste signalée SUR la ligne ; le détail s'ouvre au clic.
  const ouvrirDetails = async (row) => {
    await userEvent.click(within(row).getByRole('button', { name: /Détails du statut/ }))
  }

  it('affiche le statut du BC et avertit quand un devis accepté a un BC annulé', async () => {
    renderList({
      loading: false,
      devis: [{
        id: 3, reference: 'DEV-BC-ANN', client_nom: 'ACME', statut: 'accepte',
        date_creation: '2026-07-01', total_ttc: 9000, nb_options: 1, version: 1,
        bon_commande_etat: { exists: true, id: 9, reference: 'BC-9', statut: 'annule', statut_display: 'Annulé', mismatch: true },
      }],
    })
    const row = screen.getByText('DEV-BC-ANN').closest('tr')
    await ouvrirDetails(row)
    expect(await screen.findByText(/BC : Annulé/)).toBeVisible()
    expect(screen.getByText('Devis accepté mais BC annulé')).toBeVisible()
  })

  it('avertit quand un devis accepté n\'a aucun bon de commande', async () => {
    renderList({
      loading: false,
      devis: [{
        id: 4, reference: 'DEV-BC-NONE', client_nom: 'ACME', statut: 'accepte',
        date_creation: '2026-07-01', total_ttc: 9000, nb_options: 1, version: 1,
        bon_commande_etat: { exists: false, reference: null, statut: null, statut_display: null, mismatch: true },
      }],
    })
    const row = screen.getByText('DEV-BC-NONE').closest('tr')
    await ouvrirDetails(row)
    expect(await screen.findByText('Devis accepté sans bon de commande')).toBeVisible()
  })

  it('n\'avertit pas quand le BC est confirmé sur un devis accepté', async () => {
    renderList({
      loading: false,
      devis: [{
        id: 5, reference: 'DEV-BC-OK', client_nom: 'ACME', statut: 'accepte',
        date_creation: '2026-07-01', total_ttc: 9000, nb_options: 1, version: 1,
        bon_commande_etat: { exists: true, id: 10, reference: 'BC-10', statut: 'confirme', statut_display: 'Confirmé', mismatch: false },
      }],
    })
    const row = screen.getByText('DEV-BC-OK').closest('tr')
    await ouvrirDetails(row)
    expect(await screen.findByText(/BC : Confirmé/)).toBeVisible()
    expect(screen.queryByText(/BC annulé|sans bon de commande/)).toBeNull()
  })
})

describe('DevisList — QG10 : modale « Variante » (% + navigation comparaison)', () => {
  const draft = () => ([{
    id: 20, reference: 'DEV-VAR', client_nom: 'ACME', statut: 'brouillon',
    date_creation: '2026-07-01', total_ttc: 4000, nb_options: 1, version: 1,
  }])

  it('ACNC13 — deux envois de variantes après ECONNABORTED portent la même clé', async () => {
    const user = userEvent.setup()
    ventesApi.dupliquerVariante.mockClear()
    ventesApi.dupliquerVariante.mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }))
    renderList({ loading: false, devis: draft(), role_nom: 'Directeur' })
    await user.click(within(screen.getByText('DEV-VAR').closest('tr')).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Variante/ }))
    await screen.findByLabelText(/Pourcentage de variation/)
    fireEvent.click(screen.getByRole('button', { name: /Créer les variantes/ }))
    await waitFor(() => expect(ventesApi.dupliquerVariante).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: /Créer les variantes/ })).not.toBeDisabled())
    fireEvent.click(screen.getByRole('button', { name: /Créer les variantes/ }))
    await waitFor(() => expect(ventesApi.dupliquerVariante).toHaveBeenCalledTimes(2))
    const [cle1, cle2] = ventesApi.dupliquerVariante.mock.calls.map(c => c[1].idempotency_key)
    expect(cle1).toBeTruthy()
    expect(cle2).toBe(cle1)
  })

  it('ouvre une modale pré-remplie depuis la config société (variante_pct)', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: draft(), role_nom: 'Directeur', permissions: ['ventes_voir', 'prix_vente_voir', 'parametres_modifier'] })
    const row = screen.getByText('DEV-VAR').closest('tr')
    // VX20 — « Variante » vit désormais dans le menu « Plus d'actions ».
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Variante/ }))
    // La config est lue (GET variante-config) et le % pré-rempli à 25.
    await waitFor(() => {
      expect(ventesApi.getVarianteConfig).toHaveBeenCalled()
    })
    const input = await screen.findByLabelText(/Pourcentage de variation/)
    await waitFor(() => { expect(input.value).toBe('25') })
    // ADRG11 — le champ est éditable avec `parametres_modifier` (pas readOnly).
    expect(input).not.toHaveAttribute('readonly')
  })

  it('AERR148 — 17.50 pré-rempli 17,5, envoyé 17.5', async () => {
    // C-AERR-VER1-165 — mutant : remettre `Math.round` ⇒ 18.
    ventesApi.getVarianteConfig.mockResolvedValueOnce({ data: { variante_pct: '17.50' } })
    ventesApi.dupliquerVariante.mockClear()
    const user = userEvent.setup()
    renderList({ loading: false, devis: draft(), role_nom: 'Directeur', permissions: ['ventes_voir', 'prix_vente_voir', 'parametres_modifier'] })
    await user.click(within(screen.getByText('DEV-VAR').closest('tr')).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Variante/ }))
    const input = await screen.findByLabelText(/Pourcentage de variation/)
    await waitFor(() => { expect(input.value).toBe('17.5') })
    fireEvent.click(screen.getByRole('button', { name: /Créer les variantes/ }))
    await waitFor(() => expect(ventesApi.dupliquerVariante)
      .toHaveBeenCalledWith(20, { variante_pct: 17.5, idempotency_key: expect.any(String) }))
  })

  it('crée les variantes avec le % puis ouvre la comparaison (panneau versions)', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: draft(), role_nom: 'Commercial responsable' })
    const row = screen.getByText('DEV-VAR').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Variante/ }))
    await screen.findByLabelText(/Pourcentage de variation/)
    fireEvent.click(screen.getByRole('button', { name: /Créer les variantes/ }))
    await waitFor(() => {
      // Le % (25) est transmis en override de requête.
      expect(ventesApi.dupliquerVariante).toHaveBeenCalledWith(20, { variante_pct: 25, idempotency_key: expect.any(String) })
    })
    // La comparaison s'ouvre : le panneau (WIR225 — servi par getVariantes)
    // apparaît et le groupe est demandé au serveur.
    await waitFor(() => {
      expect(screen.getByText('Comparaison des variantes')).toBeTruthy()
    })
    await waitFor(() => { expect(ventesApi.getVariantes).toHaveBeenCalledWith(20) })
  })

  it('rend le champ % en lecture seule pour un rôle non autorisé', async () => {
    const user = userEvent.setup()
    // ADRG19 — le Commercial porte `ventes_modifier` (le geste Variante l'exige).
    renderList({ loading: false, devis: draft(), role: 'commercial', role_nom: 'Commercial',
      permissions: ['ventes_voir', 'prix_vente_voir', 'ventes_modifier'] })
    const row = screen.getByText('DEV-VAR').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Variante/ }))
    const input = await screen.findByLabelText(/Pourcentage de variation/)
    expect(input).toHaveAttribute('readonly')
  })

  it('D-CHL5-69 — sans le droit des montants : « réservé », et aucun pourcentage inventé n’est envoyé', async () => {
    const user = userEvent.setup()
    ventesApi.getVarianteConfig.mockResolvedValueOnce({ data: {} })
    ventesApi.dupliquerVariante.mockClear()
    renderList({ loading: false, devis: draft(), role: 'responsable', role_nom: 'Rôle sans montants',
      permissions: ['ventes_voir', 'ventes_modifier'] })
    const row = screen.getByText('DEV-VAR').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Variante/ }))
    expect(await screen.findByText('Pourcentage de variation : réservé')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Pourcentage de variation/)).toBeNull()
    await user.click(screen.getByRole('button', { name: /Créer les variantes/ }))
    await waitFor(() => expect(ventesApi.dupliquerVariante).toHaveBeenCalledWith(20, { idempotency_key: expect.any(String) }))
  })
})

// ── GAMMES (fondateur 2026-08-18) — offre à DEUX GAMMES, envoi à la carte.
describe('DevisList — GAMMES : créer une variante de gamme', () => {
  const draft = () => ([{
    id: 21, reference: 'DEV-GAM', client_nom: 'ACME', statut: 'brouillon',
    date_creation: '2026-08-18', total_ttc: 60000, nb_options: 1, version: 1,
  }])

  it('ouvre une modale aux libellés LIBRES (défauts Essentielle / Premium)', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: draft(), role_nom: 'Directeur' })
    const row = screen.getByText('DEV-GAM').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Créer une variante de gamme/ }))
    const nom = await screen.findByLabelText(/Nom de la nouvelle gamme/)
    const nomSource = screen.getByLabelText(/Nom de la gamme de ce devis/)
    expect(nom.value).toBe('Premium')
    expect(nomSource.value).toBe('Essentielle')
    // Aucune marque n'est imposée : les deux champs sont éditables.
    expect(nom).not.toHaveAttribute('readonly')
  })

  it('crée la gamme avec le libellé saisi puis ouvre la comparaison', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: draft(), role_nom: 'Commercial responsable' })
    const row = screen.getByText('DEV-GAM').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Créer une variante de gamme/ }))
    const nom = await screen.findByLabelText(/Nom de la nouvelle gamme/)
    fireEvent.change(nom, { target: { value: 'Confort Atlas' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer la gamme/ }))
    await waitFor(() => {
      expect(ventesApi.dupliquerVarianteGamme).toHaveBeenCalledWith(21, {
        nom: 'Confort Atlas', nom_source: 'Essentielle', recommandee: false,
        idempotency_key: expect.any(String),
      })
    })
    // WIR225 — le panneau s'appelle desormais « Comparaison des variantes »
    // (et il est servi par `getVariantes`, plus par une chaine locale).
    await waitFor(() => {
      expect(screen.getByText('Comparaison des variantes')).toBeTruthy()
    })
  })

  it('la case « Recommander » désigne la NOUVELLE gamme', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: draft(), role_nom: 'Directeur' })
    const row = screen.getByText('DEV-GAM').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Créer une variante de gamme/ }))
    await screen.findByLabelText(/Nom de la nouvelle gamme/)
    fireEvent.click(screen.getByRole('checkbox', { name: /Recommander la nouvelle gamme/ }))
    fireEvent.click(screen.getByRole('button', { name: /Créer la gamme/ }))
    await waitFor(() => {
      expect(ventesApi.dupliquerVarianteGamme).toHaveBeenCalledWith(
        21, expect.objectContaining({ recommandee: true }))
    })
  })
})

describe('DevisList — GAMMES : envoi à la carte (seule / les deux)', () => {
  const draft = () => ([{
    id: 22, reference: 'DEV-ENV', client_nom: 'ACME', statut: 'brouillon',
    date_creation: '2026-08-18', total_ttc: 60000, nb_options: 1, version: 1,
  }])

  const previewAvecGamme = () => {
    ventesApi.whatsappPreviewDevis.mockResolvedValueOnce({
      data: {
        wa_url: 'https://wa.me/212600000000',
        message: 'Bonjour',
        gamme: {
          envoi: 'les_deux', nom: 'Essentielle',
          soeur_nom: 'Premium', soeur_reference: 'DEV-ENV-P',
          recommandee: 'Essentielle',
        },
      },
    })
  }

  // wa.me ne doit jamais s'ouvrir pendant les tests : on neutralise window.open
  // et on le RESTAURE explicitement (jamais restoreAllMocks, qui viderait aussi
  // les mocks de module partagés par les autres describes de ce fichier).
  let openSpy
  beforeEach(() => {
    ventesApi.whatsappDevis.mockClear()
    openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
  })
  afterEach(() => { openSpy.mockRestore() })

  it('devis SANS gamme → la modale d’envoi est inchangée (aucun choix)', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: draft(), role_nom: 'Directeur' })
    const row = screen.getByText('DEV-ENV').closest('tr')
    await user.click(within(row).getByRole('button', { name: /^Envoyer$/ }))
    await screen.findByRole('button', { name: /Ouvrir WhatsApp/ })
    expect(screen.queryByText(/Gammes à envoyer/)).toBeNull()
  })

  it('paire de gammes → défaut « les deux » avec la recommandée nommée', async () => {
    const user = userEvent.setup()
    previewAvecGamme()
    renderList({ loading: false, devis: draft(), role_nom: 'Directeur' })
    const row = screen.getByText('DEV-ENV').closest('tr')
    await user.click(within(row).getByRole('button', { name: /^Envoyer$/ }))
    const lesDeux = await screen.findByRole('radio', { name: /Envoyer les deux/ })
    expect(lesDeux.checked).toBe(true)
    expect(screen.getByText(/recommandée : Essentielle/)).toBeTruthy()
  })

  it('« cette gamme seule » part avec l’envoi WhatsApp', async () => {
    const user = userEvent.setup()
    previewAvecGamme()
    renderList({ loading: false, devis: draft(), role_nom: 'Directeur' })
    const row = screen.getByText('DEV-ENV').closest('tr')
    await user.click(within(row).getByRole('button', { name: /^Envoyer$/ }))
    const seule = await screen.findByRole('radio', { name: /Envoyer cette gamme seule/ })
    fireEvent.click(seule)
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    await waitFor(() => {
      expect(ventesApi.whatsappDevis).toHaveBeenCalledWith(22, { gamme_envoi: 'seule' })
    })
  })
})

describe('DevisList — QG11/QG12 : design 3D (roof_layout) lecture seule', () => {
  const withRoof = () => ([{
    id: 30, reference: 'DEV-ROOF', client_nom: 'ACME', statut: 'envoye',
    date_creation: '2026-07-01', total_ttc: 9000, nb_options: 1, version: 1,
    roof_layout: {
      version: 1, zones: [{
        id: 'z1', label: 'Toit', roofType: 'flat', pitchDeg: 15,
        facingAzimuthDeg: 180, neededPanels: 10,
        vertices: [[-7.60, 33.50], [-7.599, 33.50], [-7.599, 33.501], [-7.60, 33.501]],
        obstacles: [],
      }],
    },
  }])

  it('affiche l\'action « Design 3D » dans le menu « Plus » et ouvre le panneau en lecture seule', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: withRoof() })
    const row = screen.getByText('DEV-ROOF').closest('tr')
    // VX20 — « Design 3D » vit désormais dans le menu « Plus d'actions ».
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /^Design 3D$/ }))
    // Le plan SVG (RoofViewer) apparaît dans le détail.
    expect(screen.getByTestId('roofviewer-svg')).toBeTruthy()
    expect(screen.getByText(/Design 3D de la toiture — DEV-ROOF/)).toBeTruthy()
  })

  it('n\'affiche AUCUNE action design 3D quand le devis n\'a pas de roof_layout', async () => {
    const user = userEvent.setup()
    renderList({
      loading: false,
      devis: [{
        id: 31, reference: 'DEV-NOROOF', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 9000, nb_options: 1, version: 1,
      }],
    })
    const row = screen.getByText('DEV-NOROOF').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    expect(await screen.findByRole('menu')).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: /Design 3D/ })).toBeNull()
  })

  it('ouvre la fenêtre plein écran (/ventes/devis/:id/3d) via l\'affordance', async () => {
    const user = userEvent.setup()
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    renderList({ loading: false, devis: withRoof() })
    const row = screen.getByText('DEV-ROOF').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole(
      'menuitem', { name: /Ouvrir le design 3D de DEV-ROOF dans une fenêtre/ },
    ))
    expect(openSpy).toHaveBeenCalledWith('/ventes/devis/30/3d', '_blank', 'noopener')
    openSpy.mockRestore()
  })
})

describe('DevisList — WR2/QJR531 : copier le lien de proposition = envoi (D-QJR5-3)', () => {
  it('appelle shareLinkDevis avec envoi, copie l\'URL publique et recharge la liste', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn(() => Promise.resolve())
    // navigator.clipboard peut être un getter en lecture seule selon la version
    // de jsdom → defineProperty (configurable) au lieu d'Object.assign qui jette.
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText }, configurable: true, writable: true,
    })
    renderList({
      loading: false,
      devis: [{
        id: 40, reference: 'DEV-SHARE', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 7000, nb_options: 1, version: 1,
      }],
    })
    const row = screen.getByText('DEV-SHARE').closest('tr')
    // VX20 — « Copier le lien de la proposition » vit désormais dans le menu
    // « Plus d'actions ».
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    const fetchAvant = fetchDevis.mock.calls.length
    await user.click(await screen.findByRole('menuitem', { name: /Copier le lien de la proposition/ }))
    await waitFor(() => {
      // QJR531 — copier le lien CLIENT = envoi (mark_devis_sent côté serveur).
      expect(ventesApi.shareLinkDevis).toHaveBeenCalledWith(40, { envoi: true })
    })
    await waitFor(() => {
      // L'URL complète est reconstruite depuis le path renvoyé (/proposition/<token>).
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/proposition/tok123'))
    })
    // APRF8 — le statut a bougé côté serveur : la SEULE ligne touchée est relue
    // (GET devis/<id>/), jamais la liste entière.
    await waitFor(() => { expect(ventesApi.getDevisById).toHaveBeenCalledWith(40) })
    expect(fetchDevis.mock.calls.length).toBe(fetchAvant)
  })

  it('« Copier l\'aperçu interne » reste SANS envoi', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText }, configurable: true, writable: true,
    })
    ventesApi.shareLinkDevis.mockClear()
    ventesApi.shareLinkDevis.mockImplementationOnce(() => Promise.resolve({
      data: { token: 'tok123', path: '/proposition/tok123', path_interne: '/proposition/int456' },
    }))
    renderList({
      loading: false,
      devis: [{
        id: 40, reference: 'DEV-SHARE', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 7000, nb_options: 1, version: 1,
      }],
    })
    const row = screen.getByText('DEV-SHARE').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Copier l.aperçu interne/ }))
    await waitFor(() => {
      expect(ventesApi.shareLinkDevis).toHaveBeenCalledWith(40)
    })
    expect(ventesApi.shareLinkDevis.mock.calls[0]).toHaveLength(1)
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/proposition/int456'))
    })
  })

  it('AERR9 — writeText rejeté : pas de « Lien copié », l\'URL est affichée', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn(() => Promise.reject(new Error('NotAllowedError')))
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText }, configurable: true, writable: true,
    })
    const succes = vi.spyOn(toast, 'success')
    const avertit = vi.spyOn(toast, 'warning')
    renderList({
      loading: false,
      devis: [{
        id: 40, reference: 'DEV-SHARE', client_nom: 'ACME', statut: 'brouillon',
        date_creation: '2026-07-01', total_ttc: 7000, nb_options: 1, version: 1,
      }],
    })
    const row = screen.getByText('DEV-SHARE').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Copier le lien de la proposition/ }))
    await waitFor(() => { expect(avertit).toHaveBeenCalled() })
    const [message, opts] = avertit.mock.calls.at(-1)
    expect(message).toContain('Copie impossible — devis marqué envoyé')
    expect(opts.description).toContain('/proposition/tok123')
    expect(succes).not.toHaveBeenCalledWith('Lien copié — devis marqué envoyé.')
    succes.mockRestore()
    avertit.mockRestore()
  })
})

describe('DevisList — XSAL16 : résumé d\'engagement par section', () => {
  it('affiche le temps passé par section quand engagement est renseigné', () => {
    renderList({
      loading: false,
      devis: [{
        id: 50, reference: 'DEV-ENGAGE', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 9000, nb_options: 1, version: 1,
        engagement: { prix: { seconds: 120, hits: 4 }, etude: { seconds: 15, hits: 1 } },
      }],
    })
    const row = screen.getByText('DEV-ENGAGE').closest('tr')
    // Section la plus engagée (prix, 120s → 2 min) en premier.
    expect(within(row).getByText(/2 min sur prix/)).toBeVisible()
    expect(within(row).getByText(/15 s sur étude/)).toBeVisible()
  })

  it('n\'affiche aucun résumé sans beacon (engagement vide)', () => {
    renderList({
      loading: false,
      devis: [{
        id: 51, reference: 'DEV-NOENGAGE', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 9000, nb_options: 1, version: 1,
        engagement: {},
      }],
    })
    const row = screen.getByText('DEV-NOENGAGE').closest('tr')
    expect(within(row).queryByText(/sur prix|sur étude/)).toBeNull()
  })
})

describe('DevisList — VX216(a) : seam devis↔chantier visible côté vendeur', () => {
  it('badge « Chantier en cours (compo gelée) » quand le chantier lié n\'est ni réceptionné ni clôturé', () => {
    renderList({
      loading: false,
      devis: [{
        id: 70, reference: 'DEV-VX216-A', client_nom: 'ACME', statut: 'accepte',
        date_creation: '2026-07-01', total_ttc: 20000, nb_options: 1, version: 1,
        chantier: { id: 5, reference: 'CH-2026-07-0005', statut: 'en_cours' },
      }],
    })
    const row = screen.getByText('DEV-VX216-A').closest('tr')
    expect(within(row).getByText('Chantier en cours (compo gelée)')).toBeVisible()
  })

  it('aucun badge quand le chantier est réceptionné/clôturé (composition plus « engagée »)', () => {
    renderList({
      loading: false,
      devis: [{
        id: 71, reference: 'DEV-VX216-B', client_nom: 'ACME', statut: 'accepte',
        date_creation: '2026-07-01', total_ttc: 20000, nb_options: 1, version: 1,
        chantier: { id: 6, reference: 'CH-2026-07-0006', statut: 'cloture' },
      }],
    })
    const row = screen.getByText('DEV-VX216-B').closest('tr')
    expect(within(row).queryByText('Chantier en cours (compo gelée)')).toBeNull()
  })

  it('« Réviser (nouvelle version) » avertit (toast.warning) quand un chantier en cours est lié', async () => {
    const user = userEvent.setup()
    const warnSpy = vi.spyOn(toast, 'warning')
    renderList({
      loading: false,
      devis: [{
        id: 72, reference: 'DEV-VX216-C', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 20000, nb_options: 1, version: 1,
        is_active: true, revision_possible: true,
        chantier: { id: 7, reference: 'CH-2026-07-0007', statut: 'planifie' },
      }],
    })
    const row = screen.getByText('DEV-VX216-C').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(screen.getByRole('menuitem', { name: /Réviser/ }))
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('CH-2026-07-0007'))
  })
})

describe('DevisList — VX140 : ≤5 boutons d\'action visibles + menu, cellule Référence à 2 niveaux', () => {
  it('un devis brouillon montre au plus 5 boutons visibles + le menu « Plus d\'actions »', () => {
    renderList({
      loading: false,
      devis: [{
        id: 60, reference: 'DEV-VX140-A', client_nom: 'ACME', statut: 'brouillon',
        date_creation: '2026-07-01', total_ttc: 5000, nb_options: 1, version: 1,
      }],
    })
    const row = screen.getByText('DEV-VX140-A').closest('tr')
    const actionsCell = row.cells[row.cells.length - 1]
    const buttons = within(actionsCell).getAllByRole('button')
    // PDF, Envoyer, Générer facture (désactivé), Plus d'actions = 4 boutons visibles.
    expect(buttons.length).toBeLessThanOrEqual(5)
    expect(within(actionsCell).getByRole('button', { name: /Plus d'actions/ })).toBeVisible()
  })

  it('un devis envoyé montre au plus 5 boutons visibles + le menu « Plus d\'actions »', () => {
    renderList({
      loading: false,
      devis: [{
        id: 61, reference: 'DEV-VX140-B', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 5000, nb_options: 1, version: 1,
      }],
    })
    const row = screen.getByText('DEV-VX140-B').closest('tr')
    const actionsCell = row.cells[row.cells.length - 1]
    const buttons = within(actionsCell).getAllByRole('button')
    // PDF, Accepter, Refuser, Générer facture (désactivé), Plus d'actions = 5 boutons visibles.
    expect(buttons.length).toBeLessThanOrEqual(5)
  })

  it('la cellule Référence rend la référence + badges en ligne 1, métadonnées compactes en ligne 2', () => {
    renderList({
      loading: false,
      devis: [{
        id: 62, reference: 'DEV-VX140-C', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 5000, nb_options: 1, version: 2,
        version_parent_ref: 'DEV-VX140-B0', deja_consulte: true, nombre_vues: 3,
      }],
    })
    const refCell = screen.getByTestId('ref-cell-62')
    // Ligne 1 : référence + badge de version, en gras.
    const line1 = refCell.firstElementChild
    expect(line1.className).toMatch(/font-semibold/)
    expect(within(line1).getByText('DEV-VX140-C')).toBeVisible()
    expect(within(line1).getByText('v2')).toBeVisible()
    // Ligne 2 : métadonnées muted, text-xs, séparées par « · ».
    const line2 = line1.nextElementSibling
    expect(line2.className).toMatch(/text-xs/)
    expect(line2.className).toMatch(/text-muted-foreground/)
    expect(within(line2).getByText(/Voir les versions/)).toBeVisible()
    expect(within(line2).getByText(/Consulté ×3/)).toBeVisible()
  })

  it('la cellule Référence ne rend pas de ligne 2 quand il n\'y a aucune métadonnée', () => {
    renderList({
      loading: false,
      devis: [{
        id: 63, reference: 'DEV-VX140-D', client_nom: 'ACME', statut: 'brouillon',
        date_creation: '2026-07-01', total_ttc: 5000, nb_options: 1, version: 1,
      }],
    })
    const refCell = screen.getByTestId('ref-cell-63')
    // Seule la ligne 1 (référence) est présente — pas de deuxième div de métadonnées.
    expect(refCell.children.length).toBe(1)
  })
})

describe('DevisList — VX82 : titre d’onglet dédié', () => {
  const originalTitle = document.title
  afterEach(() => { document.title = originalTitle })

  it('monter DevisList met à jour document.title', () => {
    document.title = 'TAQINOR'
    renderList({ loading: false, devis: [] })
    expect(document.title).toBe('Devis')
  })
})

describe('DevisList — PUB53 : lien retour Devis → annonce Meta d\'origine', () => {
  const withMetaLead = () => ([{
    id: 80, reference: 'DEV-PUB53-A', client_nom: 'ACME', statut: 'brouillon',
    date_creation: '2026-07-01', total_ttc: 5000, nb_options: 1, version: 1,
    lead: 9, lead_nom: 'Karim B.', lead_meta_ad_id: '120210000000001',
  }])

  it('affiche le badge « Vient de la pub » + lien vers /publicite/ad/:id pour un rôle admin/responsable', () => {
    renderList({ loading: false, devis: withMetaLead(), role: 'admin' })
    const row = screen.getByText('DEV-PUB53-A').closest('tr')
    const link = within(row).getByRole('link', { name: /Vient de la pub/ })
    expect(link).toHaveAttribute('href', '/publicite/ad/120210000000001')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('masque le badge quand le lead lié n\'a pas de meta_ad_id', () => {
    renderList({
      loading: false,
      role: 'admin',
      devis: [{
        id: 81, reference: 'DEV-PUB53-B', client_nom: 'ACME', statut: 'brouillon',
        date_creation: '2026-07-01', total_ttc: 5000, nb_options: 1, version: 1,
        lead: 10, lead_nom: 'Sans Pub',
      }],
    })
    const row = screen.getByText('DEV-PUB53-B').closest('tr')
    expect(within(row).queryByRole('link', { name: /Vient de la pub/ })).toBeNull()
    // Le badge « ↗ Lead » historique reste, lui, inchangé.
    expect(within(row).getByRole('button', { name: /Sans Pub/ })).toBeVisible()
  })

  it('masque le badge pour un rôle qui ne voit pas /publicite (ex. commercial)', () => {
    renderList({ loading: false, devis: withMetaLead(), role: 'commercial' })
    const row = screen.getByText('DEV-PUB53-A').closest('tr')
    expect(within(row).queryByRole('link', { name: /Vient de la pub/ })).toBeNull()
    // Le lien retour vers le lead, lui, reste visible (gate distinct).
    expect(within(row).getByRole('button', { name: /Karim B\./ })).toBeVisible()
  })
})

/* ============================================================================
   ARC49-FIX — LA LISTE DES DEVIS SUR TÉLÉPHONE
   Même bug que /ventes/factures : DevisList passe `renderRow`, donc le moteur
   `ui/datatable` n'émettait aucune carte mobile ET masquait sa table sous
   768 px (`hidden dt-desktop:block` inconditionnel) — écran blanc. L'invariant
   générique vit dans src/ui/datatable/DataTable.test.jsx (§ ARC49-FIX).
   ========================================================================== */
describe('DevisList — ARC49-FIX : la liste reste visible sur téléphone (< 768 px)', () => {
  it('les lignes de devis restent peintes sous 768 px', () => {
    const { container } = renderList({
      loading: false,
      devis: [{
        id: 1, reference: 'DEV-2026-07-0001', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 12000, nb_options: 1, version: 1,
      }],
    })
    const conteneurTable = container.querySelector('[data-dt-table]')
    expect(conteneurTable).toBeTruthy()
    // `renderRow` ⇒ aucune carte mobile émise par le moteur.
    expect(container.querySelector('[data-dt-cards]')).toBeNull()
    // La table est donc le SEUL rendu des lignes : elle ne doit pas être masquée
    // sous 768 px, sinon l'écran est littéralement vide sur téléphone.
    expect(conteneurTable.className.split(/\s+/)).not.toContain('hidden')
    expect(within(conteneurTable).getByText('DEV-2026-07-0001')).toBeInTheDocument()
    expect(conteneurTable.querySelector('table').className).toContain('data-table')
  })
})


/* WIR225 — Le panneau de comparaison promettait de comparer des variantes mais
   se contentait de `versionChain`, une chaîne reconstruite LOCALEMENT à partir
   des devis DÉJÀ CHARGÉS dans la page : une variante hors page (pagination,
   filtre, recherche) en disparaissait purement et simplement, et
   `getVariantes` — qui renvoie le groupe COMPLET — n'avait aucun appelant. */
describe('DevisList — WIR225 : comparaison des variantes servie par le serveur', () => {
  // La RACINE d'un groupe : `version: 1`, aucun parent, aucun remplacant — les
  // trois champs « cote enfant » sont donc vides. Seul `a_variantes` (serveur,
  // annotation Exists) dit qu'un groupe existe ; sans lui l'entree « Voir les
  // versions » disparaissait au premier rechargement (WIR225).
  const SOURCE = {
    id: 20, reference: 'DEV-VAR', client_nom: 'ACME', statut: 'brouillon',
    date_creation: '2026-07-01', total_ttc: 4000, nb_options: 1, version: 1,
    a_variantes: true,
  }
  // 3 variantes créées + le devis source = 4 lignes aux totaux DISTINCTS.
  const GROUPE = [
    { id: 20, reference: 'DEV-VAR', version: 1, total_ht: '3333.33', total_ttc: '4000.00' },
    { id: 21, reference: 'DEV-VAR-A', version: 2, total_ht: '2666.67', total_ttc: '3200.00' },
    { id: 22, reference: 'DEV-VAR-B', version: 3, total_ht: '4000.00', total_ttc: '4800.00' },
    // Variante ABSENTE de la page courante : invisible avant WIR225.
    { id: 23, reference: 'DEV-VAR-C', version: 4, total_ht: '5000.00', total_ttc: '6000.00' },
  ]

  it('ouvre le panneau, interroge le serveur et rend les 4 colonnes', async () => {
    const user = userEvent.setup()
    ventesApi.getVariantes.mockResolvedValueOnce({ data: GROUPE })
    renderList({ loading: false, devis: [SOURCE] })
    const row = screen.getByText('DEV-VAR').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Voir les versions/ }))

    await waitFor(() => expect(ventesApi.getVariantes).toHaveBeenCalledWith(20))
    const table = await screen.findByRole('table', { name: /Comparaison des variantes/ })
    for (const entete of ['Référence', 'Libellé', 'Total HT', 'Total TTC']) {
      expect(within(table).getByText(entete)).toBeInTheDocument()
    }
    // Les 4 entrées du groupe, y compris celle absente de la page.
    for (const ref of ['DEV-VAR', 'DEV-VAR-A', 'DEV-VAR-B', 'DEV-VAR-C']) {
      expect(within(table).getByText(ref)).toBeInTheDocument()
    }
    // Totaux DISTINCTS (aucun chiffre inventé : ceux du serveur, formatés).
    // Comparaison INSENSIBLE aux espaces : `formatMAD` emet des espaces
    // insecables que le normaliseur de testing-library ne rend pas
    // identiques a ceux d'une chaine litterale.
    const sansEspaces = (v) => String(v).replace(/\s/g, '')
    const montantsRendus = Array.from(table.querySelectorAll('td'))
      .map((td) => sansEspaces(td.textContent))
    for (const ttc of [4000, 3200, 4800, 6000]) {
      expect(montantsRendus).toContain(sansEspaces(formatMAD(ttc)))
    }
    // La source est REPÉRÉE.
    expect(within(table).getByText('(source)')).toBeInTheDocument()
    expect(table.querySelectorAll('tr[data-source="true"]')).toHaveLength(1)
  })

  it('groupe vide : état propre, aucune ligne inventée', async () => {
    // `a_variantes` etait vrai au chargement de la page, mais le groupe a
    // disparu entre-temps (variantes desactivees) : le serveur rend [] et
    // l'ecran doit le DIRE, jamais inventer une ligne.
    const user = userEvent.setup()
    ventesApi.getVariantes.mockResolvedValueOnce({ data: [] })
    renderList({ loading: false, devis: [SOURCE] })
    const row = screen.getByText('DEV-VAR').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Voir les versions/ }))
    expect(await screen.findByText(/aucun groupe de variantes/))
      .toBeInTheDocument()
    expect(screen.queryByRole('table', { name: /Comparaison des variantes/ })).toBeNull()
  })

  it('un devis SANS groupe n’expose aucune entree « Voir les versions »', async () => {
    renderList({
      loading: false,
      devis: [{ ...SOURCE, id: 25, reference: 'DEV-SEUL', a_variantes: false }],
    })
    const row = await screen.findByText('DEV-SEUL')
    expect(within(row.closest('tr')).queryByRole('button', { name: /Voir les versions/ }))
      .toBeNull()
  })

  it('le deep-link ?variantes= charge le groupe au montage', async () => {
    ventesApi.getVariantes.mockResolvedValueOnce({ data: GROUPE })
    renderList({ loading: false, devis: [SOURCE] }, ['/ventes/devis?variantes=20'])
    await waitFor(() => expect(ventesApi.getVariantes).toHaveBeenCalledWith(20))
    expect(await screen.findByRole('table', { name: /Comparaison des variantes/ }))
      .toBeInTheDocument()
  })
})


/* WIR274 — `noterDevis` existait des deux cotes mais n'etait appele QUE par
   l'auto-note de relance WhatsApp (VX222) : aucun composeur ne permettait
   d'ecrire une note a la main sur un devis. Le fil est RECHARGE DU SERVEUR
   apres l'envoi — jamais un ajout optimiste local. */
describe('DevisList — WIR274 : composeur de note manuelle', () => {
  // Les espions du mock partage VIVENT pour tout le fichier : sans remise a
  // zero, `noterDevis` garde les appels du test precedent et l'assertion
  // « aucun appel serveur » du test suivant est fausse (fuite de mock, pas un
  // vrai rouge — il passe en isolation).
  beforeEach(() => {
    ventesApi.noterDevis.mockClear()
    ventesApi.historiqueDevis.mockClear()
  })

  const DEVIS = [{
    id: 30, reference: 'DEV-NOTE', client_nom: 'ACME', statut: 'brouillon',
    date_creation: '2026-07-01', total_ttc: 1000, nb_options: 1, version: 1,
  }]

  const ouvrirHistorique = async (user) => {
    const row = screen.getByText('DEV-NOTE').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Historique des modifications/ }))
  }

  it('publie la note puis RECHARGE le fil depuis le serveur', async () => {
    const user = userEvent.setup()
    ventesApi.historiqueDevis
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({
        data: [{
          id: 9, body: 'Client rappelle lundi.', user_nom: 'Reda',
          created_at: '2026-08-26T10:00:00Z',
        }],
      })
    renderList({ loading: false, devis: DEVIS })
    await ouvrirHistorique(user)
    await waitFor(() => expect(ventesApi.historiqueDevis).toHaveBeenCalledWith(30))

    const zone = await screen.findByLabelText(/Ajouter une note/)
    await user.type(zone, 'Client rappelle lundi.')
    await user.click(screen.getByRole('button', { name: 'Ajouter la note' }))

    await waitFor(() => expect(ventesApi.noterDevis)
      .toHaveBeenCalledWith(30, 'Client rappelle lundi.'))
    // Second appel = rechargement serveur, et la note apparait telle qu'il la rend.
    await waitFor(() => expect(ventesApi.historiqueDevis).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Client rappelle lundi.')).toBeInTheDocument()
  })

  it('le bouton reste ferme sur une note vide (aucun appel serveur)', async () => {
    const user = userEvent.setup()
    ventesApi.historiqueDevis.mockResolvedValue({ data: [] })
    renderList({ loading: false, devis: DEVIS })
    await ouvrirHistorique(user)
    const bouton = await screen.findByRole('button', { name: 'Ajouter la note' })
    expect(bouton).toBeDisabled()
    const zone = screen.getByLabelText(/Ajouter une note/)
    await user.type(zone, '   ')
    expect(screen.getByRole('button', { name: 'Ajouter la note' })).toBeDisabled()
    expect(ventesApi.noterDevis).not.toHaveBeenCalled()
  })

  it('un palier « normal » ne voit AUCUN composeur', async () => {
    const user = userEvent.setup()
    ventesApi.historiqueDevis.mockResolvedValue({ data: [] })
    renderList({ loading: false, devis: DEVIS, role: 'normal', role_nom: 'Commercial' })
    await ouvrirHistorique(user)
    await waitFor(() => expect(ventesApi.historiqueDevis).toHaveBeenCalledWith(30))
    expect(screen.queryByLabelText(/Ajouter une note/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ajouter la note' })).toBeNull()
  })
})


// NTI18N12 — calendrier hégirien EN PLUS de la date grégorienne (jamais en
// remplacement, jamais stocké), uniquement quand locale=ar ET la préférence
// utilisateur `calendrier_hegirien` est active. Rendu isolé (I18nProvider +
// un store minimal portant `auth.user`, que `makeStore`/`renderList`
// ci-dessus ne portent pas) — ni l'un ni l'autre n'est modifié.
describe('DevisList — calendrier hégirien (NTI18N12)', () => {
  // Midi UTC (pas minuit) : le jour calendaire ISO reste 2026-03-15 quel que
  // soit le fuseau de la machine qui exécute ce test.
  const DEVIS_HEGIRIEN = [{
    id: 1, reference: 'DEV-2026-03-0001', client_nom: 'ACME', statut: 'envoye',
    date_creation: '2026-03-15T12:00:00Z', total_ttc: 12000, nb_options: 1, version: 1,
  }]

  function renderWithLocale(locale, calendrierHegirien) {
    try { window.localStorage.setItem('taqinor.locale', locale) } catch { /* noop */ }
    const store = configureStore({
      reducer: {
        ventes: (state = { devis: DEVIS_HEGIRIEN, loading: false, error: null }) => state,
        auth: (state = {
          role: 'admin', role_nom: 'Directeur', permissions: [],
          user: { calendrier_hegirien: calendrierHegirien },
        }) => state,
      },
    })
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/ventes/devis']}>
          <I18nProvider>
            <ThemeProvider>
              <DevisList />
            </ThemeProvider>
          </I18nProvider>
        </MemoryRouter>
      </Provider>,
    )
  }

  afterEach(() => {
    try { window.localStorage.removeItem('taqinor.locale') } catch { /* noop */ }
  })

  it('affiche la date hégirienne EN PLUS de la grégorienne quand locale=ar ET la préférence est active', () => {
    renderWithLocale('ar', true)
    // Valeur RÉELLE calculée par le calendrier umalqura d'Intl (même moteur
    // qu'en production) — voir lib/hijriDate.test.mjs pour la preuve isolée.
    expect(screen.getByText('26 Ramadan 1447 (2026-03-15)')).toBeInTheDocument()
  })

  it("n'affiche PAS l'hégirien si la préférence est désactivée (même en arabe)", () => {
    renderWithLocale('ar', false)
    expect(screen.queryByText(/Ramadan/)).not.toBeInTheDocument()
  })

  it("n'affiche PAS l'hégirien en français même si la préférence est active", () => {
    renderWithLocale('fr', true)
    expect(screen.queryByText(/Ramadan/)).not.toBeInTheDocument()
  })
})

// QJR532 (D-QJR5-1) — un devis ENVOYÉ s'ouvre en Édition complète depuis la
// liste et le Kanban ; un accepté dit pourquoi il est figé. Les droits viennent
// du SERVEUR (`modifiable`, exemples COMMITTÉS du contrat devis_modifiabilite).
describe("DevisList — QJR532 : « Éditer » d'un envoyé (liste + Kanban)", () => {
  function Sonde() {
    const l = useLocation()
    return <div data-testid="sonde">{l.pathname}{l.search}</div>
  }
  function ligne(variante, extra = {}) {
    return {
      ...exempleContrat('ventes', 'devis_modifiabilite', variante),
      client_nom: 'ACME', date_creation: '2026-07-01', total_ttc: 20000,
      nb_options: 1, version: 1, ...extra,
    }
  }
  function rendre(devis) {
    return render(
      <Provider store={makeStore({ devis })}>
        <MemoryRouter initialEntries={['/ventes/devis']}>
          <ThemeProvider><DevisList /><Sonde /></ThemeProvider>
        </MemoryRouter>
      </Provider>,
    )
  }

  it('envoyé : « Éditer » actif et navigue vers ?edit=<id>', async () => {
    const user = userEvent.setup()
    rendre([ligne('exemple_envoye')])
    const row = screen.getByText('DEV-202609-0012').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    const item = screen.getByRole('menuitem', { name: /Éditer/ })
    expect(item).not.toHaveAttribute('aria-disabled', 'true')
    await user.click(item)
    expect(screen.getByTestId('sonde').textContent).toBe('/ventes/devis/nouveau?edit=413')
  })

  it('accepté : « Éditer » désactivé', async () => {
    const user = userEvent.setup()
    rendre([ligne('exemple_accepte')])
    const row = screen.getByText('DEV-202609-0013').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    expect(screen.getByRole('menuitem', { name: /Éditer/ })).toHaveAttribute('aria-disabled', 'true')
  })

  it('Kanban : carte envoyé → navigation ; carte acceptée → toast de la raison, pas de navigation', async () => {
    const user = userEvent.setup()
    const errSpy = vi.spyOn(toast, 'error')
    rendre([ligne('exemple_envoye'), ligne('exemple_accepte')])
    await user.click(screen.getByRole('button', { name: /Board/ }))
    await user.click(screen.getByText('DEV-202609-0013').closest('button'))
    expect(errSpy).toHaveBeenCalledWith('Devis accepté : révisez-le')
    expect(screen.getByTestId('sonde').textContent).toBe('/ventes/devis')
    await user.click(screen.getByText('DEV-202609-0012').closest('button'))
    expect(screen.getByTestId('sonde').textContent).toBe('/ventes/devis/nouveau?edit=413')
  })
})

// QJR624 (D-QJR5-10) — l'« acompte personnalisé » du dialogue PDF n'est plus
// une option de rendu : il est écrit dans Devis.echeancier (PATCH) AVANT le
// rendu, pour que facture d'acompte et PDF lisent la même valeur.
describe('DevisList — QJR624 : acompte personnalisé → échéancier du devis', () => {
  it('acompte 20000 → PATCH {echeancier} avant le rendu', async () => {
    // CIQ225 — sans échéancier propre, le point de départ est l'échéancier
    // EFFECTIF de la société (`payment_terms_effectifs`), servi par le profil.
    vi.spyOn(parametresApi, 'getProfile').mockResolvedValue({ data: { payment_terms_effectifs: {
      residentiel: [
        { jalon: 'acompte', libelle: 'Acompte', pct: 30 },
        { jalon: 'materiel', libelle: 'Livraison du matériel', pct: 60 },
        { jalon: 'solde', libelle: 'Solde', pct: 10 },
      ],
    } } })
    renderList({
      loading: false,
      devis: [{
        id: 98, reference: 'DEV-ACPT-624', client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 100000, nb_options: 1, version: 1,
        mode_installation: 'residentiel', echeancier: [],
      }],
    })
    const row = screen.getByText('DEV-ACPT-624').closest('tr')
    fireEvent.click(within(row).getByTitle('Générer le PDF (choix du format)'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Devis Final/ }))
    fireEvent.click(within(dialog).getByRole('radio', { name: /Acompte personnalisé/ }))
    fireEvent.change(within(dialog).getByLabelText('Montant acompte (MAD)'),
      { target: { value: '20000' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /Générer/ }))
    await waitFor(() => expect(ventesApi.patchDevis).toHaveBeenCalled())
    const [id, corps] = ventesApi.patchDevis.mock.calls.at(-1)
    expect(id).toBe(98)
    expect(corps.echeancier[0]).toMatchObject(
      { type: 'acompte', unite: 'montant', pct_or_montant: 20000 })
    expect(corps.echeancier.map(t => t.pct_or_montant)).toEqual([20000, 70, 10])
  })
})

// QJR639 (D-QJR5-2) — un devis ACCEPTÉ ne se supprime pas (le serveur répond
// 409) : « Supprimer » n'est pas proposé, même à un admin ; un brouillon garde
// l'action.
describe('DevisList — QJR639 : pas de « Supprimer » sur un accepté', () => {
  async function menuDe(reference) {
    const user = userEvent.setup()
    const row = screen.getByText(reference).closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
  }
  const base = {
    client_nom: 'ACME', date_creation: '2026-07-01', total_ttc: 1000,
    nb_options: 1, version: 1, is_active: true,
  }

  it('accepté vu par un admin : aucune entrée « Supprimer »', async () => {
    renderList({ role: 'admin', devis: [{ ...base, id: 71, reference: 'DEV-ACC-639', statut: 'accepte' }] })
    await menuDe('DEV-ACC-639')
    expect(screen.queryByRole('menuitem', { name: /Supprimer/ })).toBeNull()
  })

  it('brouillon vu par un admin : « Supprimer » reste proposé', async () => {
    renderList({ role: 'admin', devis: [{ ...base, id: 72, reference: 'DEV-BRO-639', statut: 'brouillon' }] })
    await menuDe('DEV-BRO-639')
    expect(screen.getByRole('menuitem', { name: /Supprimer/ })).toBeInTheDocument()
  })

  // QJR661 (décision fondateur 01/10 — archivage seul) : seul un brouillon se
  // supprime ; envoyé / refusé / expiré → le serveur répond 409, l'entrée
  // n'est donc pas proposée.
  for (const [statut, id] of [['envoye', 73], ['refuse', 74], ['expire', 75]]) {
    it(`${statut} vu par un admin : aucune entrée « Supprimer »`, async () => {
      const reference = `DEV-${statut.toUpperCase()}-661`
      renderList({ role: 'admin', devis: [{ ...base, id, reference, statut }] })
      await menuDe(reference)
      expect(screen.queryByRole('menuitem', { name: /Supprimer/ })).toBeNull()
    })
  }

  // Passe-outre du directeur (03/12/2026) — le Directeur (rôle fin portant
  // `passe_outre_directeur`) se voit offrir « Supprimer » à tout statut sur la
  // version en vigueur ; le serveur décide.
  for (const [statut, id] of [['accepte', 76], ['envoye', 77], ['expire', 78]]) {
    it(`${statut} vu par le Directeur : « Supprimer » est proposé`, async () => {
      const reference = `DEV-${statut.toUpperCase()}-PO`
      renderList({ role: 'admin', permissions: ['passe_outre_directeur'],
                   devis: [{ ...base, id, reference, statut }] })
      await menuDe(reference)
      expect(screen.getByRole('menuitem', { name: /Supprimer/ })).toBeInTheDocument()
    })
  }
})

// QJR659 (décision fondateur 01/10) — partager le PDF depuis la liste vaut
// ENVOI quand la feuille de partage native se RÉSOUT ; ni sur AbortError
// (annulation), ni sur le repli téléchargement. Le marquage passe par
// l'action serveur pdf-partage (garde T17 + mark_devis_sent).
describe('DevisList — QJR659 : partager le PDF vaut envoi', () => {
  const base = {
    client_nom: 'ACME', date_creation: '2026-07-01', total_ttc: 1000,
    nb_options: 1, version: 1, is_active: true, statut: 'brouillon',
    fichier_pdf: '/media/devis/x.pdf',
  }
  let canShareAvant, shareAvant
  beforeEach(() => {
    canShareAvant = navigator.canShare
    shareAvant = navigator.share
    URL.createObjectURL = vi.fn(() => 'blob:mock-url')
    URL.revokeObjectURL = vi.fn()
    ventesApi.partagePdfDevis.mockClear()
  })
  afterEach(() => {
    navigator.canShare = canShareAvant
    navigator.share = shareAvant
  })

  async function partager(reference) {
    const user = userEvent.setup()
    const row = screen.getByText(reference).closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    await user.click(screen.getByRole('menuitem', { name: /Partager le PDF/ }))
  }

  it('feuille de partage résolue : le devis est marqué envoyé (pdf-partage)', async () => {
    navigator.canShare = vi.fn(() => true)
    navigator.share = vi.fn(() => Promise.resolve())
    renderList({ role: 'admin', devis: [{ ...base, id: 81, reference: 'DEV-PART-1' }] })
    await partager('DEV-PART-1')
    await waitFor(() => { expect(navigator.share).toHaveBeenCalled() })
    await waitFor(() => { expect(ventesApi.partagePdfDevis).toHaveBeenCalledWith(81) })
    expect(ventesApi.pdfAPartagerDevis).toHaveBeenCalledWith(81)
  })

  it('AbortError (annulation) : aucun marquage', async () => {
    navigator.canShare = vi.fn(() => true)
    const abort = Object.assign(new Error('annulé'), { name: 'AbortError' })
    navigator.share = vi.fn(() => Promise.reject(abort))
    renderList({ role: 'admin', devis: [{ ...base, id: 82, reference: 'DEV-PART-2' }] })
    await partager('DEV-PART-2')
    await waitFor(() => { expect(navigator.share).toHaveBeenCalled() })
    await new Promise(r => setTimeout(r, 50))
    expect(ventesApi.partagePdfDevis).not.toHaveBeenCalled()
  })

  it('repli téléchargement (pas de partage natif) : aucun marquage', async () => {
    navigator.canShare = undefined
    navigator.share = undefined
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderList({ role: 'admin', devis: [{ ...base, id: 83, reference: 'DEV-PART-3' }] })
    await partager('DEV-PART-3')
    await waitFor(() => { expect(ventesApi.pdfAPartagerDevis).toHaveBeenCalledWith(83) })
    await new Promise(r => setTimeout(r, 50))
    expect(ventesApi.partagePdfDevis).not.toHaveBeenCalled()
    clickSpy.mockRestore()
  })
})

// CIQ324 — l'acceptation saisie dans l'ERP : trois champs FACULTATIFS d'identité
// d'entreprise pour un devis commercial / industriel (contrat partagé
// `acceptation_entreprise.json`, `exemple_erp`) ; résidentiel inchangé.
describe('DevisList — CIQ324 : acceptation C&I (identité d\'entreprise)', () => {
  const ERP = exempleContrat('ventes', 'acceptation_entreprise', 'exemple_erp').corps

  function ouvrirAcceptation(mode, id) {
    renderList({
      loading: false,
      permissions: ['ventes_valider'],
      devis: [{
        id, reference: `DEV-CIQ324-${id}`, client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 5000, nb_options: 1, version: 1,
        mode_installation: mode,
      }],
    })
    const row = screen.getByText(`DEV-CIQ324-${id}`).closest('tr')
    fireEvent.click(within(row).getByRole('button', { name: /Accepter/ }))
  }

  it('industriel : trois champs, corps avec le bloc `entreprise` du contrat', async () => {
    const user = userEvent.setup()
    ventesApi.accepterDevis.mockClear()
    ouvrirAcceptation('industriel', 3241)
    await user.type(await screen.findByLabelText('Nom de la personne qui accepte'), ERP.nom)
    await user.type(screen.getByLabelText('Raison sociale'), ERP.entreprise.raison_sociale)
    await user.type(screen.getByLabelText('Qualité du signataire'), 'Directeur général')
    await user.type(screen.getByLabelText('ICE'), '000000000000000')
    await user.click(screen.getByRole('button', { name: /Confirmer l'acceptation/ }))
    await waitFor(() => expect(ventesApi.accepterDevis).toHaveBeenCalledTimes(1))
    const [id, corps] = ventesApi.accepterDevis.mock.calls[0]
    expect(id).toBe(3241)
    expect(corps.entreprise).toEqual({
      raison_sociale: ERP.entreprise.raison_sociale,
      signataire_qualite: 'Directeur général',
      ice: '000000000000000',
    })
    expect(Object.keys(corps.entreprise).sort()).toEqual(Object.keys(ERP.entreprise).sort())
    expect(corps.nom).toBe(ERP.nom)
  })

  it('commercial : les trois champs sont facultatifs (corps avec valeurs vides)', async () => {
    const user = userEvent.setup()
    ventesApi.accepterDevis.mockClear()
    ouvrirAcceptation('commercial', 3242)
    await user.click(await screen.findByRole('button', { name: /Confirmer l'acceptation/ }))
    await waitFor(() => expect(ventesApi.accepterDevis).toHaveBeenCalledTimes(1))
    expect(ventesApi.accepterDevis.mock.calls[0][1].entreprise)
      .toEqual({ raison_sociale: '', signataire_qualite: '', ice: '' })
  })

  it('résidentiel : aucun champ d\'entreprise, corps d\'aujourd\'hui', async () => {
    const user = userEvent.setup()
    ventesApi.accepterDevis.mockClear()
    ouvrirAcceptation('residentiel', 3243)
    await screen.findByLabelText('Nom de la personne qui accepte')
    expect(screen.queryByTestId('identite-entreprise')).toBeNull()
    await user.click(screen.getByRole('button', { name: /Confirmer l'acceptation/ }))
    await waitFor(() => expect(ventesApi.accepterDevis).toHaveBeenCalledTimes(1))
    expect(Object.keys(ventesApi.accepterDevis.mock.calls[0][1]).sort())
      .toEqual(['date', 'nom', 'option'])
  })
})

// T4-U1-014 — deux options : aucune présélection, sauf l'option que le DEVIS recommande (etude_params.recommended_option),
// dite « recommandée par le devis » ; sans recommandation, « Confirmer » attend un choix.
describe('DevisList — acceptation à deux options (T4-U1-014)', () => {
  function ouvrir(id, etude, servi = {}) {
    renderList({
      loading: false,
      permissions: ['ventes_valider'],
      devis: [{
        ...servi, id, reference: `DEV-U1014-${id}`, client_nom: 'ACME', statut: 'envoye',
        date_creation: '2026-07-01', total_ttc: 5000, nb_options: 2, version: 1,
        mode_installation: 'residentiel', etude_params: etude,
      }],
    })
    fireEvent.click(within(screen.getByText(`DEV-U1014-${id}`).closest('tr')).getByRole('button', { name: /Accepter/ }))
  }

  it('sans recommandation : rien de coché, « Confirmer » désactivé jusqu’au choix', async () => {
    const user = userEvent.setup()
    ventesApi.accepterDevis.mockClear()
    ouvrir(14001, {})
    const confirmer = await screen.findByRole('button', { name: /Confirmer l'acceptation/ })
    expect(screen.getByRole('radio', { name: /Sans batterie/ })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: /Avec batterie/ })).not.toBeChecked()
    expect(confirmer).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: /Avec batterie/ }))
    expect(confirmer).not.toBeDisabled()
    await user.click(confirmer)
    await waitFor(() => expect(ventesApi.accepterDevis).toHaveBeenCalledTimes(1))
    expect(ventesApi.accepterDevis.mock.calls[0][1].option).toBe('avec_batterie')
  })

  it('le devis recommande « Avec batterie » : elle est cochée et dite « recommandée par le devis »', async () => {
    ouvrir(14002, { recommended_option: 'Avec batterie' })
    const avec = await screen.findByRole('radio', { name: /Avec batterie/ })
    expect(avec).toBeChecked()
    expect(screen.getByRole('radio', { name: /Sans batterie/ })).not.toBeChecked()
    expect(screen.getByTestId('accept-option-recommandee')).toHaveTextContent('recommandée par le devis')
    expect(screen.getByRole('button', { name: /Confirmer l'acceptation/ })).not.toBeDisabled()
  })

  it('MAJEUR1j — devis resté sur « Auto » : l’option recommandée SERVIE (celle du document) est cochée', async () => {
    ouvrir(14003, {}, { option_recommandee: 'Avec batterie', etude_resume: { recommended_option: null } })
    expect(await screen.findByRole('radio', { name: /Avec batterie/ })).toBeChecked()
    expect(screen.getByTestId('accept-option-recommandee')).toHaveTextContent('recommandée par le devis')
  })
})

// VNT79 — la ligne lit `d.vente` (VNT68, exemples COMMITTÉS de vente_etat.json) :
// une puce de résumé ouvre la sous-ligne PanneauVente, UN bouton « Facturer… »
// suivant `vente.peut`, jamais sur une version remplacée, plus aucune
// comparaison de compteurs ; « Réviser » lit `revision_possible`.
describe('DevisList — VNT79 : puce de vente, sous-ligne, bouton unique « Facturer… »', () => {
  const accepte = (variante, extra = {}) => {
    const ex = exempleContrat('ventes', 'vente_etat', variante)
    return {
      id: ex.id, reference: ex.reference, client_nom: 'ACME', statut: 'accepte',
      date_creation: '2026-10-10', total_ttc: 49000, nb_options: 1, version: 2,
      is_active: ex.vente.est_tete, revision_possible: true, vente: ex.vente, ...extra,
    }
  }

  it('acompte en brouillon : la puce ouvre la sous-ligne (BROUILLON-117) ; aucun bouton de tranche', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: [accepte('exemple_acompte_brouillon')] })
    const row = screen.getByText('DEV-202610-0021').closest('tr')
    expect(within(row).queryByRole('button', { name: /Générer facture|Facturer par tranches|facture complète/ })).toBeNull()
    expect(within(row).queryByRole('button', { name: 'Facturer…' })).toBeNull()
    await user.click(within(row).getByRole('button', { name: /Vente de DEV-202610-0021/ }))
    const panneau = await screen.findByTestId('panneau-vente')
    expect(within(panneau).getByText('BROUILLON-117')).toBeInTheDocument()
    expect(within(panneau).queryByRole('button', { name: /Facturer/ })).toBeNull()
  })

  // ACAL1241 (D-ADEV-7) — la puce dit le RESTE À PAYER servi (prix − payé,
  // `vente.reste_a_payer_ttc`, le même que la fiche) ; l'acompte en brouillon
  // est « prévu » à part ; jamais le reste à facturer (prix − émis − brouillons).
  it('brouillon d\'acompte ⇒ reste à payer et prévu à part (ACAL1241)', () => {
    const d = accepte('exemple_acompte_brouillon')
    renderList({ loading: false, devis: [d] })
    const puce = within(screen.getByText('DEV-202610-0021').closest('tr'))
      .getByRole('button', { name: /Vente de DEV-202610-0021/ })
    const texte = puce.textContent.replace(/\s/g, ' ')
    const norm = (s) => s.replace(/\s/g, ' ')
    expect(texte).toContain(norm(`Reste à payer ${formatMAD(d.vente.reste_a_payer_ttc)}`))
    expect(texte).toContain(norm(`Prévu (brouillon) ${formatMAD(d.vente.brouillons_ttc)}`))
    expect(texte).not.toContain('Reste à facturer')
    expect(texte).not.toContain(norm(formatMAD(d.vente.reste_a_facturer_ttc)))
    expect(puce.getAttribute('aria-label')).toContain(`reste à payer ${formatMAD(d.vente.reste_a_payer_ttc)}`)
  })

  // ACAL1241 — les chiffres de la ligne du plan : 52 400 TTC accepté, acompte
  // en brouillon de 15 720, rien payé ⇒ « Reste à payer 52 400 », jamais 36 680.
  it('52 400 accepté, brouillon 15 720, rien payé ⇒ « Reste à payer 52 400 », jamais 36 680 (ACAL1241)', () => {
    const base = accepte('exemple_acompte_brouillon')
    const d = { ...base, total_ttc: 52400, vente: { ...base.vente, prix_convenu_ttc: '52400.00', paye_ttc: '0.00',
      reste_a_payer_ttc: '52400.00', reste_a_facturer_ttc: '36680.00', brouillons_ttc: '15720.00' } }
    renderList({ loading: false, devis: [d] })
    const texte = within(screen.getByText('DEV-202610-0021').closest('tr'))
      .getByRole('button', { name: /Vente de DEV-202610-0021/ }).textContent.replace(/\s/g, ' ')
    expect(texte).toMatch(/Reste à payer 52 400,00 MAD/)
    expect(texte).toMatch(/Prévu \(brouillon\) 15 720,00 MAD/)
    expect(texte).not.toMatch(/36 680/)
  })

  it('vente neuve : UN bouton « Facturer… » qui ouvre « Facturer la vente »', async () => {
    vi.spyOn(ventesApi, 'apercuFacturerVente').mockResolvedValue({
      data: documentContrat('ventes', 'devis_facturer').apercu_get.reponse_200,
    })
    const user = userEvent.setup()
    renderList({ loading: false, devis: [accepte('exemple')] })
    const row = screen.getByText('DEV-202610-0021').closest('tr')
    expect(within(row).getAllByRole('button', { name: /^Facturer/ })).toHaveLength(1)
    await user.click(within(row).getByRole('button', { name: 'Facturer…' }))
    await waitFor(() => expect(ventesApi.apercuFacturerVente).toHaveBeenCalledWith(502))
    // APRF8 — la facture créée relit la SEULE ligne (GET devis/<id>/), jamais la liste.
    vi.spyOn(ventesApi, 'facturerVente').mockResolvedValue({ data: documentContrat('ventes', 'devis_facturer').exemple })
    ventesApi.getDevisById.mockClear()
    const fetchAvant = fetchDevis.mock.calls.length
    await user.click(await screen.findByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(ventesApi.getDevisById).toHaveBeenCalledWith(502))
    expect(fetchDevis.mock.calls.length).toBe(fetchAvant)
  })

  it('tout facturé (9 sur 10 tranches n’est plus une chaîne) : aucun « Facturer… »', () => {
    renderList({ loading: false, devis: [accepte('exemple_tout_facture', { solde: { tranches_facturees: '9', tranches_total: '10' } })] })
    const row = screen.getByText('DEV-202610-0021').closest('tr')
    expect(within(row).queryByRole('button', { name: /Facturer|Échéancier complet/ })).toBeNull()
  })

  it('version remplacée affichée : jamais de « Facturer… »', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: [accepte('exemple_version_remplacee')] })
    await user.click(screen.getByRole('button', { name: /versions remplacées/i }))
    const row = screen.getByText('DEV-202610-0020').closest('tr')
    expect(within(row).queryByRole('button', { name: 'Facturer…' })).toBeNull()
  })

  it('« Réviser » suit `revision_possible` du serveur', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: [accepte('exemple', { revision_possible: false })] })
    const row = screen.getByText('DEV-202610-0021').closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    expect(screen.queryByRole('menuitem', { name: /Réviser/ })).toBeNull()
  })
})

// ADRG19 — chaque geste de la liste suit le code que sa route exige : le
// Viewer (`ventes_voir` seul) n'en voit aucun, le Commercial les voit tous.
describe('DevisList — ADRG19 : gestes gardés par le code de leur route', () => {
  const DEVIS_GESTES = [
    { id: 41, reference: 'DEV-ADRG-B', client_nom: 'ACME', statut: 'brouillon',
      date_creation: '2026-07-01', total_ttc: 4000, nb_options: 1, version: 1 },
    { id: 42, reference: 'DEV-ADRG-A', client_nom: 'ACME', statut: 'accepte',
      date_creation: '2026-07-01', total_ttc: 4000, nb_options: 1, version: 1 },
  ]
  const VIEWER = { role: 'normal', role_nom: 'Viewer', permissions: ['ventes_voir'] }
  const COMMERCIAL = { role: 'responsable', role_nom: 'Commercial', permissions: [
    'ventes_voir', 'ventes_creer', 'ventes_modifier', 'ventes_pdf', 'ventes_export'] }
  const MENU = [/Éditer/, /Variante$/, /Proforma/, /Envoyer par email/, /Contacter mon supérieur/]

  async function menuDe(user, reference) {
    const row = screen.getByText(reference).closest('tr')
    await user.click(within(row).getByRole('button', { name: /Plus d'actions/ }))
    return row
  }

  it('Viewer : ni export ni Nouveau devis ni geste d\'écriture', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: DEVIS_GESTES, ...VIEWER })
    expect(screen.queryByRole('button', { name: /Exporter Excel/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Nouveau devis/ })).toBeNull()
    const row = screen.getByText('DEV-ADRG-B').closest('tr')
    expect(within(row).queryByRole('button', { name: /^PDF$/ })).toBeNull()
    expect(within(row).queryByRole('button', { name: /Envoyer/ })).toBeNull()
    await menuDe(user, 'DEV-ADRG-B')
    for (const nom of MENU) expect(screen.queryByRole('menuitem', { name: nom })).toBeNull()
  })

  it('Commercial : tous les gestes présents', async () => {
    const user = userEvent.setup()
    renderList({ loading: false, devis: DEVIS_GESTES, ...COMMERCIAL })
    expect(screen.getByRole('button', { name: /Exporter Excel/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Nouveau devis/ })).toBeInTheDocument()
    const row = screen.getByText('DEV-ADRG-B').closest('tr')
    expect(within(row).getByRole('button', { name: /^PDF$/ })).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: /Envoyer/ })).toBeInTheDocument()
    await menuDe(user, 'DEV-ADRG-B')
    for (const nom of MENU) expect(await screen.findByRole('menuitem', { name: nom })).toBeInTheDocument()
  })

  it('ADRG127 — Viewer : pas de copie de lien ni de PDF de BC ; Commercial : les trois', async () => {
    // C-ADRG-VER2-204 — mutant : retirer `peutModifier` ⇒ échec.
    const ENVOYE = [{ id: 43, reference: 'DEV-ADRG-E', client_nom: 'ACME', statut: 'envoye', is_active: true,
      date_creation: '2026-07-01', total_ttc: 4000, nb_options: 1, version: 1, bon_commande_etat: { exists: true } }]
    const TROIS = [/Copier le lien de la proposition/, /Copier l.aperçu interne/, /Bon de commande \(PDF\)/]
    const user = userEvent.setup()
    const { unmount } = renderList({ loading: false, devis: ENVOYE, ...VIEWER })
    await menuDe(user, 'DEV-ADRG-E')
    await screen.findByRole('menu')
    for (const nom of TROIS) expect(screen.queryByRole('menuitem', { name: nom })).toBeNull()
    unmount()
    renderList({ loading: false, devis: ENVOYE, ...COMMERCIAL })
    await menuDe(user, 'DEV-ADRG-E')
    for (const nom of TROIS) expect(await screen.findByRole('menuitem', { name: nom })).toBeInTheDocument()
  })
})

// T4-V2-008 — deux demandes de PDF sur sept n'ont jamais rien livré (300 s puis
// 604 s) : le sondage tournait sans fin, la fenêtre fermée, aucun message. Une
// génération qui n'aboutit pas en 5 min est DITE, avec « Réessayer », et le
// sondage s'arrête.
describe('DevisList — T4-V2-008 : un PDF qui n’arrive pas est dit, avec Réessayer', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.runOnlyPendingTimers(); vi.useRealTimers() })

  it('5 min sans fichier : message persistant avec « Réessayer », plus aucun sondage', async () => {
    const { renderHook } = await import('@testing-library/react')
    const { useDevisPdf } = await import('./devisList/useDevisPdf.js')
    ventesApi.etatPdfDevis.mockImplementation(() => Promise.resolve({
      data: { devis: 7, statut: 'en_cours', fichier_pdf: null, erreur: null, date: null },
    }))
    const erreur = vi.spyOn(toast, 'error')
    const dispatch = vi.fn(() => ({ unwrap: () => Promise.resolve({ demande: 'D1' }) }))
    const { result } = renderHook(() => useDevisPdf({ dispatch, devis: [], selectedIds: [], setSelectedIds: () => {} }))
    await act(async () => { await result.current.genererUnPdf({ id: 7, reference: 'DEV-7' }) })
    await act(async () => { await vi.advanceTimersByTimeAsync(4 * 60 * 1000) })
    expect(erreur).not.toHaveBeenCalledWith(expect.stringContaining('DEV-7'), expect.anything())
    await act(async () => { await vi.advanceTimersByTimeAsync(90 * 1000) })
    expect(erreur).toHaveBeenCalledWith(
      'DEV-7 : le PDF n’est toujours pas prêt après 5 minutes — la génération n’a pas abouti.',
      expect.objectContaining({ action: expect.objectContaining({ label: 'Réessayer' }), duration: Infinity }))
    const appels = ventesApi.etatPdfDevis.mock.calls.length
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60 * 1000) })
    expect(ventesApi.etatPdfDevis.mock.calls.length).toBe(appels)
    expect(result.current.pdfSlowPoll[7]).toBe(false)
    erreur.mockRestore()
  })
})

// T4-X4-005 (S2) — sur les données de la production, l'écran chargeait TOUS les
// devis (pages de 200, ≈ 48 Mo) et ne s'ouvrait jamais. Il demande UNE page au
// serveur (filtres en paramètres), lit la synthèse SERVIE de son en-tête
// (contrat `devis_synthese.json`), et relit le devis complet seulement quand
// un geste en a besoin.
describe('DevisList — T4-X4-005 : une page à la fois, filtres et en-tête servis', () => {
  const ligne = (id, extra = {}) => ({
    id, reference: `DEV-X4-${id}`, client_nom: 'ACME', statut: 'brouillon',
    date_creation: '2026-07-01', total_ttc: 1000, total_affiche: 1000, nb_options: 1,
    version: 1, is_active: true, detail_partiel: true, a_plan_toiture: false,
    etude_resume: { recommended_option: null, gamme_nom: null, a_etude: false }, ...extra,
  })
  const synthese = exempleContrat('ventes', 'devis_synthese')
  function renderPage(ventes) {
    const store = configureStore({
      reducer: {
        ventes: (s = {
          loading: false, error: null, devisCount: null, devisSynthese: null,
          devisSyntheseEchec: false, ...ventes,
        }) => s,
        auth: (s = { role: 'admin', role_nom: 'Directeur', permissions: [] }) => s,
      },
    })
    return renderListAvecStore(store)
  }

  it('demande la page 1 de 25, versions remplacées masquées, puis le statut choisi au serveur', () => {
    fetchDevis.mockClear()
    renderPage({ devis: [ligne(1)], devisCount: 1, devisSynthese: synthese })
    expect(fetchDevis).toHaveBeenLastCalledWith({ page: 1, page_size: 25, avec_exemple: 1, actifs: 1 })
    fireEvent.click(screen.getByRole('radio', { name: 'Envoyé' }))
    expect(fetchDevis).toHaveBeenLastCalledWith(
      { page: 1, page_size: 25, avec_exemple: 1, actifs: 1, statut_effectif: 'envoye' })
  })

  it('en-tête lu dans la synthèse servie (toute la portée), pages servies par le serveur', () => {
    fetchDevis.mockClear()
    renderPage({ devis: [ligne(1), ligne(2)], devisCount: 60, devisSynthese: synthese })
    // T4-X9-015 — versions remplacées masquées : l'en-tête compte les devis en jeu.
    expect(screen.getByText(
      `${synthese.total - synthese.remplaces} devis · 1 version remplacée · 1 à relancer (validité ≤ 7 jours)`,
    )).toBeTruthy()
    expect(screen.getByText(/DEV-202611-0042/)).toBeTruthy()
    const pages = screen.getByTestId('devis-pagination')
    expect(pages.textContent).toContain('Page 1 sur 3 · 60 devis')
    fireEvent.click(within(pages).getByRole('button', { name: 'Page suivante' }))
    expect(fetchDevis).toHaveBeenLastCalledWith({ page: 2, page_size: 25, avec_exemple: 1, actifs: 1 })
  })

  it('T4-X9-015 — un seul compte de devis : l’en-tête dit le nombre de la pagination et nomme les versions remplacées', () => {
    const portee = { ...synthese, total: 596, remplaces: 12, a_relancer: [] }
    renderPage({ devis: [ligne(1), ligne(2)], devisCount: 584, devisSynthese: portee })
    expect(screen.getByText('584 devis · 12 versions remplacées')).toBeTruthy()
    expect(screen.queryByText(/^596 devis/)).toBeNull()
    expect(screen.getByTestId('devis-pagination').textContent).toContain('Page 1 sur 24 · 584 devis')
    fireEvent.click(screen.getByRole('button', { name: 'Voir les versions remplacées (12)' }))
    expect(screen.getByText('596 devis dont 12 versions remplacées')).toBeTruthy()
  })

  it('T4-X9-015 — filtre posé : l’en-tête dit qu’il compte l’ensemble des devis, pas la page filtrée', () => {
    const portee = { ...synthese, total: 596, remplaces: 12, a_relancer: [] }
    renderPage({ devis: [ligne(1)], devisCount: 40, devisSynthese: portee })
    fireEvent.click(screen.getByRole('radio', { name: 'Envoyé' }))
    expect(screen.getByText('584 devis · 12 versions remplacées, sur l’ensemble de vos devis')).toBeTruthy()
  })

  it('synthèse en échec : cartes masquées (jamais les totaux d’une seule page), page gardée, Réessayer', () => {
    renderPage({ devis: [ligne(1)], devisCount: 1, devisSyntheseEchec: true })
    expect(screen.getByText('DEV-X4-1')).toBeVisible()
    const avis = screen.getByTestId('devis-synthese-echec')
    expect(avis.textContent).toContain('Les totaux par statut n’ont pas pu être calculés')
    fetchDevis.mockClear()
    fireEvent.click(within(avis).getByRole('button', { name: 'Réessayer' }))
    expect(fetchDevis).toHaveBeenLastCalledWith({ page: 1, page_size: 25, avec_exemple: 1, actifs: 1 })
  })

  it('lot 42 : totaux périmés servis tout de suite, l’écran dit combien de devis attendent leur recalcul', () => {
    renderPage({ devis: [ligne(1)], devisCount: 1, devisSynthese: synthese })
    expect(screen.queryByTestId('devis-synthese-en-attente')).toBeNull()
    cleanup()
    renderPage({ devis: [ligne(1)], devisCount: 1,
      devisSynthese: { ...synthese, totaux_a_jour: false, totaux_en_attente: 200 } })
    expect(screen.queryByTestId('devis-synthese-calcul')).toBeNull()
    expect(screen.getByTestId('devis-synthese-en-attente').textContent).toContain('200 devis à recalculer')
  })

  it('filtre sans résultat après une page servie : barre de filtres et message gardés', () => {
    renderPage({ devis: [], devisCount: 0, devisSynthese: synthese })
    expect(screen.getByRole('radio', { name: 'Envoyé' })).toBeTruthy()
    expect(screen.getByText('Aucun devis ne correspond à ces filtres.')).toBeTruthy()
    expect(screen.queryByText('Créez votre premier devis depuis le générateur solaire.')).toBeNull()
  })

  it('le dialogue PDF d’une ligne légère relit d’abord le devis complet (ses lignes)', async () => {
    ventesApi.getDevisById.mockResolvedValueOnce({ data: {
      ...ligne(77), detail_partiel: undefined, lignes: [], etude_params: {},
    } })
    renderPage({ devis: [ligne(77)], devisCount: 1, devisSynthese: synthese })
    const row = screen.getByText('DEV-X4-77').closest('tr')
    fireEvent.click(within(row).getByTitle('Générer le PDF (choix du format)'))
    expect(await screen.findByText(/Générer le PDF — DEV-X4-77/)).toBeTruthy()
    expect(ventesApi.getDevisById).toHaveBeenCalledWith(77)
  })
})

describe('DevisList — prise en main : tant qu’elle s’exerce, aucun vrai devis ne porte de repère', () => {
  const devis = [
    ['DEV-PEM-0001', 'brouillon'], ['DEV-PEM-0002', 'envoye'], ['EXEMPLE-9', 'brouillon'],
  ].map(([reference, statut], i) => ({
    id: 900 + i, reference, statut, client_nom: 'ACME', date_creation: '2026-07-01',
    total_ttc: 5000, nb_options: 1, version: 1, is_active: true,
  }))
  const reperes = (ref) => [...screen.getByText(ref).closest('tr').querySelectorAll('[data-aide]')]
    .map((n) => n.getAttribute('data-aide'))

  it('seul le devis d’exemple porte « Voir le PDF » et « Envoyer »', async () => {
    lirePriseEnMain.mockResolvedValue(exempleContrat('onboarding', 'prise_en_main_moi'))
    renderList({ devis, permissions: ['ventes_valider'] })
    await waitFor(() => expect(reperes('EXEMPLE-9')).toContain('geste-envoyer-devis'))
    expect(reperes('EXEMPLE-9')).toContain('geste-voir-pdf-devis')
    expect(reperes('DEV-PEM-0001')).toEqual([])
    expect(reperes('DEV-PEM-0002')).toEqual([])
  })

  it('une fois validée, ses vrais devis les portent', async () => {
    lirePriseEnMain.mockResolvedValue(exempleContrat('onboarding', 'prise_en_main_moi', 'exemple_valide'))
    renderList({ devis, permissions: ['ventes_valider'] })
    await waitFor(() => expect(reperes('DEV-PEM-0001')).toContain('geste-envoyer-devis'))
    expect(reperes('DEV-PEM-0002')).toContain('geste-noter-decision')
  })
})
