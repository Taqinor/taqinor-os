import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, render, screen, waitFor, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { todayLocalIso } from '../../lib/dateLocale'
import { MemoryRouter, Routes, Route, useLocation, useParams } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { noterJourneeTerminee } from '../../features/installations/terrain/etatJournee'
import MaJourneePage, { contactSite, etatJournee } from './MaJourneePage'

// Lot 3 — la feuille de l'écran, lue comme texte (jsdom ne calcule pas la mise en page).
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'styles', 'chantiers', '67-ma-journee.css'), 'utf8')
import useEstTelephone from '../../hooks/useEstTelephone'

// ACHT1342 — jsdom n'a pas matchMedia : bureau par défaut, téléphone à la demande.
vi.mock('../../hooks/useEstTelephone', () => ({ default: vi.fn(() => false) }))
// ACHT1342 — l'arrêt du contrat se place sur la carte (site_lat) : la carte
// Leaflet (thème, tuiles) est remplacée par un témoin qui compte ses repères.
vi.mock('../../components/MapView', () => ({
  default: ({ markers }) => <div data-testid="carte-tournee" data-numeros={markers.map((m) => m.badge).join()}>{markers.length} repère(s)</div>,
}))

// jsdom n'implémente pas ResizeObserver (mesuré par certains primitifs UI) —
// polyfill local pour que l'écran se monte proprement.
beforeAll(polyfillResizeObserver)

// NB : la factory `vi.mock` est hoistée — pas de référence à une variable
// top-level déclarée après. On construit la liste du jour directement ici.
function todayISO() {
  const d = new Date()
  const tz = d.getTimezoneOffset() * 60000
  return new Date(d - tz).toISOString().slice(0, 10)
}

// NB : la fiche (InterventionFlowSheet) monte TOUS les panneaux F5-F19 même si
// un seul onglet est visible (Radix Tabs garde les <TabsContent> inactifs
// montés). Chaque panneau appelle son endpoint de chargement au montage — on
// les stub en rejet gracieux (chaque panneau a son propre `.catch`) pour
// éviter un throw synchrone sur une méthode manquante du mock.
vi.mock('../../api/installationsApi', async () => ({
  default: {
    // VX88 — Ma journée consomme désormais « Ma tournée » (ordre géographique).
    getMaTournee: vi.fn(),
    pingPositionsBatch: vi.fn(() => Promise.resolve({ data: {} })),
    getInterventions: vi.fn(),
    // Fondateur 27/10/2026 — accord géolocalisation (undefined par défaut :
    // rien ne bloque dans les autres tests).
    getMonConsentementGps: vi.fn(),
    getChantiersMateriel: vi.fn(),
    accepterConsentementGps: vi.fn(),
    getPlanPose: vi.fn(),
    getInstallation: vi.fn(() => Promise.reject(new Error('non mocké'))),
    // ACHT1341 — l'arrêt du contrat porte site_lat/site_lng : la carte météo appelle.
    getMeteoTerrain: vi.fn(() => Promise.reject(new Error('non mocké'))),
    // fin-tel — « Il me manque du matériel » : même route de création qu'au bureau.
    createDemandeAchat: vi.fn(),
    createDemandeAchatLigne: vi.fn(),
    soumettreDemandeAchat: vi.fn(),
    // fid-tel-2 — la ligne « Check-list » ouvre la check-list du chantier.
    getChecklist: vi.fn(() => Promise.reject(new Error('non mocké'))),
    ...(await import('../../test/mocksMaJournee')).panneauxRejetes(),
  },
}))

// Un arrêt rattaché à un chantier fait charger le parc et les tickets du chantier.
vi.mock('../../api/savApi', () => ({
  default: {
    getEquipements: vi.fn(() => Promise.reject(new Error('non mocké'))),
    getTickets: vi.fn(() => Promise.reject(new Error('non mocké'))),
  },
}))

vi.mock('../../api/crmApi', () => ({
  default: { getRelances: vi.fn(() => Promise.resolve({ data: { results: [] } })) },
}))

import installationsApi from '../../api/installationsApi'
import crmApi from '../../api/crmApi'
import reportingApi from '../../api/reportingApi'
import api from '../../api/axios'
import { polyfillResizeObserver } from '../../test/selectNatif'
import { reponseContrat, exempleContrat } from '../../test/fixtures/contractSamples'
import { ouvrirFiche } from './ouvrirFiche.aide'
import { oublier } from '../../features/onboarding/priseEnMain/viser'

// Le repère encore attendu d'un écran démonté ne survit pas à son essai.
afterEach(oublier)

// La disponibilité de chaque article vient de l'écran Matériel (`lignes[].etat`) : tout en stock ici.
const toutEnStock = (demain, lignes = demain.a_charger) => installationsApi.getChantiersMateriel.mockResolvedValue({
  data: { a_charger: { jour: demain.date, equipes: [{ installation_id: demain.installation, source: 'preparation',
    lignes: lignes.map((l) => ({ ...l, etat: 'a_charger' })) }] } } })

// getMaTournee est désormais partagé par les deux blocs (VX42 + VX226) : sans
// reset, ses compteurs d'appels s'accumulent d'un test à l'autre et cassent les
// assertions toHaveBeenCalledTimes. clearAllMocks vide l'historique d'appels
// mais PRÉSERVE les implémentations (les stubs `rejected` des panneaux).
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  // L'accord de la personne connectée décide seul du suivi : donné par défaut dans ces essais.
  installationsApi.getMonConsentementGps.mockResolvedValue({
    data: { ...exempleContrat('installations', 'gps_mon_consentement'), statut: 'actif' } })
})

/* VX42 — Terrain un-tap : boutons directs Appeler/Itinéraire sur chaque
   carte (masqués si la donnée manque), FAB « Photo rapide » (masqué sans
   intervention), rail d'onglets icône+libellé avec bandeau « Prochaine
   action » dans la fiche. */
describe('MaJourneePage (VX42)', () => {
  it('affiche Appeler + Itinéraire quand contact/GPS sont présents, et le FAB', async () => {
    installationsApi.getMaTournee.mockResolvedValue({
      data: {
        stops: [{
          id: 1,
          date_prevue: todayISO(),
          client_nom: 'Client Un',
          type_intervention: 'installation',
          statut: 'a_preparer',
          site_ville: 'Casablanca',
          contact_site_telephone: '+212 6 12 34 56 78',
          gps_lat: 33.5731,
          gps_lng: -7.5898,
        }],
      },
    })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    await waitFor(() => expect(screen.getByText('Client Un')).toBeInTheDocument())

    // ACHT1342 — libellé de la maquette (« Appeler le client »), même numéro.
    expect(screen.getByRole('link', { name: /Appeler le client/ })).toHaveAttribute(
      'href', 'tel:+212612345678')
    expect(screen.getByRole('link', { name: /Ouvrir l'itinéraire/ }))
      .toHaveAttribute('href', expect.stringContaining('33.5731,-7.5898'))

    // FAB « Photo rapide » : présent dès qu'il y a au moins une intervention,
    // rangé derrière l'accès « Carte et liste du jour » (fix-tel S1).
    expect(screen.queryByRole('button', { name: 'Photo rapide' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
    expect(screen.getByRole('button', { name: 'Photo rapide' })).toBeInTheDocument()
  })

  it('masque Appeler/Itinéraire quand aucun contact ni GPS/ville ne sont renseignés', async () => {
    installationsApi.getMaTournee.mockResolvedValue({
      data: {
        stops: [{
          id: 2,
          date_prevue: todayISO(),
          client_nom: 'Client Deux',
          type_intervention: 'maintenance',
          statut: 'a_preparer',
        }],
      },
    })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    await waitFor(() => expect(screen.getByText('Client Deux')).toBeInTheDocument())

    expect(screen.queryByRole('link', { name: /Appeler/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /itinéraire/i })).not.toBeInTheDocument()
  })

  it("masque le FAB « Photo rapide » quand il n'y a aucune intervention aujourd'hui", async () => {
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    await waitFor(() => expect(
      screen.getByText("Aucune intervention aujourd'hui")).toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
    expect(screen.queryByRole('button', { name: 'Photo rapide' })).not.toBeInTheDocument()
  })

  it('la fiche ouvre sur un rail d’onglets icône+libellé avec le bandeau « Prochaine action »', async () => {
    const user = userEvent.setup()
    installationsApi.getMaTournee.mockResolvedValue({
      data: {
        stops: [{
          id: 3,
          date_prevue: todayISO(),
          client_nom: 'Client Trois',
          type_intervention: 'installation',
          statut: 'sur_site',
        }],
      },
    })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    await waitFor(() => expect(screen.getByText('Client Trois')).toBeInTheDocument())
    await ouvrirFiche(user)

    // Rail d'onglets : icône + libellé court (pas seulement l'icône).
    expect(await screen.findByTestId('mj-tab-rail')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Photos/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Trajet/ })).toBeInTheDocument()

    // Bandeau « Prochaine action » : statut sur_site → « Photos ».
    const banner = screen.getByTestId('mj-next-action')
    expect(banner).toHaveTextContent('Prochaine action')
    expect(banner).toHaveTextContent('photos obligatoires')
  })

  it('ACAL589 — l’onglet « Plan » est monté dans la fiche et rend le plan de pose du chantier de l’arrêt', async () => {
    const user = userEvent.setup()
    installationsApi.getPlanPose.mockResolvedValue({
      data: exempleContrat('installations', 'calepinage_plan_pose'),
    })
    installationsApi.getMaTournee.mockResolvedValue({
      data: {
        stops: [{
          id: 3,
          installation: 9,
          date_prevue: todayISO(),
          client_nom: 'Client Plan',
          type_intervention: 'installation',
          statut: 'sur_site',
        }],
      },
    })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    await ouvrirFiche(user)
    await screen.findByTestId('mj-tab-rail')
    await user.click(screen.getByRole('tab', { name: /Plan/ }))

    expect(await screen.findByTestId('plan-pose-image')).toBeInTheDocument()
    expect(installationsApi.getPlanPose).toHaveBeenCalledWith(9)
  })
})

/* VX226 — priorité (déjà annotée/triée côté serveur, jamais rendue avant) +
   fraîcheur (bouton Actualiser + refetch throttlé sur visibilitychange). */
describe('MaJourneePage (VX226)', () => {
  it('une intervention urgente porte une puce « Urgente » distincte du rang', async () => {
    // VX88 — Ma journée consomme getMaTournee (stops), pas getInterventions.
    installationsApi.getMaTournee.mockResolvedValue({
      data: {
        stops: [{
          id: 4,
          date_prevue: todayISO(),
          client_nom: 'Client Urgent',
          type_intervention: 'depannage',
          statut: 'a_preparer',
          priorite: 'urgente',
        }],
      },
    })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    await waitFor(() => expect(screen.getByText('Client Urgent')).toBeInTheDocument())
    expect(screen.getByText('Urgente')).toBeInTheDocument()
  })

  it('une intervention priorité normale ne porte aucune puce (silence visuel)', async () => {
    installationsApi.getMaTournee.mockResolvedValue({
      data: {
        stops: [{
          id: 5,
          date_prevue: todayISO(),
          client_nom: 'Client Normal',
          type_intervention: 'maintenance',
          statut: 'a_preparer',
          priorite: 'normale',
        }],
      },
    })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    await waitFor(() => expect(screen.getByText('Client Normal')).toBeInTheDocument())
    expect(screen.queryByText('Urgente')).not.toBeInTheDocument()
    expect(screen.queryByText('Haute')).not.toBeInTheDocument()
  })

  it('le bouton Actualiser relance le chargement au clic', async () => {
    const user = userEvent.setup()
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    await waitFor(() => expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(1))
    await user.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
    await user.click(screen.getByRole('button', { name: 'Actualiser' }))
    await waitFor(() => expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(2))
  })

  it('un retour sur l’onglet après ≥ 2 min déclenche un refetch silencieux (visibilitychange)', async () => {
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    await waitFor(() => expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(1))

    const realNow = Date.now
    try {
      Date.now = () => realNow() + 3 * 60 * 1000 // + 3 min (>= throttle 2 min)
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      await waitFor(() => expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(2))
    } finally {
      Date.now = realNow
    }
  })

  it('un retour sur l’onglet avant 2 min ne déclenche PAS de refetch (throttle)', async () => {
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    await waitFor(() => expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(1))

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    // Laisse le temps à un éventuel (mauvais) refetch de partir, puis vérifie
    // qu'il n'y en a PAS eu (throttle < 2 min depuis le fetch initial).
    await new Promise((r) => setTimeout(r, 20))
    expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(1)
  })
})

/* Fondateur 27/10/2026 — techniciens = prestataires externes : l'accord aux
   conditions d'utilisation (géolocalisation) est une condition BLOQUANTE de
   « Ma journée » ; puce de suivi discrète ; silence du suivi signalé. La
   réponse de `mon-consentement` vient du contrat committé (PACT10). */
describe('MaJourneePage — accord géolocalisation bloquant (27/10/2026)', () => {
  it("a_accepter : écran pleine page sans fermeture, puis « J'ai lu et j'accepte » rend la journée", async () => {
    const user = userEvent.setup()
    const contrat = reponseContrat('installations', 'gps_mon_consentement')
    expect(contrat.data.statut).toBe('a_accepter')
    installationsApi.getMonConsentementGps.mockResolvedValue(contrat)
    installationsApi.accepterConsentementGps.mockResolvedValue({
      data: { ...contrat.data, statut: 'actif', accepte_le: '2026-10-27T08:00:00+01:00' },
    })
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    const ecran = await screen.findByTestId('gps-consentement-bloquant')
    expect(ecran.textContent).toContain("Conditions d'utilisation — géolocalisation pendant vos missions")
    expect(ecran.textContent).toContain("L'accès aux missions nécessite votre accord.")
    expect(screen.getByTestId('gps-notice').textContent).toContain('non encore déclaré')
    // Rien d'autre : ni la journée, ni un bouton de fermeture.
    expect(screen.queryByRole('heading', { name: /Bonjour/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: /J'ai lu et j'accepte/ }))
    expect(installationsApi.accepterConsentementGps).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('heading', { name: /Bonjour/ })).toBeInTheDocument()
    expect(screen.queryByTestId('gps-consentement-bloquant')).not.toBeInTheDocument()
    // La tournée est relue (les interventions portent l'accord).
    await waitFor(() => expect(installationsApi.getMaTournee.mock.calls.length).toBeGreaterThanOrEqual(2))
  })

  it('tour 3 (J5) — au téléphone : cadre et bouton or de « Ma journée », avec sa barre du bas', async () => {
    installationsApi.getMonConsentementGps.mockResolvedValue(reponseContrat('installations', 'gps_mon_consentement'))
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    useEstTelephone.mockReturnValue(true)
    try {
      const auth = { role: 'normal', permissions: ['installation_voir'] }
      render(<Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
        <MemoryRouter><MaJourneePage /></MemoryRouter></Provider>)
      const ecran = await screen.findByTestId('gps-consentement-bloquant')
      expect(ecran).toHaveClass('chantiers-v2', 'ch-journee')
      expect(within(ecran).getByRole('button', { name: /J'ai lu et j'accepte/ })).toHaveClass('ch-journee__or')
      expect(within(ecran).getByRole('navigation', { name: 'Navigation du téléphone' })).toBeInTheDocument()
    } finally { useEstTelephone.mockReturnValue(false) }
  })

  it("accord retiré : écran bloquant SANS bouton d'acceptation", async () => {
    const contrat = reponseContrat('installations', 'gps_mon_consentement')
    installationsApi.getMonConsentementGps.mockResolvedValue({
      data: { ...contrat.data, statut: 'revoque', actif: false },
    })
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    expect(await screen.findByTestId('gps-consentement-retire')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /J'ai lu et j'accepte/ })).not.toBeInTheDocument()
  })

  it('responsable (« absent ») ou accord déjà donné : jamais bloqué', async () => {
    const contrat = reponseContrat('installations', 'gps_mon_consentement')
    for (const statut of ['absent', 'actif']) {
      installationsApi.getMonConsentementGps.mockResolvedValue({ data: { ...contrat.data, statut } })
      installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
      const { unmount } = render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
      await waitFor(() => expect(installationsApi.getMonConsentementGps).toHaveBeenCalled())
      expect(await screen.findByRole('heading', { name: /Bonjour/ })).toBeInTheDocument()
      expect(screen.queryByTestId('gps-consentement-bloquant')).not.toBeInTheDocument()
      unmount()
    }
  })

  it('en-tête de la fiche : « Suivi interrompu depuis N min » quand le serveur le signale', async () => {
    const user = userEvent.setup()
    installationsApi.getMaTournee.mockResolvedValue({
      data: {
        stops: [{
          id: 9, date_prevue: todayISO(), client_nom: 'Client Neuf',
          type_intervention: 'pose', statut: 'sur_site', gps_consentement: 'actif',
          gps_suivi_interrompu_depuis_min: 18,
        }],
      },
    })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    await ouvrirFiche(user)
    const signal = await screen.findByTestId('mj-suivi-interrompu')
    expect(signal.textContent).toBe('Suivi interrompu depuis 18 min')
    expect(signal.className).toContain('text-warning')
  })
})

/* ERR-TECH-MAJOURNEE-RELANCES-403 — « À faire aujourd'hui » ne demande les
   relances commerciales (GET /crm/leads/relances/ → 403 pour un Technicien) que
   si la permission servie `crm_voir` (ou le palier admin) l'autorise. */
describe('MaJourneePage — relances commerciales gatées par la permission servie', () => {
  const rendreAvec = (auth) => render(
    <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
      <MemoryRouter><MaJourneePage /></MemoryRouter>
    </Provider>,
  )

  it("un Technicien (sans crm_voir) n'appelle pas les relances", async () => {
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    rendreAvec({ role: 'normal', role_nom: 'Technicien', permissions: ['sav_voir', 'installation_voir'] })
    expect(await screen.findByRole('heading', { name: /Bonjour/ })).toBeInTheDocument()
    // « À faire aujourd'hui » vit derrière l'accès « Carte et liste du jour » (fix-tel S1).
    await userEvent.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
    await waitFor(() => expect(installationsApi.getMaTournee).toHaveBeenCalled())
    expect(crmApi.getRelances).not.toHaveBeenCalled()
  })

  it('un porteur de crm_voir demande les relances du jour', async () => {
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    rendreAvec({ role: 'normal', permissions: ['crm_voir'] })
    await userEvent.click(await screen.findByRole('button', { name: 'Carte et liste du jour' }))
    await waitFor(() => expect(crmApi.getRelances).toHaveBeenCalledWith(
      { scope: 'today' }, expect.anything(),
    ))
  })
})

// AERR36 — tournée illisible sans cache : « Tournée indisponible » + « Réessayer »,
// jamais « Aucune intervention aujourd'hui » (le technicien croirait sa journée libre).
describe('MaJourneePage (AERR36)', () => {
  it('getMaTournee rejeté sans cache : Tournée indisponible + Réessayer', async () => {
    const { readCache } = await import('../../features/offlinesync/readCache')
    await readCache.vider()
    installationsApi.getMaTournee.mockRejectedValue(new Error('réseau'))
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    const titre = await screen.findByText('Tournée indisponible — vérifiez la connexion')
    expect(screen.queryByText("Aucune intervention aujourd'hui")).not.toBeInTheDocument()
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    // Le « Réessayer » de CET avis : un autre panneau de la page peut afficher le sien sous charge.
    let avis = titre
    while (avis && !within(avis).queryByRole('button', { name: 'Réessayer' })) avis = avis.parentElement
    await userEvent.click(within(avis).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(2))
    expect(await screen.findByText("Aucune intervention aujourd'hui")).toBeInTheDocument()
  })

  it('journée vide : dit quoi faire, sans geste que le serveur refuserait', async () => {
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [], demain: null } })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    expect(await screen.findByText('Si vous attendiez un chantier, prévenez votre responsable.')).toBeInTheDocument()
    expect(screen.getByText('Aucune intervention prévue demain')).toBeInTheDocument()
    for (const nom of [/fin de journée/i, /terminer/i, /itinéraire/i, /chantier$/i, /il me manque/i, /photo rapide/i]) {
      expect(screen.queryByRole('button', { name: nom })).toBeNull()
      expect(screen.queryByRole('link', { name: nom })).toBeNull()
    }
    await userEvent.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
    expect(screen.getByText("Aucun arrêt aujourd'hui : ni carte ni liste à afficher.")).toBeInTheDocument()
  })
})

// ADRG151 — `ma-tournee/` relève de la lecture du module (`installation_voir`).
describe('MaJourneePage (ADRG151)', () => {
  const avecAuth = (auth) => render(
    <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
      <MemoryRouter><MaJourneePage /></MemoryRouter>
    </Provider>,
  )

  it('Commercial responsable : aucun GET ma-tournée', async () => {
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    avecAuth({ role: 'responsable', role_nom: 'Commercial responsable', permissions: ['crm_voir', 'crm_modifier', 'ventes_voir'] })
    await new Promise((r) => setTimeout(r, 50))
    expect(installationsApi.getMaTournee).not.toHaveBeenCalled()
  })

  it('Technicien responsable : la tournée est chargée', async () => {
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    avecAuth({ role: 'responsable', role_nom: 'Technicien responsable', permissions: ['installation_voir', 'installation_gerer'] })
    await waitFor(() => expect(installationsApi.getMaTournee).toHaveBeenCalled())
  })
})

/* ACHT1341 — téléphone « Ma journée » (TelJournee) : les compteurs viennent du
   contrat `ma_tournee_journee` (jamais un chiffre écrit en dur), `null` se lit
   « à renseigner », et l'écran porte UN SEUL bouton or. */
describe('MaJourneePage (ACHT1341)', () => {
  it('lot 3, écart 1 — feuille : carte aux hauteurs de ligne de la maquette, puce GPS dans le rang du titre', () => {
    // Géométrie pure (212 px, tout tient en 844 px) : à juger à l'écran ; jsdom
    // ne lit que la règle de la feuille.
    const regle = (sel) => css.slice(css.indexOf(`${sel} {`)).split('}')[0]
    expect(regle('.chantiers-v2 .ch-journee__lieu')).toMatch(/line-height: 19px/)
    expect(regle('.chantiers-v2 .ch-journee__ck')).toMatch(/margin: 0 0 6px/)
    expect(regle('.chantiers-v2 .ch-journee__ck')).toMatch(/line-height: 19px/)
    expect(regle('.chantiers-v2 .ch-journee__h2-rang')).toMatch(/justify-content: space-between/)
  })

  it('passe 3 — feuille : une charge sur deux lignes tient, la carte garde 212 px sans se resserrer', () => {
    const regle = (sel) => css.slice(css.indexOf(`${sel} {`)).split('}')[0]
    expect(regle('.chantiers-v2 .ch-journee__ligne--charge .ch-journee__petit')).toMatch(/line-height: 17px/)
    expect(regle('.chantiers-v2 .ch-journee__ligne--charge .ch-journee__charge')).toMatch(/line-height: 18px/)
  })

  it('lot 3 — feuille : filet des listes après la tuile (64 px), lien « Voir la liste » en couleur de lien', () => {
    const regle = (sel) => css.slice(css.indexOf(`${sel} {`)).split('}')[0]
    expect(regle('.chantiers-v2 .ch-journee__ligne + .ch-journee__ligne::before')).toMatch(/left: 64px/)
    expect(css).not.toMatch(/\.ch-journee__ligne \+ \.ch-journee__ligne \{ border-top/)
    expect(regle('.chantiers-v2 .ch-journee__voir')).toMatch(/color: var\(--ch-lien\)/)
    expect(regle('.chantiers-v2 .ch-journee__ligne--charge')).toMatch(/padding: 0 4px 0 12px/)
  })

  const arret = (exemple) => ({
    ...exemple,
    stops: exemple.stops.map((s) => ({
      ...s, client_nom: 'Usine Atlas Plast', site_ville: 'Mohammedia',
      statut: 'sur_site', type_intervention: 'pose', installation: 12,
    })),
  })

  it('compteurs du contrat rendus ; un seul bouton or', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    toutEnStock(data.demain)
    const { container } = render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    const stop = data.stops[0]

    const afaire = await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    // ACHT1342 — le nombre en gras, l'unité à côté (maquette) ; les séries
    // portent leur total quand le serveur le sert (« 148 sur 216 »).
    const valeurs = [...afaire.querySelectorAll('.ch-journee__valeur')].map((v) => v.textContent)
    expect(valeurs).toContain(`${stop.bilan_du_jour.photos}prises`)
    expect(valeurs).toContain(`${stop.series.faits}sur ${stop.series.total}`)
    expect(valeurs).toContain('Tout est fait')
    const maintenant = screen.getByRole('region', { name: 'Maintenant' })
    // NEUF-B (rejeu 4) — un seul compte fait foi : la carte lit la check-list
    // DU CHANTIER (`checklist`, celle de la ligne, de la feuille et du
    // Responsable) ; les points cochés ce jour se disent à part, sans « / total ».
    const ckJour = stop.bilan_du_jour.checklist_jour
    // Lot 3, écart 2 et verdict P4 n°1 — le libellé de la maquette, sur UNE ligne ; le
    // compte du jour reste dans l'info-bulle et pour les lecteurs d'écran.
    const libelleCk = maintenant.querySelector('.ch-journee__ck-libelle')
    expect(libelleCk).toHaveTextContent(/^Check-list du jour/)
    expect(libelleCk).toHaveAttribute('title', `${ckJour.faits} cochés aujourd’hui`)
    expect(libelleCk).toHaveClass('ch-journee__ck-libelle')
    expect(css.slice(css.indexOf('.ch-journee__ck-libelle {')).split('}')[0]).toMatch(/white-space: nowrap/)
    expect(maintenant.querySelector('.ch-journee__ck-val'))
      .toHaveTextContent(`${stop.checklist.faits} / ${stop.checklist.total}`)
    expect(within(maintenant).getByRole('progressbar', { name: 'Check-list du chantier' }))
      .toHaveAttribute('aria-valuenow', String(stop.checklist.faits))
    // Lot 3, écart 3 — la ligne dit « Check-list » (maquette), sur une ligne.
    expect(within(afaire).getByRole('button', { name: /^Check-list(?! du chantier)/ })).toBeInTheDocument()
    expect(afaire).not.toHaveTextContent('Check-list du chantier')
    const ensuite = screen.getByRole('region', { name: 'Ensuite' })
    expect(within(ensuite).getByText(new RegExp(data.demain.client_nom))).toBeInTheDocument()
    // ACHT1342 — « jour 2 sur 4 » (arrêt) et « jour 3 sur 4 » (demain) : rang servi.
    expect(maintenant).toHaveTextContent('pose, jour 2 sur 4')
    // Lot 3, écart 4 — une seule ligne : « Demain samedi 19 · Usine Atlas, jour 3 »
    // (maquette). Le nom se coupe par « … » s'il est long, la date et le rang jamais.
    expect(ensuite).toHaveTextContent(/Demain \S+ \d+ · Usine Atlas Plast, jour 3(?! sur)/)
    const ligneDemain = ensuite.querySelector('.ch-journee__demain')
    expect(ligneDemain).toHaveAttribute('title', expect.stringContaining('Usine Atlas Plast, jour 3 sur 4'))
    expect(ligneDemain.querySelector('.ch-journee__demain-nom')).toHaveTextContent('Usine Atlas Plast')
    expect(css.slice(css.indexOf('.ch-journee__demain-nom {')).split('}')[0]).toMatch(/text-overflow: ellipsis/)
    // ACHT1342 — heure de départ servie => affichée (null, le cas réel : ACHT1515 plus bas).
    expect(ensuite).toHaveTextContent('Départ du dépôt à 07:30')
    // ACHT1342 — « Voir la liste » mène à la route Matériel déjà ouverte au technicien.
    expect(within(ensuite).getByRole('link', { name: 'Voir la liste' })).toHaveAttribute('href', '/chantiers/materiel')
    // ACHT1342 — « 60 panneaux 550 Wc, 4 rails de fixation » (pluriel français).
    const [a, b] = data.demain.a_charger
    expect([a.designation, b.designation]).toEqual(['Panneau 550 Wc', 'Rail de fixation'])
    expect(await within(ensuite).findByText(
      `${a.quantite} panneaux 550 Wc, ${b.quantite} rails de fixation`)).toBeInTheDocument()

    const or = container.querySelectorAll('.ch-journee__or')
    expect(or).toHaveLength(1)
    expect(or[0]).toHaveAccessibleName(/Continuer le chantier/)
    // Écran technicien : aucune donnée de vente.
    expect(container.textContent).not.toMatch(/MAD|DH|prix|marge/i)
  })

  // ACHT1521 (R5-3) — après « Terminer la journée », Ma journée dit la même chose
  // que la Fin de journée : plus de « Continuer le chantier », pastille d'état.
  describe('ACHT1521 (R5-3) — journée terminée', () => {
    const avec = (data, champs) => ({ ...arret(data), stops: arret(data).stops.map((s) => ({ ...s, ...champs })) })
    const monter = (data) => {
      installationsApi.getMaTournee.mockResolvedValue({ data })
      return render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    }

    it('etatJournee : même lecture que « Fin de journée »', () => {
      const retour = { retour_depot_le: '2026-12-22T17:42:00Z' }
      expect(etatJournee({ statut: 'sur_site' })).toBeNull()
      expect(etatJournee({ statut: 'sur_site', ...retour, jour_chantier: { n: 3, total: 4 } })).toBe('finie')
      expect(etatJournee({ statut: 'sur_site', ...retour, jour_chantier: { n: 4, total: 4 } })).toBe('retour')
      expect(etatJournee({ statut: 'sur_site', ...retour, jour_chantier: null })).toBe('retour')
      expect(etatJournee({ statut: 'terminee', ...retour, jour_chantier: { n: 4, total: 4 } })).toBe('finie')
      expect(etatJournee(null)).toBeNull()
    })

    it('retour au dépôt noté un jour intermédiaire : « Journée terminée », plus de bouton or', async () => {
      useEstTelephone.mockReturnValue(true)
      try {
        const { data } = reponseContrat('installations', 'ma_tournee_journee')
        // La barre du téléphone lit les écrans du profil : magasin fourni.
        installationsApi.getMaTournee.mockResolvedValue({
          data: avec(data, { retour_depot_le: '2026-12-22T17:42:00Z', journee_terminee_le: '2026-12-22T17:42:00Z' }) }) // jour 2 sur 4
        const auth = { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }
        const { container } = render(
          <Provider store={configureStore({ reducer: { auth: (e = auth) => e } })}>
            <MemoryRouter initialEntries={['/ma-journee']}><MaJourneePage /></MemoryRouter>
          </Provider>)
        const carte = await screen.findByRole('region', { name: 'Journée terminée' })
        expect(carte).toHaveTextContent(/Retour au dépôt à \d{2}:\d{2}/)
        expect(carte).not.toHaveTextContent(/Maintenant|Prochaine intervention|Sur site depuis/)
        expect(screen.queryByText(/Continuer le chantier/)).not.toBeInTheDocument()
        expect(container.querySelector('.ch-journee__or')).toBeNull()
        expect(screen.getByRole('link', { name: 'Voir le bilan du jour' }))
          .toHaveAttribute('href', `/ma-journee/fin-de-journee/${data.stops[0].id}`)
      } finally { useEstTelephone.mockReturnValue(false) }
    })

    it('intervention « Terminée » : même état, sans dépendre du retour', async () => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const { container } = monter(avec(data, { statut: 'terminee' }))
      await screen.findByRole('region', { name: 'Journée terminée' })
      expect(container.querySelector('.ch-journee__or')).toBeNull()
      // Au bureau, « Fin de journée » reste le seul accès (pas de doublon).
      expect(screen.getByRole('button', { name: /Fin de journée/ })).toBeInTheDocument()
      expect(container.querySelector('.ch-journee__bilan')).toBeNull()
    })

    it('dernier jour, retour noté mais intervention pas « Terminée » : dit ce qui est noté, jamais « Journée terminée »', async () => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const { container } = monter(avec(data, {
        retour_depot_le: '2026-12-22T17:42:00Z', journee_terminee_le: '2026-12-22T17:42:00Z', jour_chantier: { n: 4, total: 4 } }))
      const carte = await screen.findByRole('region', { name: 'Retour au dépôt noté' })
      expect(carte).toHaveTextContent(/Retour au dépôt noté\s*à 17:42/)
      expect(carte).not.toHaveTextContent(/depuis/)
      expect(screen.queryByText('Journée terminée')).not.toBeInTheDocument()
      expect(container.querySelector('.ch-journee__or')).toBeNull()
    })

    it('un arrêt fini cède la place au suivant, qui garde son bouton or', async () => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const base = arret(data).stops[0]
      const fini = { ...base, retour_depot_le: '2026-12-22T12:05:00Z', journee_terminee_le: '2026-12-22T12:05:00Z' }
      const suivant = { ...base, id: base.id + 1, client_nom: 'Villa Bennani', statut: 'prete', retour_depot_le: null }
      const { container } = monter({ ...arret(data), stops: [fini, suivant] })
      const carte = await screen.findByRole('region', { name: 'Prochaine intervention' })
      expect(carte).toHaveTextContent('Villa Bennani')
      expect(container.querySelectorAll('.ch-journee__or')).toHaveLength(1)
    })
  })

  // Rejeu P4 n°1 (6) — l'écran tient en 844 px dans les trois états qui le
  // faisaient déborder. Les pixels se jugent à l'écran ; ici : la structure
  // (aucun bloc ajouté dans le flux) et la règle de la feuille.
  describe('rejeu P4 n°1 (6) — rien ne s’ajoute en hauteur', () => {
    const regle = (sel) => css.slice(css.indexOf(`${sel} {`)).split('}')[0]
    const ecran = async (champs = {}) => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const base = arret(data)
      installationsApi.getMaTournee.mockResolvedValue({
        data: { ...base, stops: base.stops.map((s) => ({ ...s, gps_consentement: 'actif', ...champs })) } })
      const vue = render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
      await screen.findByRole('region', { name: 'À faire sur ce chantier' })
      return vue
    }
    const refuserGps = () => Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { watchPosition: vi.fn((_ok, refus) => { refus({ code: 1 }); return 1 }), clearWatch: vi.fn() } })
    afterEach(() => { cleanup(); delete navigator.geolocation })

    it('GPS refusé : la puce reste dans le rang du titre, sur une seule ligne', async () => {
      refuserGps()
      await ecran()
      const puce = await screen.findByTestId('gps-suivi-puce')
      await waitFor(() => expect(puce).toHaveTextContent('GPS à autoriser'))
      expect(puce.closest('.ch-journee__h2-rang')).not.toBeNull()
      expect(puce).toHaveClass('whitespace-nowrap')
      expect(puce).not.toHaveClass('flex-wrap')
      expect(puce.getAttribute('title')).toContain('autorisez la géolocalisation')
      expect(regle('.chantiers-v2 .ch-journee__h2-rang')).toMatch(/flex-wrap: nowrap/)
    })

    it('manque : liste du chantier non chargée, l’écran le dit et la désignation reste libre', async () => {
      await ecran()
      installationsApi.getPreparation.mockRejectedValue(new Error('réseau'))
      await userEvent.click(screen.getByRole('button', { name: /Il me manque du matériel/ }))
      const feuille = await screen.findByRole('dialog', { name: 'Il me manque du matériel' })
      expect(await within(feuille).findByText('Liste du chantier non chargée : écrivez la désignation.')).toBeInTheDocument()
      expect(within(feuille).getByRole('textbox', { name: 'Désignation' })).toBeEnabled()
      installationsApi.getPreparation.mockResolvedValue({ data: {} })
    })
    it('manque envoyé : la réponse remplace le bouton, à la même hauteur ; « Autre demande » rouvre la feuille', async () => {
      installationsApi.createDemandeAchat.mockResolvedValue({ data: { id: 41 } })
      installationsApi.createDemandeAchatLigne.mockResolvedValue({ data: { id: 1 } })
      installationsApi.soumettreDemandeAchat.mockResolvedValue({ data: {} })
      const { container } = await ecran()
      const enfants = () => container.querySelector('.ch-journee').children.length
      const avant = enfants()
      await userEvent.click(screen.getByRole('button', { name: /Il me manque du matériel/ }))
      const feuille = await screen.findByRole('dialog', { name: 'Il me manque du matériel' })
      await userEvent.type(within(feuille).getByRole('textbox', { name: 'Désignation' }), 'Connecteur MC4')
      await userEvent.click(within(feuille).getByRole('button', { name: /Envoyer la demande/ }))
      const reponse = await screen.findByText('Demande de matériel envoyée : 1 × Connecteur MC4')
      expect(enfants()).toBe(avant)
      const rang = reponse.closest('.ch-journee__manque-rang')
      expect(regle('.chantiers-v2 .ch-journee__manque-rang')).toMatch(/height: 48px/)
      await userEvent.click(within(rang).getByRole('button', { name: /autre demande/ }))
      expect(await screen.findByRole('dialog', { name: 'Il me manque du matériel' })).toBeInTheDocument()
    })

    it('manque envoyé puis écran rouvert sans réseau : la copie du téléphone redit la demande', async () => {
      installationsApi.createDemandeAchat.mockResolvedValue({ data: { id: 41 } })
      installationsApi.createDemandeAchatLigne.mockResolvedValue({ data: { id: 1 } })
      installationsApi.soumettreDemandeAchat.mockResolvedValue({ data: {} })
      const { unmount } = await ecran()
      installationsApi.getMaTournee.mockRejectedValue(new Error('réseau'))
      await userEvent.click(screen.getByRole('button', { name: /Il me manque du matériel/ }))
      const feuille = await screen.findByRole('dialog', { name: 'Il me manque du matériel' })
      await userEvent.type(within(feuille).getByRole('textbox', { name: 'Désignation' }), 'Connecteur MC4')
      const lectures = installationsApi.getMaTournee.mock.calls.length
      await userEvent.click(within(feuille).getByRole('button', { name: /Envoyer la demande/ }))
      await waitFor(() => expect(installationsApi.getMaTournee.mock.calls.length).toBeGreaterThan(lectures))
      unmount()
      render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
      expect(await screen.findByText('Demande de matériel envoyée : 1 × Connecteur MC4')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Il me manque du matériel' })).toBeNull()
    })

    it('demande déjà envoyée, écran rechargé : l’arrêt servi la redit, avec « Autre demande »', async () => {
      const demande = exempleContrat('installations', 'ma_tournee_journee', 'exemple_demande_materiel')
      await ecran({ demande_materiel: { ...demande, autres: 2 } })
      const reponse = screen.getByText('Demande de matériel envoyée : 3 × Crochet de toit et 2 autres articles')
      expect(within(reponse.closest('.ch-journee__manque-rang')).getByRole('button', { name: /autre demande/ })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Il me manque du matériel' })).toBeNull()
    })

    it('journée finie, GPS refusé : rien à l’écran', async () => {
      refuserGps()
      await ecran({ retour_depot_le: '2026-12-22T17:42:00Z', journee_terminee_le: '2026-12-22T17:42:00Z' })
      expect(screen.queryByTestId('gps-suivi-puce')).not.toBeInTheDocument()
    })
  })

  // Rejeu P4 n°1 (3) — le widget « À faire aujourd'hui » du pli : la demande de
  // matériel mène un technicien à son SUIVI, jamais à l'écran qui approuve.
  describe('rejeu P4 n°1 (3) — réquisition du technicien', () => {
    const Ici = () => { const l = useLocation(); return <p data-testid="ici">{l.pathname + l.search}</p> }
    const ouvrirRequisition = async (auth) => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
      const lire = vi.spyOn(reportingApi, 'approbationsEnAttente').mockResolvedValue({
        data: { items: [{ id: 30, source: 'installations', libelle: 'Réquisition DA-202612-0001' }] } })
      const alertes = vi.spyOn(reportingApi, 'getNotifications').mockResolvedValue({ data: {} })
      try {
        render(
          <Provider store={configureStore({ reducer: { auth: (e = auth) => e } })}>
            <MemoryRouter initialEntries={['/ma-journee']}>
              <Routes>
                <Route path="/ma-journee" element={<MaJourneePage />} />
                <Route path="*" element={<Ici />} />
              </Routes>
            </MemoryRouter>
          </Provider>)
        await screen.findByRole('region', { name: 'À faire sur ce chantier' })
        await userEvent.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
        await userEvent.click(await screen.findByRole('button', { name: /Réquisition DA-202612-0001/ }))
        return (await screen.findByTestId('ici')).textContent
      } finally { lire.mockRestore(); alertes.mockRestore() }
    }

    it('technicien : le suivi de sa demande', async () => {
      expect(await ouvrirRequisition({ role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }))
        .toBe('/chantiers/demandes-achat?da=30')
    })

    it('responsable qui approuve : l’écran des approbations, comme avant', async () => {
      expect(await ouvrirRequisition({ role: 'responsable', role_nom: 'Responsable',
        permissions: ['installation_voir', 'approuver_demande_achat'] })).toBe('/approbations')
    })
  })

  // Rejeu P4 n°1 (9, 10, 11) — la journée du rejeu : Omar Tazi (sans GPS, jamais
  // commencé) servi en premier, puis Atlas, dont la journée est finie.
  const RETOUR_ATLAS = '2026-12-24T17:28:00Z'
  const journeeRejeu = (atlas = { retour_depot_le: RETOUR_ATLAS, journee_terminee_le: RETOUR_ATLAS }) => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    const base = arret(data).stops[0]
    const omar = { ...base, id: base.id + 1, client_nom: 'Omar Tazi', site_ville: 'Casablanca', statut: 'a_preparer',
      jour_chantier: { n: 1, total: 1 }, depart_depot_le: null, arrivee_site_le: null, retour_depot_le: null,
      gps_lat: null, gps_lng: null, site_lat: null, site_lng: null }
    return { ...arret(data), stops: [omar, { ...base, ...atlas }] }
  }
  const monterTelephone = (data) => {
    installationsApi.getMaTournee.mockResolvedValue({ data })
    const auth = { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }
    return render(
      <Provider store={configureStore({ reducer: { auth: (e = auth) => e } })}>
        <MemoryRouter initialEntries={['/ma-journee']}><MaJourneePage /></MemoryRouter>
      </Provider>)
  }

  describe('rejeu P4 n°1 (9) — après la fin de journée d’Atlas', () => {
    beforeEach(() => useEstTelephone.mockReturnValue(true))
    afterEach(() => { cleanup(); useEstTelephone.mockReturnValue(false) })

    it('arrêt suivant jamais commencé : « Commencer le chantier », et la journée d’Atlas reste dite', async () => {
      const data = journeeRejeu()
      const { container } = monterTelephone(data)
      expect(await screen.findByRole('region', { name: 'Prochaine intervention' })).toHaveTextContent('Omar Tazi')
      expect(container.querySelector('.ch-journee__or')).toHaveAccessibleName('Commencer le chantier')
      expect(screen.queryByText(/Continuer le chantier/)).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Usine Atlas Plast : journée terminée/ }))
        .toHaveAttribute('href', `/ma-journee/fin-de-journee/${data.stops[1].id}`)
    })

    it('« Plus → Fin de journée » ouvre celle d’Atlas, jamais celle du chantier non commencé', async () => {
      const data = journeeRejeu()
      monterTelephone(data)
      await screen.findByRole('region', { name: 'Prochaine intervention' })
      await userEvent.click(screen.getByRole('button', { name: 'Plus' }))
      expect(await screen.findByRole('link', { name: /Fin de journée/ }))
        .toHaveAttribute('href', `/ma-journee/fin-de-journee/${data.stops[1].id}`)
    })

    it('rien de commencé ni de fini : aucune « Fin de journée » proposée', async () => {
      const data = journeeRejeu()
      monterTelephone({ ...data, stops: data.stops.slice(0, 1) })
      await screen.findByRole('region', { name: 'Prochaine intervention' })
      await userEvent.click(screen.getByRole('button', { name: 'Plus' }))
      await screen.findByRole('button', { name: 'Carte et liste du jour' })
      expect(screen.queryByRole('link', { name: /Fin de journée/ })).not.toBeInTheDocument()
    })

    it('pose de plusieurs jours reprise (jour 2, pas encore parti) : « Continuer le chantier »', async () => {
      const data = journeeRejeu()
      const { container } = monterTelephone({ ...data,
        stops: [{ ...data.stops[0], jour_chantier: { n: 2, total: 4 } }] })
      await screen.findByRole('region', { name: 'Prochaine intervention' })
      expect(container.querySelector('.ch-journee__or')).toHaveAccessibleName('Continuer le chantier')
    })
  })

  it('rejeu P4 n°1 (10) — la liste du jour : TOUS les arrêts, au numéro du repère, l’arrêt fini dit fini', async () => {
    const { container } = (installationsApi.getMaTournee.mockResolvedValue({ data: journeeRejeu() }),
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>))
    await screen.findByRole('region', { name: 'Prochaine intervention' })
    await userEvent.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
    const lignes = [...container.querySelectorAll('.ch-journee__jour-contenu ol > li')].map((li) => li.textContent)
    expect(lignes).toHaveLength(2)
    expect(lignes[0]).toMatch(/^1Omar Tazi/)
    expect(lignes[1]).toMatch(/^2Usine Atlas PlastJournée terminée/)
    expect(lignes[1]).not.toMatch(/Sur site/)
    // Seul Atlas est géolocalisé : son repère porte le même « 2 ».
    expect(await screen.findByTestId('carte-tournee')).toHaveAttribute('data-numeros', '2')
    // Le repli clavier de la carte ne montre pas son titre interne, sauf au focus.
    expect(css).toMatch(/\.ch-journee__carte \.mapview-keyboard-list:not\(:focus-within\) \{[^}]*clip-path: inset\(50%\)/)
  })

  describe('rejeu P4 n°1 (11) — la fiche ne se rouvre pas toute seule', () => {
    beforeEach(() => sessionStorage.clear())
    afterEach(() => { cleanup(); sessionStorage.clear() })
    const fiche = () => screen.queryByRole('dialog')
    const monter = (data) => {
      installationsApi.getMaTournee.mockResolvedValue({ data })
      return render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    }

    it('fiche d’un arrêt dont la journée est finie : pas rouverte au chargement, et oubliée', async () => {
      const data = journeeRejeu()
      sessionStorage.setItem('mj.activeId', String(data.stops[1].id))
      monter(data)
      await screen.findByRole('region', { name: 'Prochaine intervention' })
      expect(fiche()).not.toBeInTheDocument()
      expect(sessionStorage.getItem('mj.activeId')).toBeNull()
    })

    it('quitter l’écran fiche ouverte : rien ne se rouvre au retour', async () => {
      const data = journeeRejeu({ retour_depot_le: null })
      const vue = monter(data)
      await screen.findByRole('region', { name: 'Maintenant' })
      await userEvent.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
      await userEvent.click(screen.getByRole('button', { name: 'Photo rapide' }))
      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      expect(sessionStorage.getItem('mj.activeId')).toBe(String(data.stops[1].id))
      vue.unmount()
      monter(data)
      await screen.findByRole('region', { name: 'Maintenant' })
      expect(fiche()).not.toBeInTheDocument()
    })

    it('VX105 gardé — rechargement subi pendant la saisie : la fiche en cours revient', async () => {
      const data = journeeRejeu({ retour_depot_le: null })
      sessionStorage.setItem('mj.activeId', String(data.stops[1].id))
      monter(data)
      expect(await screen.findByRole('dialog')).toHaveTextContent('Usine Atlas Plast')
    })
  })

  // Rejeu P4 n°1 (5) — « Sur site depuis 09:12 » pour 08:12Z le 24/12/2026 : le
  // Maroc est à UTC+0 depuis le 20/09/2026. L'heure est celle du Maroc, quel que
  // soit le fuseau du téléphone.
  describe('rejeu P4 n°1 (5) — heure du Maroc', () => {
    const avant = process.env.TZ
    beforeEach(() => { process.env.TZ = 'Asia/Tokyo' })
    afterEach(() => { if (avant === undefined) delete process.env.TZ; else process.env.TZ = avant })
    const carte = async (champs, nom) => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const base = arret(data)
      installationsApi.getMaTournee.mockResolvedValue({
        data: { ...base, stops: base.stops.map((s) => ({ ...s, ...champs })) } })
      render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
      return screen.findByRole('region', { name: nom })
    }

    it('hiver (UTC+0) : 08:12Z se lit 08:12', async () => {
      expect(new Date('2026-12-24T08:12:00Z').getHours()).toBe(17) // le téléphone est bien ailleurs
      expect(await carte({ arrivee_site_le: '2026-12-24T08:12:00Z' }, 'Maintenant'))
        .toHaveTextContent('Sur site depuis 08:12')
    })

    it('été 2026 (UTC+1, avant le décret) : 08:12Z se lit 09:12, retour au dépôt compris', async () => {
      expect(await carte({ retour_depot_le: '2026-07-24T08:12:00Z', journee_terminee_le: '2026-07-24T08:12:00Z' }, 'Journée terminée'))
        .toHaveTextContent('Retour au dépôt à 09:12')
    })
  })

  // ACHT1521 (lot 3) — la journée finie arrête le suivi de position ; un nouveau
  // départ le lendemain le relance ; un arrêt fini ne prive pas le suivant du sien.
  describe('ACHT1521 — suivi GPS et journée finie', () => {
    const watchPosition = vi.fn(() => 1)
    const DEPART = '2026-12-22T07:30:00Z'
    const RETOUR = '2026-12-22T17:42:00Z'
    beforeEach(() => {
      // Horloge figée (la date seule : les attentes de Testing Library gardent leurs minuteries).
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T10:00:00Z') })
      localStorage.clear()
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true, value: { watchPosition, clearWatch: vi.fn() } })
    })
    // Démonter AVANT de retirer le mock : `clearWatch` est appelé au démontage.
    afterEach(() => { cleanup(); delete navigator.geolocation; watchPosition.mockClear(); vi.useRealTimers() })
    const ouvrir = async (champs) => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const base = { ...arret(data).stops[0], gps_consentement: 'actif', depart_depot_le: DEPART, retour_depot_le: null }
      installationsApi.getMaTournee.mockResolvedValue({
        data: { ...arret(data), stops: champs.map((c, i) => ({ ...base, id: base.id + i, ...c })) } })
      render(<Provider store={configureStore({ reducer: { auth: (s = { user: { id: 5 }, role: 'normal', permissions: ['installation_voir'] }) => s } })}>
        <MemoryRouter><MaJourneePage /></MemoryRouter></Provider>)
      await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    }
    // React affiche la puce AVANT de lancer l'effet qui ouvre le suivi : attendre l'effet, jamais
    // le lire aussitôt (« 0 appel » une fois sur 150 sous charge).
    const suiviOuvert = async () => {
      const p = await screen.findByTestId('gps-suivi-puce')
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
      expect(p).toHaveTextContent('Suivi actif')
      return p
    }
    // Aucun suivi : constaté une fois l'accord lu et ses effets passés, sinon l'essai ne prouve rien.
    const aucunSuivi = async () => {
      await waitFor(() => expect(installationsApi.getMonConsentementGps).toHaveBeenCalled())
      await act(async () => {})
      expect(screen.queryByTestId('gps-suivi-puce')).toBeNull()
      expect(watchPosition).not.toHaveBeenCalled()
    }

    it('journée finie (retour noté, jour 2 sur 4) : aucun suivi, aucune puce', async () => {
      await ouvrir([{ retour_depot_le: RETOUR, journee_terminee_le: RETOUR }])
      await aucunSuivi()
    })

    // Horloges décalées : le retour est noté AVANT l'heure du départ et de l'arrivée. L'écran lit l'état servi.
    const decale = (reste = {}) => ({
      statut: 'sur_site', depart_depot_le: '2026-12-23T07:30:00Z', arrivee_site_le: '2026-12-23T08:12:00Z',
      retour_depot_le: '2026-12-23T02:37:00Z', journee_terminee_le: '2026-12-23T02:37:00Z',
      suivi_arrete_le: '2026-12-23T02:37:00Z', jour_chantier: { n: 2, total: 4 }, ...reste,
    })
    it('journée finie servie, retour noté avant l’arrivée : aucune position, et l’écran la dit terminée', async () => {
      await ouvrir([decale()])
      await aucunSuivi()
      expect(document.body).toHaveTextContent('Journée terminée')
      expect(document.body).toHaveTextContent('Retour au dépôt à 02:37')
      expect(document.body).not.toHaveTextContent(/Maintenant|Sur site depuis|Continuer le chantier/)
    })
    it('deux arrêts : finir l’un ne ferme pas l’autre, même quand le serveur n’y relève plus la position', async () => {
      await ouvrir([decale(), decale({ client_nom: 'Second client', retour_depot_le: null, journee_terminee_le: null })])
      await aucunSuivi()
      expect(document.body).toHaveTextContent('Maintenant')
      expect(document.body).toHaveTextContent('Sur site depuis 08:12')
    })
    it('à l’ouverture, les positions gardées après la fin servie ne partent pas ; celles d’avant partent', async () => {
      const point = (iso) => ({ lat: 1, lng: 1, accuracy_m: 5, captured_at: iso })
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const avant = point('2026-12-23T02:30:00.000Z')
      localStorage.setItem(`gps-tampon-5-${data.stops[0].id}`, JSON.stringify([avant, point('2026-12-23T08:00:00.000Z')]))
      installationsApi.pingPositionsBatch.mockClear()
      await ouvrir([decale()])
      await waitFor(() => expect(installationsApi.pingPositionsBatch).toHaveBeenCalled())
      expect(installationsApi.pingPositionsBatch.mock.calls).toEqual([[data.stops[0].id, [avant]]])
    })

    it('arrêt reporté après un retour : ouvert, et l’heure d’arrivée d’un autre jour ne se dit pas', async () => {
      await ouvrir([decale({ arrivee_site_le: '2026-12-22T08:12:00Z', retour_depot_le: RETOUR, journee_terminee_le: null, suivi_arrete_le: null })])
      await suiviOuvert()
      expect(document.body).toHaveTextContent('Maintenant')
      expect(document.body).not.toHaveTextContent(/08:12|Journée terminée/)
    })
    it('lendemain, arrêt du jour sans retour : le suivi repart', async () => {
      await ouvrir([{ jour_chantier: { n: 3, total: 4 } }])
      await suiviOuvert()
    })

    it('lendemain, MÊME arrêt repris (départ après le retour de la veille) : le suivi repart', async () => {
      await ouvrir([{ retour_depot_le: RETOUR, depart_depot_le: '2026-12-23T07:30:00Z' }])
      await suiviOuvert()
    })

    // Verdict du tour 2 — la position était encore relevée après « Terminer la journée ».
    it('dernier jour, retour noté sans « Terminée » : plus aucun relevé', async () => {
      await ouvrir([{ retour_depot_le: RETOUR, journee_terminee_le: RETOUR, jour_chantier: { n: 4, total: 4 } }])
      await aucunSuivi()
    })
    it('journée terminée sur ce téléphone, retour pas encore reçu par le serveur : plus aucun relevé', async () => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      noterJourneeTerminee({ id: data.stops[0].id, depart_depot_le: DEPART })
      try {
        await ouvrir([{}])
        await aucunSuivi()
      } finally { localStorage.clear() }
    })

    it('premier arrêt fini, second en route : c’est le second qui est suivi', async () => {
      await ouvrir([{ retour_depot_le: RETOUR, journee_terminee_le: RETOUR },
        { statut: 'en_route', installation_reference: 'CH-SECOND' }])
      const p = await suiviOuvert()
      expect(p.getAttribute('title')).toContain('CH-SECOND')
    })
  })

  // ACHT1516 (lot 3, écart 7) — « Appeler le client » lit la clé `contact_site`
  // du contrat `ma_tournee_journee.json` (branche serveur du lot 3 : `exemple`,
  // `exemple_contact_refuse`) ; les objets ci-dessous en reprennent la forme.
  describe('ACHT1516 — contact du site', () => {
    const avecContact = (data, contact_site) => ({
      ...arret(data), stops: arret(data).stops.map((s) => ({ ...s, contact_site, contact_site_telephone: null })) })
    const carte = async (data) => {
      installationsApi.getMaTournee.mockResolvedValue({ data })
      render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
      return screen.findByRole('region', { name: 'Maintenant' })
    }

    it('contactSite : le serveur décide (peut_appeler), repli sur l’ancienne clé si absente', () => {
      expect(contactSite({ contact_site: { nom: 'M. Atlas', telephone: '0612345678', peut_appeler: true, motif: null } }))
        .toEqual({ href: 'tel:0612345678', motif: null, manque: false })
      expect(contactSite({ contact_site: { nom: 'M. Atlas', telephone: '0612345678', peut_appeler: false, motif: 'Contact refusé' } }))
        .toEqual({ href: null, motif: 'Contact refusé', manque: false })
      expect(contactSite({ contact_site: { nom: 'M. Atlas', telephone: null, peut_appeler: false, motif: null } }))
        .toEqual({ href: null, motif: null, manque: true })
      expect(contactSite({ contact_site: null, contact_site_telephone: '0600000000' }).href).toBeNull()
      expect(contactSite({ contact_site_telephone: '+212 6 12 34 56 78' }).href).toBe('tel:+212612345678')
    })

    it('téléphone servi et appel permis : bouton « Appeler le client »', async () => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const c = await carte(avecContact(data, { nom: 'M. Atlas', telephone: '0612345678', peut_appeler: true, motif: null }))
      expect(within(c).getByRole('link', { name: 'Appeler le client, Usine Atlas Plast' }))
        .toHaveAttribute('href', 'tel:0612345678')
    })

    it('personne opposée : aucun lien d’appel, la phrase du refus telle quelle', async () => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const motif = 'Contact refusé : la personne a demandé à ne plus être contactée'
      const c = await carte(avecContact(data, { nom: 'M. Atlas', telephone: null, peut_appeler: false, motif }))
      expect(within(c).queryByRole('link', { name: /Appeler/ })).not.toBeInTheDocument()
      expect(within(c).getByText(motif)).toBeInTheDocument()
      const bouton = within(c).getByRole('button', { name: 'Appeler le client' })
      expect(bouton).toBeDisabled()
      expect(bouton).toHaveAccessibleDescription(motif)
    })

    it('contact sans téléphone : « à renseigner », pas de bouton ; aucun contact : rien', async () => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const c = await carte(avecContact(data, { nom: 'M. Atlas', telephone: null, peut_appeler: false, motif: null }))
      expect(within(c).getByText(/Téléphone : à renseigner/)).toBeInTheDocument()
      expect(within(c).queryByRole('link', { name: /Appeler/ })).not.toBeInTheDocument()
    })
  })

  it('le bouton or ouvre l\u2019écran « Sur le toit » de l\u2019intervention courante', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    const Toit = () => <p>Sur le toit n° {useParams().id}</p>
    const { container } = render(
      <MemoryRouter initialEntries={['/ma-journee']}>
        <Routes>
          <Route path="/ma-journee" element={<MaJourneePage />} />
          <Route path="/ma-journee/sur-le-toit/:id" element={<Toit />} />
        </Routes>
      </MemoryRouter>)
    await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    await userEvent.click(container.querySelector('.ch-journee__or'))
    expect(await screen.findByText(`Sur le toit n° ${data.stops[0].id}`)).toBeInTheDocument()
  })

  it('fix-tel S1 — la journée complète (aide, carte, positions) est rangée derrière UN accès', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    const acces = screen.getByRole('button', { name: 'Carte et liste du jour' })
    expect(acces).toHaveAttribute('aria-expanded', 'false')
    // Ni bandeau d'astuces, ni seconde page « Ma journée » sous le chantier en cours.
    expect(screen.queryByText('Voici vos interventions du jour.')).not.toBeInTheDocument()
    expect(screen.queryByTestId('mes-positions-du-jour')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Photo rapide' })).not.toBeInTheDocument()
    await userEvent.click(acces)
    expect(acces).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('mes-positions-du-jour')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Photo rapide' })).toBeInTheDocument()
  })

  it('fin-tel — le pli n’a ni second titre « Ma journée » ni visite guidée, même sur demande', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    await userEvent.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
    expect(screen.queryByRole('heading', { name: 'Ma journée' })).not.toBeInTheDocument()
    expect(screen.queryByText('Voici vos interventions du jour.')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Revoir la visite guidée' })).not.toBeInTheDocument()
  })

  const routes = (cible) => (
    <MemoryRouter initialEntries={['/ma-journee']}>
      <Routes>
        <Route path="/ma-journee" element={<MaJourneePage />} />
        <Route path="/ma-journee/sur-le-toit/:id" element={<p>Sur le toit n° {cible}</p>} />
        <Route path="/chantiers/demandes-achat" element={<p>Demande d’achat {cible}</p>} />
      </Routes>
    </MemoryRouter>)
  const Lieu = () => { const p = useParams(); return <>{p.id ?? window.location.search}</> }

  it('fid-tel-2 — « Photos du jour » ouvre les photos du chantier SUR l’écran', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    render(routes(<Lieu />))
    await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    await userEvent.click(screen.getByRole('button', { name: /Photos du jour/ }))
    expect(await screen.findByRole('dialog', { name: 'Photos du jour' })).toBeInTheDocument()
    expect(installationsApi.getPhotos).toHaveBeenCalledWith(data.stops[0].id, expect.anything())
    expect(screen.queryByText(/Sur le toit n°/)).not.toBeInTheDocument()
  })

  it('D-CHL5-75 — « Photos du jour » : sans sécurité signée, la photo attend et dit pourquoi', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    installationsApi.getSafety.mockResolvedValueOnce({ data: { signe: false, items: [] } })
    installationsApi.getPhotos.mockResolvedValueOnce({ data: { autres: [], obligatoires_manquants: [],
      groupes: { pendant: [{ cle: 'rails', libelle: 'Rails', obligatoire: true, photos: [] }] } } })
    render(routes(<Lieu />))
    await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    await userEvent.click(screen.getByRole('button', { name: /Photos du jour/ }))
    const volet = await screen.findByRole('dialog', { name: 'Photos du jour' })
    expect(await within(volet).findByText('Photo possible une fois la sécurité signée.')).toBeInTheDocument()
    for (const nom of [/Photo$/, /Rafale$/, /Caméra$/]) expect(within(volet).getByRole('button', { name: nom })).toBeDisabled()
  })

  it('fid-tel-2 — la ligne « Check-list » ouvre la check-list du chantier de l’arrêt', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    render(routes(<Lieu />))
    const afaire = await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    await userEvent.click(within(afaire).getByRole('button', { name: /Check-list/ }))
    expect(await screen.findByRole('dialog', { name: 'Check-list' })).toBeInTheDocument()
    expect(installationsApi.getChecklist).toHaveBeenCalledWith(12)
  })

  it('fid-tel-2 (D-CHL5-19) — le nom de l’arrêt mène à « Sur le toit » de cet arrêt, pas au bureau', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    render(routes(<Lieu />))
    const maintenant = await screen.findByRole('region', { name: 'Maintenant' })
    await userEvent.click(within(maintenant).getByRole('button', { name: 'Usine Atlas Plast' }))
    expect(await screen.findByText(`Sur le toit n° ${data.stops[0].id}`)).toBeInTheDocument()
  })

  it('fid-tel-2 — « À charger demain » résume en une ligne au-delà de deux lignes', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    const [a, b] = data.demain.a_charger
    const charge = [a, b, { designation: 'Onduleur 50 kW', quantite: 1 }, { designation: 'Câble 6 mm²', quantite: 200 }]
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...arret(data), demain: { ...data.demain, a_charger: charge } } })
    toutEnStock(data.demain, charge)
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    const ensuite = await screen.findByRole('region', { name: 'Ensuite' })
    expect(await within(ensuite).findByText(
      `${a.quantite} panneaux 550 Wc, ${b.quantite} rails de fixation et 2 autres`)).toBeInTheDocument()
    expect(ensuite).not.toHaveTextContent('Onduleur')
    expect(within(ensuite).getByRole('link', { name: 'Voir la liste' })).toHaveAttribute('href', '/chantiers/materiel')
  })

  it('fix-tel S2 — « Numéros de série » ouvre la saisie des séries SUR l’écran', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    render(routes(<Lieu />))
    await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    await userEvent.click(screen.getByRole('button', { name: /Numéros de série/ }))
    const volet = await screen.findByRole('dialog', { name: 'Numéros de série' })
    expect(within(volet).getByText(/même sans réseau/)).toBeInTheDocument()
    // Toujours sur Ma journée (sous la feuille modale) : aucune navigation.
    expect(screen.getByText('À faire sur ce chantier')).toBeInTheDocument()
  })

  it('fin-tel — « Il me manque du matériel » : feuille SUR l’écran, aucun prix, même route de création', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    // Deux lectures : la liste gardée sur le téléphone à l'ouverture (B11), puis la feuille.
    const liste = { data: { materiel: [{ id: 7, designation: 'Rail de fixation', quantite_requise: 8, quantite_manquante: 2 }] } }
    installationsApi.getPreparation.mockResolvedValueOnce(liste).mockResolvedValueOnce(liste)
    installationsApi.createDemandeAchat.mockResolvedValue({ data: { id: 41 } })
    installationsApi.createDemandeAchatLigne.mockResolvedValue({ data: { id: 1 } })
    installationsApi.soumettreDemandeAchat.mockResolvedValue({ data: {} })
    render(routes(<Lieu />))
    await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    await userEvent.click(screen.getByRole('button', { name: /Il me manque du matériel/ }))
    const feuille = await screen.findByRole('dialog', { name: 'Il me manque du matériel' })
    // Comportement gelé : aucun champ ni mot de prix dans la feuille.
    expect(feuille.textContent).not.toMatch(/prix|montant|co[uû]t|MAD|DH\b|€/i)
    for (const champ of within(feuille).queryAllByRole('spinbutton')) {
      expect(champ).toHaveAccessibleName('Quantité')
    }
    // Chantier et intervention déjà renseignés ; jamais la page bureau.
    expect(within(feuille).getByText('Chantier')).toBeInTheDocument()
    expect(screen.queryByText(/Demande d’achat/)).not.toBeInTheDocument()
    await userEvent.selectOptions(
      await within(feuille).findByRole('combobox', { name: 'Choisir dans le matériel du chantier' }), '7')
    expect(within(feuille).getByRole('textbox', { name: 'Désignation' })).toHaveValue('Rail de fixation')
    expect(within(feuille).getByRole('spinbutton', { name: 'Quantité' })).toHaveValue(2)
    await userEvent.click(within(feuille).getByRole('button', { name: /Envoyer la demande/ }))
    await waitFor(() => expect(installationsApi.soumettreDemandeAchat).toHaveBeenCalledWith(41))
    expect(installationsApi.createDemandeAchat).toHaveBeenCalledWith(expect.objectContaining({
      chantier: 12, objet: `Besoin non prévu — intervention #${data.stops[0].id}` }))
    const ligne = installationsApi.createDemandeAchatLigne.mock.calls[0][0]
    expect(ligne).toEqual({ demande: 41, designation: 'Rail de fixation', quantite: 2 })
    expect(ligne).not.toHaveProperty('prix_estime')
    expect(await screen.findByText(/Demande de matériel envoyée/)).toBeInTheDocument()
  })

  it('fin-tel — « Annuler » referme la feuille et laisse sur Ma journée', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    render(routes(<Lieu />))
    await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    await userEvent.click(screen.getByRole('button', { name: /Il me manque du matériel/ }))
    const feuille = await screen.findByRole('dialog', { name: 'Il me manque du matériel' })
    await userEvent.click(within(feuille).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText('À faire sur ce chantier')).toBeInTheDocument()
    expect(installationsApi.createDemandeAchat).not.toHaveBeenCalled()
  })

  it('fin-tel — hors ligne, la feuille le dit et n’envoie rien', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    const enLigne = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      render(routes(<Lieu />))
      await screen.findByRole('region', { name: 'À faire sur ce chantier' })
      await userEvent.click(screen.getByRole('button', { name: /Il me manque du matériel/ }))
      const feuille = await screen.findByRole('dialog', { name: 'Il me manque du matériel' })
      expect(within(feuille).getByText(/demande du réseau/)).toBeInTheDocument()
      expect(within(feuille).getByRole('button', { name: /Envoyer la demande/ })).toBeDisabled()
      expect(installationsApi.createDemandeAchat).not.toHaveBeenCalled()
    } finally { enLigne.mockRestore() }
  })

  it('lot 3, écart 6 — sans préparation : « à renseigner » ET le lien « Voir la liste » ; pas de départ inventé', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({
      data: { ...arret(data), demain: { ...data.demain, a_charger: null, heure_depart_depot: null } } })
    // Tour 5 — l'écran Matériel, lu, ne dit rien non plus pour demain : là, la donnée est absente.
    installationsApi.getChantiersMateriel.mockResolvedValue({ data: exempleContrat('installations', 'chantiers_materiel', 'exemple_vide') })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    const ensuite = await screen.findByRole('region', { name: 'Ensuite' })
    expect(await within(ensuite).findByText('à renseigner')).toBeInTheDocument()
    expect(within(ensuite).getByRole('link', { name: 'Voir la liste' })).toHaveAttribute('href', '/chantiers/materiel')
    // ACHT1515 — aucune heure de départ n'est inventée : la ligne est omise.
    expect(ensuite).not.toHaveTextContent('Départ du dépôt')
  })

  it.each([['servie', '06:45'], ['null', null], ['clé absente', undefined]])(
    'ACHT1515 — heure de départ de demain, %s : la ligne n’existe que si l’heure est servie', async (_cas, heure) => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const demain = { ...data.demain, heure_depart_depot: heure }
      if (heure === undefined) delete demain.heure_depart_depot
      installationsApi.getMaTournee.mockResolvedValue({ data: { ...arret(data), demain } })
      render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
      const ensuite = await screen.findByRole('region', { name: 'Ensuite' })
      const ligne = ensuite.querySelector('.ch-journee__ligne--demain .ch-journee__petit')
      if (heure) expect(ligne).toHaveTextContent(/^Départ du dépôt à 06:45$/)
      else {
        expect(ligne).toBeNull()
        expect(ensuite).not.toHaveTextContent('Départ')
      }
      expect(ensuite.querySelector('.ch-journee__demain')).toBeInTheDocument()
      expect(ensuite).toHaveTextContent('À charger demain matin')
    })

  it('ACHT1515 — aucune intervention demain : pas de ligne de départ', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...arret(data), demain: null } })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    expect(await screen.findByRole('region', { name: 'Ensuite' })).not.toHaveTextContent('Départ')
  })

  it('sans donnée : « à renseigner », jamais un zéro inventé', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee', 'exemple_sans_donnee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

    const afaire = await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    expect(within(afaire).getByText('à renseigner')).toBeInTheDocument()
    const maintenant = screen.getByRole('region', { name: 'Maintenant' })
    expect(within(maintenant).getByText('à renseigner')).toBeInTheDocument()
    expect(within(maintenant).queryByText(/0 \/ 0/)).not.toBeInTheDocument()
    expect(maintenant).not.toHaveTextContent(/jour \d/) // jour_chantier null : rien d'inventé
    expect(within(screen.getByRole('region', { name: 'Ensuite' }))
      .getByText('Aucune intervention prévue demain')).toBeInTheDocument()
  })

  it('ACHT1342 — sur téléphone, « Fin de journée » passe dans « Plus » ; la carte prend le site', async () => {
    useEstTelephone.mockReturnValue(true)
    try {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
      const auth = { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }
      const { container } = render(
        <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
          <MemoryRouter initialEntries={['/ma-journee']}><MaJourneePage /></MemoryRouter>
        </Provider>)
      await screen.findByRole('region', { name: 'Maintenant' })
      expect(screen.queryByRole('button', { name: /Fin de journée/ })).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Plus' }))
      expect(await screen.findByRole('link', { name: /Fin de journée/ }))
        .toHaveAttribute('href', `/ma-journee/fin-de-journee/${data.stops[0].id}`)
      // ACHT1341 (lot 3, écart 1) — le pli « Carte et liste du jour » (absent de
      // la maquette) ne prend aucune place au premier écran du téléphone : il
      // s'ouvre depuis « Plus », sous le chantier. Rien n'est retiré.
      expect(container.querySelector('.ch-journee__jour')).toBeNull()
      await userEvent.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Plus' })).not.toBeInTheDocument())
      expect(container.querySelector('.ch-journee__jour')).not.toBeNull()
      expect(screen.getByRole('button', { name: 'Carte et liste du jour' }))
        .toHaveAttribute('aria-expanded', 'true')
      // L'arrêt sans gps_lat porte site_lat : la carte du jour le place.
      expect(await screen.findByTestId('carte-tournee')).toHaveTextContent('1 repère')
      expect(container.querySelector('[data-testid="tournee-sans-gps"]')).toBeNull()
      expect(screen.getByRole('button', { name: 'Photo rapide' })).toBeInTheDocument()
    } finally {
      useEstTelephone.mockReturnValue(false)
    }
  })
})

describe('MaJourneePage — verdict P4 n°1', () => {
  const chantier = async (champs = {}) => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    const stop = { ...data.stops[0], client_nom: 'Usine Atlas Plast', site_ville: 'Mohammedia', installation: 12,
      statut: 'sur_site', annulee: false, retour_depot_le: null,
      checklist: { faits: 6, total: 11 }, series: { ...data.stops[0].series, faits: 96, total: 222 } }
    stop.bilan_du_jour = { ...stop.bilan_du_jour, photos: 6 }
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, stops: [stop], ...champs } })
    return { stop, data }
  }
  const files = () => import('../../features/installations/offline/fieldOutbox')
  const reseau = () => import('../../lib/sondeReseau')
  const cache = async () => (await import('../../features/offlinesync/readCache')).readCache
  const rendre = () => render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
  const compte = () => screen.getByRole('region', { name: 'Maintenant' }).querySelector('.ch-journee__ck-val')

  beforeEach(async () => {
    sessionStorage.clear()
    const { fieldOutbox, binaryOutbox } = await files()
    await fieldOutbox.clear(); await binaryOutbox.clear()
    await (await cache()).vider()
  })
  afterEach(async () => {
    cleanup()
    const { fieldOutbox, binaryOutbox } = await files()
    await fieldOutbox.clear(); await binaryOutbox.clear()
    ;(await reseau()).publierEtatReseau(true)
    installationsApi.getChecklist.mockImplementation(() => Promise.reject(new Error('non mocké')))
  })

  it('(1) hors ligne : dit dans l’en-tête, sans bandeau ; la puce reste courte, le prénom entier', async () => {
    await chantier()
    const { fieldOutbox, FIELD_OPS } = await files()
    for (const cle of ['a', 'b', 'c']) {
      await fieldOutbox.enqueue(FIELD_OPS.COCHER_CHECKLIST, { chantier: 12, cle, fait: true })
    }
    ;(await reseau()).publierEtatReseau(false)
    const { container } = rendre()
    expect(await screen.findByRole('button', { name: '3 à envoyer' })).toHaveAttribute('data-etat', 'attente')
    expect(container.querySelector('.ch-journee__date')).toHaveTextContent(/^Hors ligne · \S+ \d+ \S+$/)
    expect(css).toMatch(/\.layout:has\(\.ch-journee\) > \.layout-main > \[role="status"\]\.bg-warning \{ display: none; \}/)
  })

  it('(G2) ouverte avec du réseau, la check-list s’ouvre ensuite sans réseau, jamais ouverte avant', async () => {
    const { stop } = await chantier()
    installationsApi.getChecklist.mockResolvedValue({ data: { completion: 0, items: [
      { id: 1, cle: 'a', libelle: 'Structure fixée', fait: false, photos_count: 0 }] } })
    rendre()
    await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    const garde = await cache()
    await waitFor(async () => expect(await garde.get('checklist', stop.installation)).not.toBeNull())
    expect(installationsApi.getChecklist).toHaveBeenCalledWith(stop.installation, { suppressErrorToast: true })
    installationsApi.getChecklist.mockRejectedValue(new Error('Network Error'))
    await userEvent.click(screen.getByRole('button', { name: /^Check-list/ }))
    const feuille = await screen.findByRole('dialog', { name: 'Check-list' })
    expect(await within(feuille).findByRole('checkbox', { name: 'Structure fixée' })).toBeInTheDocument()
    expect(within(feuille).queryByText(/indisponible/)).not.toBeInTheDocument()
  })

  it('(G3) les comptes comprennent les saisies en attente, puis la tournée est relue après l’envoi', async () => {
    const { stop } = await chantier()
    const { fieldOutbox, binaryOutbox, BINARY_OPS, FIELD_OPS } = await files()
    const { notifyOfflineOutboxChange } = await import('../../lib/offlineOutbox')
    rendre()
    await waitFor(() => expect(compte()).toHaveTextContent('6 / 11'))
    const coche = (cle, fait) => fieldOutbox.enqueue(FIELD_OPS.COCHER_CHECKLIST, { chantier: 12, cle, fait })
    await coche('a', true); await coche('b', true); await coche('c', true)
    await coche('d', true); await coche('d', false) // cochée puis décochée : rien
    await fieldOutbox.enqueue(FIELD_OPS.COCHER_CHECKLIST, { chantier: 99, cle: 'z', fait: true }) // autre chantier
    await fieldOutbox.enqueue(FIELD_OPS.SERIAL, { intervention: stop.id, numero_serie: 'SN1' })
    await binaryOutbox.enqueue(BINARY_OPS.PHOTO_INTERVENTION, { intervention: stop.id, slot: 'toit' },
      { bytes: new ArrayBuffer(4), name: 'p.jpg', type: 'image/jpeg' })
    notifyOfflineOutboxChange()
    await waitFor(() => expect(compte()).toHaveTextContent('9 / 11'))
    const afaire = screen.getByRole('region', { name: 'À faire sur ce chantier' })
    expect([...afaire.querySelectorAll('.ch-journee__valeur')].map((v) => v.textContent))
      .toEqual(['7prises', '2points restants', '97sur 222'])

    const lectures = installationsApi.getMaTournee.mock.calls.length
    await fieldOutbox.clear(); await binaryOutbox.clear()
    notifyOfflineOutboxChange()
    await waitFor(() => expect(installationsApi.getMaTournee.mock.calls.length).toBe(lectures + 1))
  })

  it('(G5) toucher « Tout est envoyé » dit ce qu’il en est', async () => {
    await chantier()
    rendre()
    const puce = await screen.findByRole('button', { name: 'Tout est envoyé' })
    expect(puce).toHaveAttribute('data-etat', 'tout')
    expect(puce.querySelector('svg')).toHaveClass('lucide-check')
    await userEvent.click(puce)
    const feuille = await screen.findByRole('dialog', { name: 'Envoi au bureau' })
    expect(within(feuille).getByText(/rien n’attend sur ce téléphone/)).toBeInTheDocument()
  })

  it('(2) la puce GPS est dans « À faire sur ce chantier », plus dans « Ensuite »', async () => {
    const { data } = await chantier()
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, stops: [
      { ...data.stops[0], statut: 'sur_site', annulee: false, gps_consentement: 'actif', retour_depot_le: null }] } })
    rendre()
    const puce = await screen.findByTestId('gps-suivi-puce')
    expect(screen.getByRole('region', { name: 'À faire sur ce chantier' })).toContainElement(puce)
    expect(within(puce).getByRole('button', { name: /Pourquoi \?/ })).toBeInTheDocument()
    expect(css).toMatch(/gps-suivi-puce'\] button \{[^}]*min-height: 48px/)
  })

  it('(3) sans heure de départ, la seconde ligne est libre : le jour s’abrège, un nom long y passe', async () => {
    const { data } = await chantier()
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...data,
      demain: { ...data.demain, client_nom: 'Usine Atlas Plast', heure_depart_depot: null } } })
    rendre()
    const ensuite = await screen.findByRole('region', { name: 'Ensuite' })
    expect(ensuite.querySelector('.ch-journee__demain')).toHaveAttribute('data-deux-lignes')
    expect(ensuite).toHaveTextContent(/Demain [a-z]{3}\. \d+ · Usine Atlas Plast, jour 3/)
    expect(css.slice(css.indexOf('.ch-journee__demain[data-deux-lignes] {')).split('}')[0]).toMatch(/white-space: normal/)
  })

  it('tour 2 (G5) — hors réseau, « Demain » et « À charger » gardent leur dernière valeur', async () => {
    const { data } = await chantier()
    const demain = { ...data.demain, client_nom: 'Usine Atlas Plast', heure_depart_depot: '07:30',
      a_charger: [{ quantite: 60, designation: 'panneau 550 Wc' }] }
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, demain } })
    toutEnStock(demain)
    const garde = await cache()
    const { unmount } = rendre()
    await waitFor(async () => expect(await garde.get('demain', todayLocalIso())).not.toBeNull())
    unmount()
    installationsApi.getMaTournee.mockRejectedValue(new Error('Network Error'))
    rendre()
    expect(await screen.findByTestId('bandeau-hors-ligne')).toBeInTheDocument()
    const ensuite = screen.getByRole('region', { name: 'Ensuite' })
    expect(ensuite).toHaveTextContent(/Demain .*Usine Atlas Plast/)
    expect(ensuite).toHaveTextContent('Départ du dépôt à 07:30')
    expect(ensuite).toHaveTextContent('60 panneaux 550 Wc')
    expect(ensuite).not.toHaveTextContent('à renseigner')
    cleanup()
    // Au téléphone, l'âge de la copie se dit dans la ligne de la date, sans bandeau.
    useEstTelephone.mockReturnValue(true)
    try {
      const store = configureStore({ reducer: { auth: (s = { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }) => s } })
      const { container } = render(<Provider store={store}><MemoryRouter><MaJourneePage /></MemoryRouter></Provider>)
      await waitFor(() => expect(container.querySelector('.ch-journee__date')).toHaveTextContent(/données de \d\d:\d\d|Données gardées de \d\d:\d\d/i))
      expect(screen.queryByTestId('bandeau-hors-ligne')).not.toBeInTheDocument()
    } finally { useEstTelephone.mockReturnValue(false) }
  })

  it('tour 2 (G6, G9, G10) — liens lisibles, croix de 48 px, heure des photos entière', () => {
    expect(css).toMatch(/body:has\(\.ch-journee\) \[data-sonner-toaster\]\[data-y-position='top'\] \{ top: 68px; \}/)
    expect(css).toMatch(/__jour-contenu \.text-primary \{ color: var\(--ch-lien\); \}/)
    expect(css.slice(css.indexOf(".ch-notice-gps > button[aria-label='Fermer'] {")).split('}')[0]).toMatch(/width: 48px; height: 48px/)
    expect(css).toMatch(/__series \.max-w-20\.truncate \{[^}]*white-space: normal/)
  })

  it('tour 2 (G1, G2) — les photos et les numéros de série de l’arrêt sont gardés dès l’ouverture, sans message', async () => {
    const { stop } = await chantier()
    const muet = { suppressErrorToast: true }
    const lignes = [{ id: 1, numero_serie: 'SN1' }]
    const attendus = { produits: [{ produit_id: 5, designation: 'Panneau', attendu: 222, releve: 96 }] }
    const photos = { groupes: { avant: [{ cle: 'toit', libelle: 'Toit', photos: [] }] } }
    installationsApi.getSerials.mockResolvedValue({ data: lignes })
    installationsApi.getSerialsAttendus = vi.fn(() => Promise.resolve({ data: attendus }))
    installationsApi.getPhotos.mockResolvedValue({ data: photos })
    rendre()
    const garde = await cache()
    await waitFor(async () => {
      expect((await garde.get('photos', stop.id))?.data).toEqual(photos)
      expect((await garde.get('series', stop.id))?.data).toEqual({ lignes, attendus })
    })
    expect(installationsApi.getMaTournee).toHaveBeenCalledWith(todayLocalIso(), muet)
    for (const lire of ['getPhotos', 'getSerials', 'getSerialsAttendus']) {
      expect(installationsApi[lire]).toHaveBeenCalledWith(stop.id, muet)
    }
  })
})

// ── PEM29 — « Ma prise en main » dans Ma journée (maquette TelJournee) ─────────
describe('MaJourneePage (PEM29 — prise en main)', () => {
  const MOI = '/onboarding/prise-en-main/moi/'
  const vraiGet = api.get.bind(api)
  let lecture
  let post
  beforeEach(() => {
    sessionStorage.clear()
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({
      data: { ...data, stops: data.stops.map((s) => ({ ...s, client_nom: 'Villa Bennani', statut: 'sur_site' })) } })
    lecture = vi.spyOn(api, 'get').mockImplementation((url, config) => (url === MOI
      ? Promise.resolve({ data: exempleContrat('onboarding', 'prise_en_main_moi') })
      : vraiGet(url, config)))
    post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
  })
  afterEach(() => { lecture.mockRestore(); post.mockRestore() })

  const rendre = () => render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
  const carte = () => screen.queryByRole('complementary', { name: 'Ma prise en main' })

  it('la carte est sous le chantier', async () => {
    const user = userEvent.setup()
    rendre()
    const chantier = await screen.findByRole('region', { name: 'Maintenant' })
    const prise = await screen.findByRole('complementary', { name: 'Ma prise en main' })
    expect(chantier.compareDocumentPosition(prise) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(chantier.nextElementSibling).toBe(prise) // juste sous le chantier, comme sur la maquette
    expect(prise).toHaveAttribute('data-variante', 'journee')
    expect(within(prise).getByRole('link', { name: /Le faire maintenant/ })).toHaveAttribute('href', '/crm/relances')
    expect(within(prise).getByRole('link', { name: 'Demander à Salma' })).toBeInTheDocument()
    expect(lecture).toHaveBeenCalledWith(MOI, { suppressErrorToast: true })
    await user.click(within(prise).getByRole('button', { name: 'Plus tard' }))
    expect(post).toHaveBeenCalledWith('/onboarding/prise-en-main/plus-tard/', undefined, { suppressErrorToast: true })
  })

  it('une lecture au montage, pas de relecture sans cause', async () => {
    rendre()
    await screen.findByRole('complementary', { name: 'Ma prise en main' })
    await act(() => new Promise((r) => setTimeout(r, 100)))
    expect(lecture.mock.calls.filter(([url]) => url === MOI)).toHaveLength(1)
  })

  it('un geste fait dans une feuille relit la carte, une seule fois (C05)', async () => {
    installationsApi.ajouterSerial = vi.fn(() => Promise.resolve({ data: {} }))
    installationsApi.getSerialsAttendus = vi.fn(() => Promise.resolve({ data: [] })) // saisie libre
    const lectures = () => lecture.mock.calls.filter(([url]) => url === MOI).length
    const user = userEvent.setup()
    rendre()
    await screen.findByRole('complementary', { name: 'Ma prise en main' })
    await user.click(screen.getByRole('button', { name: /Numéros de série/ }))
    const volet = await screen.findByRole('dialog', { name: 'Numéros de série' })
    await user.type(await within(volet).findByPlaceholderText(/Composant/), 'Onduleur')
    await user.type(within(volet).getByLabelText('N° de série'), 'SN-1')
    await act(() => new Promise((r) => setTimeout(r, 100))) // la feuille a fini de se lire
    const avant = lectures()
    await user.click(within(volet).getByRole('button', { name: /Ajouter le relevé/ }))
    await waitFor(() => expect(lectures()).toBe(avant + 1))
    await act(() => new Promise((r) => setTimeout(r, 100)))
    expect(lectures()).toBe(avant + 1) // ni boucle, ni double lecture
    expect(installationsApi.ajouterSerial).toHaveBeenCalledTimes(1)
  })

  it('ouvrir Ma journée coche son geste, une seule fois', async () => {
    window.dispatchEvent(new Event('taqinor:auth-logout')) // une nouvelle session
    const moi = JSON.parse(JSON.stringify(exempleContrat('onboarding', 'prise_en_main_moi')))
    Object.assign(moi.paliers[0].gestes[0], { cle: 'ouvrir_ma_journee', etat: 'a_faire', fait_le: null })
    lecture.mockImplementation((url, config) => (url === MOI ? Promise.resolve({ data: moi }) : vraiGet(url, config)))
    const ouvertures = () => post.mock.calls.filter(([url]) => url.endsWith('/ouvertures/'))
    rendre()
    await waitFor(() => expect(ouvertures()).toEqual([[
      '/onboarding/prise-en-main/ouvertures/', { cle: 'ouvrir_ma_journee' }, { suppressErrorToast: true }]]))
    cleanup()
    rendre()
    await screen.findByRole('complementary', { name: 'Ma prise en main' })
    await act(() => new Promise((r) => setTimeout(r, 100)))
    expect(ouvertures()).toHaveLength(1)
  })

  it('mur d’accord devant la journée : la preuve d’ouverture ne part qu’après (B4-08)', async () => {
    window.dispatchEvent(new Event('taqinor:auth-logout')) // une nouvelle session
    const moi = JSON.parse(JSON.stringify(exempleContrat('onboarding', 'prise_en_main_moi')))
    Object.assign(moi.paliers[0].gestes[0], { cle: 'ouvrir_ma_journee', etat: 'a_faire', fait_le: null })
    lecture.mockImplementation((url, config) => (url === MOI ? Promise.resolve({ data: moi }) : vraiGet(url, config)))
    const contrat = reponseContrat('installations', 'gps_mon_consentement')
    installationsApi.getMonConsentementGps.mockResolvedValue(contrat)
    installationsApi.accepterConsentementGps.mockResolvedValue({ data: { ...contrat.data, statut: 'actif' } })
    const ouvertures = () => post.mock.calls.filter(([url]) => url.endsWith('/ouvertures/'))
    const user = userEvent.setup()
    rendre()
    await screen.findByTestId('gps-consentement-bloquant')
    await act(() => new Promise((r) => setTimeout(r, 100)))
    expect(ouvertures()).toEqual([])
    await user.click(screen.getByRole('button', { name: /J'ai lu et j'accepte/ }))
    await waitFor(() => expect(ouvertures()).toHaveLength(1))
  })

  it('fonction éteinte pour la société : aucune lecture, aucune carte', async () => {
    const auth = { user: { id: 7 }, role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'], modulesDesactives: ['prise_en_main'] }
    render(<Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
      <MemoryRouter><MaJourneePage /></MemoryRouter></Provider>)
    await screen.findByRole('region', { name: 'Maintenant' })
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(lecture.mock.calls.filter(([url]) => url === MOI)).toEqual([])
    expect(carte()).not.toBeInTheDocument()
  })

  // Au téléphone la coquille de l'écran lit le store (barre du bas) : un Provider.
  const rendreAvecStore = () => {
    const auth = { user: { id: 7 }, role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'], modulesDesactives: [] }
    return render(<Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
      <MemoryRouter><MaJourneePage /></MemoryRouter></Provider>)
  }

  it('au téléphone : « ? Aide » en haut de page ouvre le panneau (B05)', async () => {
    useEstTelephone.mockReturnValue(true)
    try {
      const user = userEvent.setup()
      rendreAvecStore()
      const bouton = await screen.findByRole('button', { name: 'Aide' })
      expect(screen.getByRole('heading', { level: 1 }).closest('header')).toContainElement(bouton)
      await user.click(bouton)
      expect(await screen.findByRole('complementary', { name: 'Aide' })).toBeInTheDocument()
    } finally { useEstTelephone.mockReturnValue(false) }
  })

  // B03 — une seule action dorée par écran : celle de la carte quand elle montre un geste.
  it('carte dépliée : le bouton du chantier n’est plus doré ; repliée, il le redevient', async () => {
    const regles = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'features', 'installations', 'terrain', 'unSeulOr.css'), 'utf8')
    const selecteur = regles.replace(/\/\*[\s\S]*?\*\//g, '').split('{')[0].trim()
    const user = userEvent.setup()
    rendre()
    const prise = await screen.findByRole('complementary', { name: 'Ma prise en main' })
    const bouton = screen.getByRole('button', { name: /(Commencer|Continuer) le chantier/ })
    expect(bouton.matches(selecteur)).toBe(true)
    await user.click(within(prise).getByRole('button', { name: 'Replier Ma prise en main en une ligne' }))
    expect(bouton.matches(selecteur)).toBe(false)
  })

  // « Cocher le matériel » n'avait aucune entrée sur Ma journée (Commencer > Tout le détail > Préparation).
  const materiel = () => {
    const g = exempleContrat('onboarding', 'prise_en_main_registre').gestes.find((x) => x.cle === 'cocher_materiel')
    lecture.mockImplementation((url, config) => (url === MOI
      ? Promise.resolve({ data: { ...exempleContrat('onboarding', 'prise_en_main_moi'), geste_suivant: 'cocher_materiel',
        paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 0, total: 1, gestes: [{ ...g, etat: 'a_faire', fait_le: null }] }] } })
      : vraiGet(url, config)))
  }

  it('matériel à faire : « Matériel à charger » ouvre la préparation ICI, en un toucher', async () => {
    materiel()
    const user = userEvent.setup()
    rendre()
    const rang = await screen.findByRole('button', { name: /Matériel à charger/ })
    expect(rang).toHaveAttribute('data-aide', 'geste-cocher-materiel')
    expect(rang).toHaveAttribute('data-aide-sans-bande') // la carte le dit déjà : pas de seconde invitation
    await user.click(rang)
    const volet = await screen.findByRole('dialog', { name: 'Matériel à charger' })
    await waitFor(() => expect(installationsApi.getPreparation).toHaveBeenCalled())
    expect(volet).toBeInTheDocument()
  })

  it('matériel : « Le faire maintenant » de la carte ouvre la préparation, on est déjà sur Ma journée', async () => {
    materiel()
    const user = userEvent.setup()
    rendre()
    const prise = await screen.findByRole('complementary', { name: 'Ma prise en main' })
    await user.click(within(prise).getByRole('link', { name: /Le faire maintenant/ }))
    expect(await screen.findByRole('dialog', { name: 'Matériel à charger' })).toBeInTheDocument()
  })

  // Z8-2 — un geste demandé depuis un autre écran : Ma journée trouve son lieu, ou le dit.
  const Ou = () => <output data-testid="ou">{useLocation().pathname + useLocation().search}</output>
  const arriverPour = (cle) => render(
    <MemoryRouter initialEntries={[{ pathname: '/ma-journee', state: { viser: { cle, titre: `geste ${cle}`, ancre: `ancre-${cle}` } } }]}>
      <Routes><Route path="/ma-journee" element={<><MaJourneePage /><Ou /></>} /><Route path="*" element={<Ou />} /></Routes>
    </MemoryRouter>)

  it('geste du chantier demandé : le chantier du jour s’ouvre sur sa partie (C02)', async () => {
    arriverPour('signaler_reserve')
    await waitFor(() => expect(screen.getByTestId('ou').textContent)
      .toMatch(/^\/ma-journee\/sur-le-toit\/\d+\?detail=reserves$/))
  })

  it('matériel demandé : la préparation s’ouvre ici', async () => {
    materiel()
    arriverPour('cocher_materiel')
    expect(await screen.findByRole('dialog', { name: 'Matériel à charger' })).toBeInTheDocument()
  })

  it('aucun chantier aujourd’hui : l’écran le dit et donne la suite, sans bouger', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, stops: [] } })
    arriverPour('prendre_photos')
    expect(await screen.findByText(/Aucun chantier dans votre journée aujourd’hui : « geste prendre_photos » se fera sur votre prochain chantier/))
      .toBeInTheDocument()
    expect(screen.getByTestId('ou').textContent).toBe('/ma-journee')
  })

  it('sans geste de matériel à faire : la liste du chantier garde sa forme', async () => {
    lecture.mockImplementation((url, config) => (url === MOI
      ? Promise.resolve({ data: { accorde: false } }) : vraiGet(url, config)))
    rendre()
    await screen.findByRole('region', { name: 'Maintenant' })
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByRole('button', { name: /Matériel à charger/ })).not.toBeInTheDocument()
  })

  it('au téléphone, sans accord : pas de « ? Aide » (B05)', async () => {
    useEstTelephone.mockReturnValue(true)
    lecture.mockImplementation((url, config) => (url === MOI
      ? Promise.resolve({ data: { accorde: false } }) : vraiGet(url, config)))
    try {
      rendreAvecStore()
      await screen.findByRole('region', { name: 'Maintenant' })
      await act(() => new Promise((r) => setTimeout(r, 50)))
      expect(screen.queryByRole('button', { name: 'Aide' })).not.toBeInTheDocument()
    } finally { useEstTelephone.mockReturnValue(false) }
  })

  it('la croix la retire pour la session', async () => {
    const user = userEvent.setup()
    rendre()
    await user.click(await screen.findByRole('button', { name: 'Fermer la prise en main' }))
    expect(carte()).not.toBeInTheDocument()
    cleanup()
    rendre()
    await screen.findByRole('region', { name: 'Maintenant' })
    expect(carte()).not.toBeInTheDocument()
  })

  it('sans accord, aucun changement', async () => {
    const ecran = async (reponse) => {
      lecture.mockImplementation((url, config) => (url === MOI ? reponse() : vraiGet(url, config)))
      const { container } = rendre()
      await screen.findByRole('region', { name: 'Maintenant' })
      await act(() => new Promise((r) => setTimeout(r, 50)))
      expect(carte()).not.toBeInTheDocument()
      // Les identifiants `useId` changent d'un montage à l'autre : ils ne sont pas l'écran.
      const html = container.innerHTML.replace(/(id|aria-\w+)="[^"]*(:r|«)[^"]*"/g, '')
      cleanup()
      return html
    }
    const aujourdHui = await ecran(() => new Promise(() => {}))
    expect(await ecran(() => Promise.reject({ response: { status: 404 } }))).toBe(aujourdHui)
    expect(await ecran(() => Promise.resolve(
      { data: exempleContrat('onboarding', 'prise_en_main_moi', 'exemple_non_accorde') }))).toBe(aujourdHui)
  })
})
