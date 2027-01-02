/* Nouveau fichier car : DevisList.test.jsx (≥ 2 000 lignes) ne grossit plus (C20).

   Lot « listes, envoi, PDF à l'écran » du tour 3 :
   - T4-X1-003 : le suivi d'un PDF ne meurt plus sur un sondage manqué, la ligne
     reste « en génération » jusqu'à l'issue, un serveur muet est dit après 5 min.
   - M6 (revue du lot 4) : « Générer les PDF » traite EXACTEMENT la sélection,
     y compris les devis cochés sur une autre page.
   - T4-X1-012 : la colonne « Validité » montre la date que le PDF imprime.
   - T4-X4-009 : « Envoyer » sans numéro dit ce qui manque et offre le lien.
   Le VRAI code tourne ; seule l'API HTTP est simulée.

   Run : npx vitest run src/pages/ventes/DevisListEnvoiPdf.test.jsx */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, within, act, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../features/ventes/store/ventesSlice', async (importOriginal) =>
  (await import('../../test/devisListMocks.js')).ventesSliceMock(importOriginal))

vi.mock('../../api/ventesApi', async (importOriginal) =>
  (await import('../../test/etendreApi')).etendreApi(importOriginal, {
    getDevisById: vi.fn(() => Promise.resolve({ data: {} })),
    etatPdfDevis: vi.fn(() => Promise.resolve({
      data: { devis: 7, statut: 'en_cours', fichier_pdf: false, erreur: null, date: null },
    })),
    whatsappPreviewDevis: vi.fn(() => Promise.resolve({ data: { wa_url: 'https://wa.me/1', message: 'Bonjour' } })),
    envoyerExempleDevis: vi.fn(() => Promise.resolve({ data: { devis_statut: 'envoye' } })),
    whatsappDevis: vi.fn(() => Promise.resolve({ data: {} })),
    getVariantes: vi.fn(() => Promise.resolve({ data: [] })),
    historiqueDevis: vi.fn(() => Promise.resolve({ data: [] })),
  }))

vi.mock('../../api/crmApi', async (importOriginal) =>
  (await import('../../test/devisListMocks.js')).crmApiMotifsMock(importOriginal))

vi.mock('../../api/uxviewsApi', async () =>
  (await import('../../test/devisListMocks.js')).uxviewsApiMock())

import { choisir, ouvrirDetails, ouvrirFiltres, renderList, renderListAvecStore } from './devisList.testHelpers.jsx'
import { configureStore } from '@reduxjs/toolkit'
import ventesApi from '../../api/ventesApi'
import { toast } from '../../ui'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { useDevisPdf } from './devisList/useDevisPdf.js'

const brouillon = (extra) => ({
  id: 61, reference: 'DEV-X1-012', client_nom: 'ACME', statut: 'brouillon', is_active: true,
  date_creation: '2026-11-25', total_ttc: 4000, nb_options: 1, version: 1, date_validite: null, ...extra,
})

// ── T4-X1-003 : le suivi du PDF ─────────────────────────────────────────────
describe('T4-X1-003 — un PDF « Devis Final » qui n’arrive pas est suivi puis dit', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.runOnlyPendingTimers(); vi.useRealTimers() })

  async function lancer(etat, options) {
    const { renderHook } = await import('@testing-library/react')
    ventesApi.etatPdfDevis.mockImplementation(etat)
    const dispatch = vi.fn(() => ({ unwrap: () => Promise.resolve({ demande: 'D1' }) }))
    const rendu = renderHook(() => useDevisPdf({ dispatch, devis: [], selectedIds: [], setSelectedIds: () => {} }))
    await act(async () => { await rendu.result.current.genererUnPdf({ id: 7, reference: 'DEV-7' }, options) })
    return rendu
  }

  it('la ligne reste « en génération » pendant tout le sondage, puis se referme', async () => {
    let pret = false
    const { result } = await lancer(() => Promise.resolve({
      data: { devis: 7, statut: pret ? 'pret' : 'en_cours', fichier_pdf: pret, erreur: null, date: null },
    }))
    await act(async () => { await vi.advanceTimersByTimeAsync(10 * 1000) })
    expect(result.current.pdfSuivi[7]).toBe(true)
    pret = true
    await act(async () => { await vi.advanceTimersByTimeAsync(12 * 1000) })
    expect(result.current.pdfSuivi[7]).toBe(false)
  })

  it('un sondage en erreur ou sans réponse ne coupe plus le suivi : l’échec du serveur est dit', async () => {
    const erreur = vi.spyOn(toast, 'error')
    let appel = 0
    const { result } = await lancer(() => {
      appel += 1
      if (appel === 1) return Promise.reject(new Error('502'))
      if (appel === 2) return new Promise(() => {}) // jamais de réponse
      return Promise.resolve({ data: { devis: 7, statut: 'echec', fichier_pdf: false,
        erreur: 'Moteur indisponible', date: null } })
    })
    await act(async () => { await vi.advanceTimersByTimeAsync(60 * 1000) })
    expect(appel).toBeGreaterThanOrEqual(3)
    expect(erreur).toHaveBeenCalledWith(
      'DEV-7 : la génération du PDF a échoué — Moteur indisponible',
      expect.objectContaining({ action: expect.objectContaining({ label: 'Réessayer' }) }))
    expect(result.current.pdfSuivi[7]).toBe(false)
    erreur.mockRestore()
  })

  // ACAL1236 — 5 sondages manqués de suite (ici : aucune réponse) arrêtent le suivi
  // AVANT les 5 minutes ; le message dit l'échec de la vérification, pas du PDF.
  // (Le cas « le serveur répond mais le PDF n'arrive pas en 5 min » est couvert
  // par DevisList.test.jsx : « 5 min sans fichier ».)
  it('un serveur qui ne répond jamais : après 5 sondages manqués, « Réessayer » et la ligne se referme', async () => {
    const erreur = vi.spyOn(toast, 'error')
    const { result } = await lancer(() => new Promise(() => {}))
    await act(async () => { await vi.advanceTimersByTimeAsync(6 * 60 * 1000) })
    expect(erreur).toHaveBeenCalledWith(
      'DEV-7 : la vérification du PDF a échoué — le PDF est peut-être prêt.',
      expect.objectContaining({ action: expect.objectContaining({ label: 'Réessayer' }) }))
    expect(result.current.pdfSuivi[7]).toBe(false)
    erreur.mockRestore()
  })

  // ACAL1236 — « et s'arrête » : après le toast de vérification, plus aucun
  // sondage ni aucun second toast (ni « toujours pas prêt après 5 minutes »).
  it('ACAL1236 — un serveur qui ne répond jamais : après le 5e manqué, le sondage s’arrête (5 appels, un seul toast)', async () => {
    const erreur = vi.spyOn(toast, 'error')
    let appel = 0
    await lancer(() => { appel += 1; return new Promise(() => {}) })
    await act(async () => { await vi.advanceTimersByTimeAsync(6 * 60 * 1000) })
    expect(appel).toBe(5)
    expect(erreur).toHaveBeenCalledTimes(1)
    expect(erreur.mock.calls[0][0]).toBe('DEV-7 : la vérification du PDF a échoué — le PDF est peut-être prêt.')
    await act(async () => { await vi.advanceTimersByTimeAsync(10 * 60 * 1000) })
    expect(appel).toBe(5)
    expect(erreur).toHaveBeenCalledTimes(1)
    erreur.mockRestore()
  })

  // ACAL1236 — un 502 puis « prêt » : le PDF est téléchargé, aucun toast d'échec.
  it('ACAL1236 — un 502 puis l’état « prêt » : le PDF est téléchargé, le suivi se referme', async () => {
    const erreur = vi.spyOn(toast, 'error')
    ventesApi.telechargerPdfDevis = vi.fn(() => Promise.resolve({ data: new Blob(['x']), headers: {} }))
    let appel = 0
    const { result } = await lancer(() => {
      appel += 1
      if (appel === 1) return Promise.reject(new Error('502'))
      return Promise.resolve({ data: { devis: 7, statut: 'pret', fichier_pdf: true, erreur: null, date: null } })
    }, { autoOpen: true })
    await act(async () => { await vi.advanceTimersByTimeAsync(10 * 1000) })
    expect(ventesApi.telechargerPdfDevis).toHaveBeenCalledTimes(1)
    expect(ventesApi.telechargerPdfDevis.mock.calls[0][0]).toBe(7)
    expect(result.current.pdfSuivi[7]).toBe(false)
    expect(erreur).not.toHaveBeenCalledWith(expect.stringContaining('la vérification du PDF a échoué'), expect.anything())
    erreur.mockRestore()
  })

  // ACAL1236 — « de suite » : des manqués entrecoupés d'une réponse ne cumulent pas.
  it('ACAL1236 — 4 manqués, une réponse, 4 manqués : aucun arrêt (le compteur est « de suite »), puis « prêt » téléchargé', async () => {
    const erreur = vi.spyOn(toast, 'error')
    ventesApi.telechargerPdfDevis = vi.fn(() => Promise.resolve({ data: new Blob(['x']), headers: {} }))
    const suite = ['x', 'x', 'x', 'x', 'ok', 'x', 'x', 'x', 'x', 'pret']
    let appel = 0
    const { result } = await lancer(() => {
      const v = suite[Math.min(appel, suite.length - 1)]
      appel += 1
      if (v === 'x') return Promise.reject(new Error('502'))
      return Promise.resolve({ data: { devis: 7, statut: v === 'pret' ? 'pret' : 'en_cours',
        fichier_pdf: v === 'pret', erreur: null, date: null } })
    }, { autoOpen: true })
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60 * 1000) })
    expect(erreur).not.toHaveBeenCalledWith(expect.stringContaining('la vérification du PDF a échoué'), expect.anything())
    expect(ventesApi.telechargerPdfDevis).toHaveBeenCalledTimes(1)
    expect(result.current.pdfSuivi[7]).toBe(false)
    erreur.mockRestore()
  })
})

// ── M6 : « Générer les PDF » sur deux pages ─────────────────────────────────
describe('M6 — « Générer les PDF » agit sur toute la sélection, sur deux pages', () => {
  async function lot({ selection, page, relire }) {
    const { renderHook } = await import('@testing-library/react')
    ventesApi.getDevisById.mockClear()
    ventesApi.getDevisById.mockImplementation(relire)
    const dispatch = vi.fn(() => ({ unwrap: () => Promise.resolve({ demande: 'D' }) }))
    const setSelectedIds = vi.fn()
    const rendu = renderHook(() => useDevisPdf({ dispatch, devis: page, selectedIds: selection, setSelectedIds }))
    await act(async () => { await rendu.result.current.handleGenererPdfLot() })
    return { dispatch, setSelectedIds, ...rendu }
  }
  const sur = (id) => ({ id, reference: `DEV-${id}`, mode_installation: 'residentiel' })

  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.runOnlyPendingTimers(); vi.useRealTimers() })

  it('trois cochés dont un sur l’autre page : les trois PDF sont lancés, l’absent est relu', async () => {
    const { dispatch, setSelectedIds } = await lot({
      selection: [1, 2, 9], page: [sur(1), sur(2)],
      relire: (id) => Promise.resolve({ data: sur(id) }),
    })
    expect(ventesApi.getDevisById).toHaveBeenCalledTimes(1)
    expect(ventesApi.getDevisById).toHaveBeenCalledWith(9)
    expect(dispatch).toHaveBeenCalledTimes(3)
    expect(setSelectedIds).toHaveBeenCalledWith([])
  })

  it('un coché illisible n’est pas perdu en silence : dit, et il reste coché', async () => {
    const erreur = vi.spyOn(toast, 'error')
    const { dispatch, setSelectedIds } = await lot({
      selection: [1, 9], page: [sur(1)], relire: () => Promise.reject(new Error('404')),
    })
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(erreur).toHaveBeenCalledWith(expect.stringContaining('1 devis coché n’a pas pu être relu'))
    expect(setSelectedIds).toHaveBeenCalledWith([9])
    erreur.mockRestore()
  })
})

// ── T4-X1-012 : la validité affichée est celle du PDF ───────────────────────
describe('T4-X1-012 — la validité, dans les détails du statut, est la date du PDF', () => {
  it('brouillon sans date saisie : la date servie (date_expiration) s’affiche', () => {
    renderList([brouillon({ date_expiration: '2026-12-25' })])
    expect(within(ouvrirDetails('DEV-X1-012')).getByText('Valable jusqu’au').parentElement).toHaveTextContent('Valable jusqu’au25/12/2026')
  })

  it('date saisie par le vendeur : c’est elle que le serveur sert, et la liste l’affiche', () => {
    renderList([brouillon({ date_validite: '2026-12-31', date_expiration: '2026-12-31' })])
    expect(within(ouvrirDetails('DEV-X1-012')).getByText('Valable jusqu’au').parentElement).toHaveTextContent('Valable jusqu’au31/12/2026')
  })
})

// ── Revue de la liste : jamais « 0 devis » pendant le chargement ────────────
describe('En-tête — chargement de la première page', () => {
  it('pendant le chargement : « Chargement des devis… », jamais « 0 devis »', () => {
    const store = configureStore({
      reducer: {
        ventes: (state = { devis: [], loading: true, error: null }) => state,
        auth: (state = { role: 'admin', role_nom: 'Directeur', permissions: [] }) => state,
      },
    })
    renderListAvecStore(store)
    expect(screen.queryByText(/^0 devis/)).toBeNull()
    expect(screen.getByText('Chargement des devis…')).toBeInTheDocument()
  })
})

// ── Totaux par statut : « Calcul des totaux… » puis seulement l'échec ───────
describe('Cartes par statut — calcul lent, puis échec réel', () => {
  const rendre = (ventes) => renderListAvecStore(configureStore({
    reducer: {
      ventes: (state = { devis: [brouillon()], loading: false, error: null, devisCount: 1, ...ventes }) => state,
      auth: (state = { role: 'admin', role_nom: 'Directeur', permissions: [] }) => state,
    },
  }))

  it('synthèse en calcul : cinq cartes « Calcul des totaux… », aucune phrase d’échec', () => {
    rendre({ devisSyntheseChargement: true, devisSynthese: null, devisSyntheseEchec: false })
    ouvrirFiltres()
    expect(screen.getAllByText('Calcul des totaux…')).toHaveLength(5)
    expect(screen.queryByTestId('devis-synthese-echec')).toBeNull()
  })

  it('échec réel : la phrase et « Réessayer », plus de « Calcul… »', () => {
    rendre({ devisSyntheseChargement: false, devisSynthese: null, devisSyntheseEchec: true })
    ouvrirFiltres()
    expect(screen.queryByText('Calcul des totaux…')).toBeNull()
    expect(screen.getByTestId('devis-synthese-echec')).toBeInTheDocument()
  })
})

// ── T4-X4-009 : « Envoyer » sans numéro ─────────────────────────────────────
describe('T4-X4-009 — « Envoyer » sans numéro sur la fiche', () => {
  it('409 « Numéro de téléphone invalide » : le manque est dit, avec « Copier le lien »', async () => {
    const user = userEvent.setup()
    const erreur = vi.spyOn(toast, 'error')
    ventesApi.whatsappPreviewDevis.mockRejectedValueOnce(Object.assign(new Error('409'), {
      response: { status: 409, data: { detail: 'Numéro de téléphone invalide.' } } }))
    renderList([brouillon({ id: 62, reference: 'DEV-X4-009' })])
    const ligne = screen.getByText('DEV-X4-009').closest('tr')
    await user.click(within(ligne).getByRole('button', { name: /Envoyer/ }))
    await waitFor(() => expect(erreur).toHaveBeenCalled())
    const [message, options] = erreur.mock.calls.at(-1)
    expect(message).toContain('aucun numéro de téléphone exploitable')
    expect(message).not.toContain('invalide')
    expect(options.action.label).toBe('Copier le lien')
    erreur.mockRestore()
  })
})

describe('Lot 11 — le format de PDF proposé suit le rôle déclaré de la ligne (comme le serveur)', () => {
  const proposer = async (devisOuvert) => {
    const { renderHook } = await import('@testing-library/react')
    const rendu = renderHook(() => useDevisPdf({ dispatch: vi.fn(), devis: [], selectedIds: [], setSelectedIds: () => {} }))
    act(() => { rendu.result.current.openPdfModal(devisOuvert) })
    return rendu.result.current.pdfMode
  }
  // noms sans mot-clé : seul le rôle rangé dit « onduleur »
  const lignes = [
    { designation: 'Réf. A-100', quantite: '10', role_devis: 'panneau' },
    { designation: 'Réf. B-200', quantite: '1', role_devis: 'onduleur_reseau' },
  ]
  it('devis classé par rôle : un onduleur déclaré garde le format complet', async () => {
    expect(await proposer(brouillon({ lignes, classe_par_role: true }))).toBe('full')
  })
  it('devis d’avant la coupure (ou envoyé avant) : les mots-clés d’hier, format inchangé', async () => {
    expect(await proposer(brouillon({ lignes, classe_par_role: false, statut: 'envoye' }))).toBe('onepage')
  })
  it('un onduleur nommé mais rangé en accessoire n’en est plus un', async () => {
    const l = [{ designation: 'Onduleur de rechange', quantite: '1', role_devis: 'accessoires' }]
    expect(await proposer(brouillon({ lignes: l, classe_par_role: true }))).toBe('onepage')
  })
})

// ── A3-04 : le devis de la fiche d'exemple ──────────────────────────────────
describe('A3-04 — le devis d’exemple s’envoie à blanc', () => {
  it('même fenêtre, bouton qui dit que rien ne part, ni WhatsApp ni envoi réel', async () => {
    const ouvre = vi.spyOn(window, 'open').mockImplementation(() => null)
    ventesApi.whatsappPreviewDevis.mockResolvedValueOnce({
      data: { wa_url: null, url: null, message: 'Bonjour, votre devis EXEMPLE-61', gamme: null },
    })
    renderList([brouillon({ reference: 'EXEMPLE-61' })])
    expect(screen.getByText('Exemple')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Envoyer$/ }))
    const boite = await screen.findByRole('dialog')
    expect(within(boite).getByText(/votre devis EXEMPLE-61/)).toBeInTheDocument()
    expect(within(boite).queryByText(/Aucun numéro/)).toBeNull()
    expect(within(boite).queryByRole('button', { name: /Ouvrir WhatsApp/ })).toBeNull()
    await userEvent.click(within(boite).getByRole('button', { name: 'Envoyer — exemple, rien ne part' }))
    await waitFor(() => expect(ventesApi.envoyerExempleDevis).toHaveBeenCalledWith(61))
    expect(ventesApi.whatsappDevis).not.toHaveBeenCalled()
    expect(ouvre).not.toHaveBeenCalled()
    ouvre.mockRestore()
  })

  // PEM (bande « Voir son PDF ») — le serveur refuse `generer-pdf` sur un exemple (409) : « PDF » l'AFFICHE par /proposal.
  it('« Voir le PDF » ouvre l’aperçu /proposal, sans dialogue de format ni génération', async () => {
    ventesApi.getProposalPdf = vi.fn(() => Promise.resolve({ data: new Blob(['%PDF-1.4']) }))
    renderList([brouillon({ reference: 'EXEMPLE-61' })])
    await choisir('EXEMPLE-61', 'Voir le PDF')
    // L'aperçu est chargé à la demande : sous charge il dépasse la seconde par défaut.
    expect(await screen.findByRole('dialog', { name: /Aperçu — Devis EXEMPLE-61/ }, { timeout: 5000 })).toBeInTheDocument()
    await waitFor(() => expect(ventesApi.getProposalPdf).toHaveBeenCalledWith(61, expect.anything(), expect.anything()))
    expect(screen.queryByRole('button', { name: /Générer/ })).toBeNull()
  })

  it('une fois envoyé, « Relancer » ne lui est pas proposé', () => {
    renderList([brouillon({ reference: 'EXEMPLE-61', statut: 'envoye' })])
    expect(screen.queryByRole('button', { name: /Relancer/ })).toBeNull()
  })
})

describe('« Envoyer par email » — l’adresse du client', () => {
  const ouvrir = async (extra) => {
    const user = userEvent.setup()
    renderList([brouillon({ id: 63, reference: 'DEV-MAIL-1', ...extra })])
    await choisir('DEV-MAIL-1', 'Envoyer par email')
    const boite = within(await screen.findByRole('dialog'))
    return { user, boite, envoyer: boite.getByRole('button', { name: /^Envoyer$/ }),
      champ: boite.getByLabelText('Adresse email du destinataire') }
  }

  it('sans adresse : le manque est dit et « Envoyer » reste fermé jusqu’à la saisie', async () => {
    const { user, boite, envoyer, champ } = await ouvrir({ client_email: null, client_a_email: false })
    expect(boite.getByText(/Ce client n’a pas d’adresse e-mail/)).toBeInTheDocument()
    expect(envoyer).toBeDisabled()
    await user.type(champ, 'saisi@exemple.ma')
    expect(envoyer).toBeEnabled()
  })

  it('avec adresse : le champ est prérempli et « Envoyer » ouvert', async () => {
    const { boite, envoyer, champ } = await ouvrir({ client_email: 'client@exemple.ma', client_a_email: true })
    expect(champ).toHaveValue('client@exemple.ma')
    expect(envoyer).toBeEnabled()
    expect(boite.queryByText(/Ce client n’a pas d’adresse e-mail/)).toBeNull()
  })

  it('adresse connue mais réservée : rien n’est affiché, « Envoyer » reste ouvert', async () => {
    const { boite, envoyer, champ } = await ouvrir({ client_email: null, client_a_email: true })
    expect(champ).toHaveValue('')
    expect(envoyer).toBeEnabled()
    expect(boite.getByText(/Laissez vide pour utiliser l'email du client enregistré/)).toBeInTheDocument()
  })
})

describe('Badge de signature — client ou saisie par l’équipe', () => {
  const signe = (id, reference, parClient) => brouillon({
    id, reference, statut: 'accepte', est_signe: true,
    signature_info: { signataire_nom: 'M. X', signed_at: null, signee_par_client: parClient },
  })

  const details = async (extra) => {
    renderList([extra])
    ouvrirDetails(extra.reference)
  }

  it('signé par le client : « Proposition signée »', async () => {
    await details(signe(64, 'DEV-SIG-CLIENT', true))
    expect(await screen.findByText(/Proposition signée/)).toBeInTheDocument()
  })

  it('saisie par l’équipe : jamais dite « Proposition signée »', async () => {
    await details(signe(65, 'DEV-SIG-EQUIPE', false))
    expect(await screen.findByText(/Acceptation saisie par l’équipe/)).toBeInTheDocument()
    expect(screen.queryByText(/Proposition signée/)).toBeNull()
  })
})
