import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, render, screen, waitFor, within, cleanup, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { todayLocalIso } from '../../lib/dateLocale'
import { MemoryRouter, Routes, Route, useLocation, useParams } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { noterJourneeTerminee } from '../../features/installations/terrain/etatJournee'
import MaJourneePage, { contactSite, etatJournee, FinDeJourneePage } from './MaJourneePage'
import ManqueMateriel from '../../features/installations/terrain/ManqueMateriel'
import { readCache } from '../../features/offlinesync/readCache'
import { emitAuthLogout } from '../../providers/session-bridge'
import { publierEtatReseau } from '../../lib/sondeReseau'
import { deLigne } from '../../features/installations/libelleArticle'
import { finDeCoupure, premiereErreurDeLaCoupure } from '../../lib/apiError'

// Lot 3 — la feuille de l'écran, lue comme texte (jsdom ne calcule pas la mise en page).
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'styles', 'chantiers', '67-ma-journee.css'), 'utf8')
import useEstTelephone from '../../hooks/useEstTelephone'

const { precharger } = vi.hoisted(() => ({ precharger: vi.fn() }))
vi.mock('../../router/prefetchMap', () => ({ prefetchRoute: precharger }))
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
import { polyfillResizeObserver } from '../../test/selectNatif'
import { reponseContrat, exempleContrat } from '../../test/fixtures/contractSamples'
import { ouvrirFiche } from './ouvrirFiche.aide'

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
          data: avec(data, { retour_depot_le: '2026-12-22T17:42:00Z' }) }) // jour 2 sur 4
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
        retour_depot_le: '2026-12-22T17:42:00Z', jour_chantier: { n: 4, total: 4 } }))
      const carte = await screen.findByRole('region', { name: 'Retour au dépôt noté' })
      expect(carte).toHaveTextContent(/Retour au dépôt noté\s*à 17:42/)
      expect(carte).not.toHaveTextContent(/depuis/)
      expect(screen.queryByText('Journée terminée')).not.toBeInTheDocument()
      expect(container.querySelector('.ch-journee__or')).toBeNull()
    })

    it('un arrêt fini cède la place au suivant, qui garde son bouton or', async () => {
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const base = arret(data).stops[0]
      const fini = { ...base, retour_depot_le: '2026-12-22T12:05:00Z' }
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

    it('journée finie, GPS refusé : rien à l’écran', async () => {
      refuserGps()
      await ecran({ retour_depot_le: '2026-12-22T17:42:00Z' })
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
  const journeeRejeu = (atlas = { retour_depot_le: RETOUR_ATLAS }) => {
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
      expect(await carte({ retour_depot_le: '2026-07-24T08:12:00Z' }, 'Journée terminée'))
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
      render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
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
      await ouvrir([{ retour_depot_le: RETOUR }])
      await aucunSuivi()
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
      await ouvrir([{ retour_depot_le: RETOUR, jour_chantier: { n: 4, total: 4 } }])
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
      await ouvrir([{ retour_depot_le: RETOUR },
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
    // Ni visite guidée, ni seconde page « Ma journée » sous le chantier en cours.
    expect(screen.queryByTestId('onboarding-terrain')).not.toBeInTheDocument()
    expect(screen.queryByTestId('mes-positions-du-jour')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Photo rapide' })).not.toBeInTheDocument()
    await userEvent.click(acces)
    expect(acces).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('mes-positions-du-jour')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Photo rapide' })).toBeInTheDocument()
  })

  it('fin-tel — le pli n’a ni second titre « Ma journée » ni visite imposée : un lien la propose', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    installationsApi.getMaTournee.mockResolvedValue({ data: arret(data) })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    await screen.findByRole('region', { name: 'À faire sur ce chantier' })
    await userEvent.click(screen.getByRole('button', { name: 'Carte et liste du jour' }))
    expect(screen.queryByRole('heading', { name: 'Ma journée' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('onboarding-terrain')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Revoir la visite guidée' }))
    expect(screen.getByTestId('onboarding-terrain')).toBeInTheDocument()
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
    installationsApi.getPreparation.mockResolvedValueOnce({
      data: { materiel: [{ id: 7, designation: 'Rail de fixation', quantite_requise: 8, quantite_manquante: 2 }] },
    })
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
    expect(await screen.findByRole('button', { name: '3 à envoyer' })).toBeInTheDocument()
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
    await userEvent.click(await screen.findByRole('button', { name: 'Tout est envoyé' }))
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

// Écrans voisins préchargés, même valeur que Matériel, accord GPS une seule fois.
describe('Ma journée — demain, accord GPS et hors ligne', () => {
  const preparer = (stop = {}, demain = {}) => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    const d = { ...data.demain, installation: 105, installations: [105], a_charger: null, heure_depart_depot: null, ...demain }
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, demain: d,
      stops: [{ ...data.stops[0], statut: 'sur_site', annulee: false, retour_depot_le: null, ...stop }] } })
    return d
  }
  const materiel = (jour, equipe) => {
    const { a_charger: a } = exempleContrat('installations', 'chantiers_materiel')
    installationsApi.getChantiersMateriel.mockResolvedValue({
      data: { date: jour, a_charger: { jour, equipes: [{ ...a.equipes[0], installation_id: 105, ...equipe }] } } })
  }
  const rendre = () => render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
  const charge = async () => (await screen.findByRole('region', { name: 'Ensuite' })).querySelector('.ch-journee__charge')

  beforeEach(async () => {
    vi.clearAllMocks(); localStorage.clear(); await readCache.vider()
    installationsApi.getMonConsentementGps.mockResolvedValue({ data: { statut: 'actif' } })
  })
  afterEach(() => { cleanup(); publierEtatReseau(true) })

  it('T4-J1 — en ligne, « Mes chantiers » et « Matériel » sont chargés d’avance ; hors ligne, rien n’est tenté', async () => {
    preparer()
    rendre()
    await waitFor(() => expect(precharger.mock.calls.map(([c]) => c)).toEqual(['/chantiers', '/chantiers/materiel', '/interventions']))
    cleanup(); precharger.mockClear()
    publierEtatReseau(false)
    rendre()
    await screen.findByRole('region', { name: 'Ensuite' })
    expect(precharger).not.toHaveBeenCalled()
  })

  describe('T4-J2 — « À charger demain matin » dit ce que dit l’écran Matériel', () => {
    it('déjà sorti du dépôt ; gardé pour la lecture sans réseau', async () => {
      const d = preparer()
      materiel(d.date, { source: 'deja_sorti', lignes: [] })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Rien, tout est déjà sorti'))
      expect(await charge()).not.toHaveAttribute('data-vide')
      await waitFor(async () => expect((await readCache.get('demain', todayLocalIso()))?.data.materiel).toBeTruthy())
      cleanup()
      installationsApi.getMaTournee.mockRejectedValue(new Error('Network Error'))
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Rien, tout est déjà sorti'))
    })
    it('nomenclature : ses lignes ; aucun article : dit aussi', async () => {
      const d = preparer()
      materiel(d.date, { source: 'nomenclature' })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('60 Panneaux, 4 Rails'))
      cleanup()
      materiel(d.date, { source: 'nomenclature', lignes: [] })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Aucun article listé'))
    })
    it('lu, et rien pour demain : « à renseigner » ; lecture refusée : « Liste non chargée »', async () => {
      const d = preparer()
      for (const [reponse, dit] of [[() => materiel('2020-01-01', {}), 'à renseigner'],
        [() => installationsApi.getChantiersMateriel.mockRejectedValue(new Error('403')), 'Liste non chargée']]) {
        await readCache.vider()
        reponse()
        rendre()
        await waitFor(async () => expect(await charge()).toHaveTextContent(dit))
        expect(d.a_charger).toBeNull()
        cleanup()
      }
    })
    it('préparation du premier chantier : elle garde la main pour lui', async () => {
      const d = preparer({}, { a_charger: [] })
      materiel(d.date, { source: 'preparation' }) // la même liste, sans savoir qu'elle est cochée « chargé »
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Tout est chargé'))
    })
  })

  describe('Tours 5 et 6 — À charger demain matin, chantier par chantier (T5-J1, T6-J1)', () => {
    const RIAD = { equipe_id: 2, installation_id: 9, chantier: 'Riad Fassi — Fès', jour_rang: 1, jour_total: 1, source: 'nomenclature', lignes: [
      { designation: 'Panneau 550 Wc', quantite: 12, unite: 'u', etat: 'a_charger' },
      { designation: 'Onduleur 5 kW', quantite: 1, unite: 'u', etat: 'a_charger' }] }
    const ATLAS = { equipe_id: 1, installation_id: 105, chantier: 'Usine Atlas Plast — Mohammedia', source: 'deja_sorti', lignes: [] }
    const servir = (jour, ...equipes) => installationsApi.getChantiersMateriel.mockResolvedValue({ data: { date: jour, a_charger: { jour, equipes } } })
    const deux = (plus = {}) => preparer({}, { installations: [105, 9], client_nom: 'Usine Atlas Plast', ...plus }).date
    const rangee = async (id) => (await screen.findByRole('region', { name: 'Ensuite' })).querySelector(`[data-chantier="${id}"]`)
    it('deux chantiers demain : chacun sa ligne et SON matériel, jamais celui de l’autre', async () => {
      servir(deux(), ATLAS, RIAD)
      rendre()
      await waitFor(async () => expect(await rangee(9)).toHaveTextContent('12 panneaux 550 Wc, 1 onduleur 5 kW'))
      expect(await rangee(9)).toHaveTextContent('Riad Fassi — Fès')
      expect(await rangee(9)).not.toHaveTextContent('Atlas')
      expect(await rangee(105)).toHaveTextContent('Usine Atlas Plast')
      expect(await rangee(105)).toHaveTextContent('Rien, tout est déjà sorti')
      expect(await rangee(105)).not.toHaveTextContent('panneaux')
      const ensuite = screen.getByRole('region', { name: 'Ensuite' })
      expect(ensuite).not.toHaveTextContent('Départ du dépôt') // aucune heure servie
      expect(ensuite.querySelector('.ch-journee__ligne--depart')).toBeNull()
      expect(screen.getAllByRole('link', { name: 'Voir la liste' })).toHaveLength(1)
    })
    it('deux chantiers demain, heure servie : une seule ligne « Départ du dépôt »', async () => {
      servir(deux({ heure_depart_depot: '07:30' }), ATLAS, RIAD)
      rendre()
      await waitFor(async () => expect(await rangee(9)).toHaveTextContent('12 panneaux 550 Wc'))
      const ensuite = screen.getByRole('region', { name: 'Ensuite' })
      expect(ensuite.querySelector('.ch-journee__ligne--depart')).toHaveTextContent(/^Départ du dépôt à 07:30$/)
      expect(within(ensuite).getAllByText(/Départ du dépôt/)).toHaveLength(1)
    })
    it('préparation du premier et seconde pose : le même article n’est pas additionné entre chantiers', async () => {
      const prep = [{ designation: 'Panneau 550 Wc', quantite: 60 }]
      servir(deux({ a_charger: prep }), { ...ATLAS, source: 'preparation', lignes: [{ ...prep[0], etat: 'a_charger' }] }, RIAD)
      rendre()
      await waitFor(async () => expect(await rangee(9)).toHaveTextContent('12 panneaux 550 Wc'))
      expect(await rangee(105)).toHaveTextContent('60 panneaux 550 Wc')
      expect(screen.getByRole('region', { name: 'Ensuite' })).not.toHaveTextContent('72')
    })
    it('un seul chantier demain : le matériel d’un chantier où l’on ne va pas n’est pas affiché', async () => {
      servir(preparer({}, { installations: [105] }).date, ATLAS, RIAD)
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Rien, tout est déjà sorti'))
      expect(screen.getByRole('region', { name: 'Ensuite' })).not.toHaveTextContent('panneaux')
      expect(await rangee(105)).toBeNull()
    })
    it('liste non lue : l’autre chantier de demain est quand même annoncé', async () => {
      deux()
      installationsApi.getChantiersMateriel.mockRejectedValue(new Error('403'))
      rendre()
      await waitFor(async () => expect(await rangee(105)).toHaveTextContent('Liste non chargée'))
      expect(screen.getByRole('region', { name: 'Ensuite' })).toHaveTextContent('Demain aussi : 1 autre chantier')
    })
    it('article à stock 0 : « Manquant », jamais compté « à charger » — un et deux chantiers', async () => {
      const lignes = [...RIAD.lignes, { designation: 'Batterie 5 kWh', quantite: 2, unite: 'u', etat: 'manquant' }]
      servir(preparer({}, { installations: [105] }).date, { ...RIAD, installation_id: 105, lignes })
      const { container } = rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent(/^12 panneaux 550 Wc, 1 onduleur 5 kW$/))
      const ensuite = screen.getByRole('region', { name: 'Ensuite' })
      expect(ensuite).toHaveTextContent('Manquant : 2 batteries 5 kWh — prévenez le bureau')
      expect(container.querySelector('.ch-journee')).toHaveAttribute('data-serre')
      cleanup()
      servir(deux(), ATLAS, { ...RIAD, lignes })
      rendre()
      await waitFor(async () => expect(await rangee(9)).toHaveTextContent('Manquant : 2 batteries 5 kWh — prévenez le bureau'))
      expect((await rangee(9)).querySelector('.ch-journee__charge')).not.toHaveTextContent('batterie')
      expect(await rangee(105)).not.toHaveTextContent('Manquant')
    })
    it('tout manque : rien n’est dit « à charger »', async () => {
      servir(preparer().date, { ...RIAD, installation_id: 105, lignes: RIAD.lignes.map((l) => ({ ...l, etat: 'manquant' })) })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Rien en stock'))
      expect(screen.getByRole('region', { name: 'Ensuite' })).toHaveTextContent('Manquant : 12 panneaux 550 Wc, 1 onduleur 5 kW')
    })
    it('préparation : l’état vient de la liste du même chantier ; prestation écartée ; Matériel non lu : disponibilité inconnue', async () => {
      const prep = [{ designation: 'Panneau 550 Wc', quantite: 12 }, { designation: 'Onduleur 5 kW', quantite: 1 }, { designation: 'Installation', quantite: 1 }]
      const { date } = preparer({}, { a_charger: prep })
      servir(date, { ...RIAD, installation_id: 105, source: 'preparation', lignes: [RIAD.lignes[0], { ...RIAD.lignes[1], etat: 'manquant' }] })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent(/^12 panneaux 550 Wc$/))
      const ensuite = () => screen.getByRole('region', { name: 'Ensuite' })
      expect(ensuite()).toHaveTextContent('Manquant : 1 onduleur 5 kW — prévenez le bureau')
      expect(ensuite()).not.toHaveTextContent('Installation')
      cleanup(); await readCache.vider()
      installationsApi.getChantiersMateriel.mockRejectedValue(new Error('403'))
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Disponibilité à renseigner'))
      expect(ensuite()).toHaveTextContent('12 panneaux 550 Wc, 1 onduleur 5 kW et 1 autre : disponibilité à renseigner')
    })
    it('deux équipes sur le même chantier : la nomenclature n’est comptée qu’une fois', async () => {
      const e = { ...RIAD, installation_id: 105 }
      servir(preparer().date, e, { ...e, equipe_id: 3 })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('12 panneaux 550 Wc, 1 onduleur 5 kW'))
    })
    it('pendant la lecture : « Chargement… », jamais « à renseigner »', async () => {
      const d = preparer()
      let repond
      installationsApi.getChantiersMateriel.mockReturnValue(new Promise((ok) => { repond = ok }))
      rendre()
      expect(await charge()).toHaveTextContent('Chargement…')
      expect(await charge()).toHaveAttribute('aria-busy', 'true')
      expect(await charge()).not.toHaveTextContent('à renseigner')
      repond({ data: { a_charger: { jour: d.date, equipes: [] } } })
      await waitFor(async () => expect(await charge()).toHaveTextContent('à renseigner'))
      expect(await charge()).not.toHaveAttribute('aria-busy')
    })
  })

  describe('Tour 5 — « Ensuite » (T3-J1) et ouverture (T5-J2)', () => {
    const stops = (...autres) => {
      const d = preparer()
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const base = { ...data.stops[0], jour_chantier: null, annulee: false, retour_depot_le: null, statut: 'a_preparer' }
      installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, demain: { ...d, client_nom: 'Client Demain' }, stops: [
        { ...base, statut: 'sur_site', client_nom: 'Usine Atlas' }, ...autres.map((s, i) => ({ ...base, id: 900 + i, ...s }))] } })
    }
    const lignes = async () => [...(await screen.findByRole('region', { name: 'Ensuite' }))
      .querySelectorAll('.ch-journee__ligne--demain')].map((l) => l.textContent.replace(/\u00a0/g, ' '))
    it('deux arrêts le même jour : le second est annoncé avant demain', async () => {
      stops({ client_nom: 'Omar Tazi' })
      rendre()
      const l = await lignes()
      expect(l).toHaveLength(2)
      expect(l[0]).toBe('Aujourd’hui · Omar Tazi')
      expect(l[1]).toMatch(/^Demain .*Client Demain/)
    })
    it('dans l’ordre de l’heure promise ; sans heure à la suite ; ni annulé ni fini', async () => {
      stops({ client_nom: 'Sans heure' }, { client_nom: 'Après-midi', fenetre_debut: '14:00:00', fenetre_fin: '16:00:00' },
        { client_nom: 'Annulé', annulee: true }, { client_nom: 'Fini', statut: 'terminee' },
        { client_nom: 'Matin', fenetre_debut: '09:30:00' })
      rendre()
      expect((await lignes()).slice(0, -1)).toEqual(['Aujourd’hui · MatinAttendu à 09:30',
        'Aujourd’hui · Après-midiAttendu entre 14:00 et 16:00', 'Aujourd’hui · Sans heure'])
    })
    it('T6-J3 — chantier d’un seul jour : aucun « jour 1 » ; de plusieurs jours : le rang', async () => {
      for (const [total, dit] of [[1, false], [3, true]]) {
        stops({ client_nom: 'Omar Tazi', jour_chantier: { n: 1, total } })
        rendre()
        const [omar] = await lignes()
        expect(/jour 1/.test(omar)).toBe(dit)
        cleanup()
      }
    })
    it('T6-J4 — la ligne d’un arrêt du jour ouvre cet arrêt', async () => {
      stops({ client_nom: 'Omar Tazi' })
      let ou
      const Temoin = () => { ou = useLocation().pathname; return null }
      render(<MemoryRouter><MaJourneePage /><Temoin /></MemoryRouter>)
      await userEvent.click(await screen.findByRole('button', { name: /Aujourd’hui.*Omar Tazi/ }))
      expect(ou).toBe('/ma-journee/sur-le-toit/900')
    })
    it('T6-J2 — au téléphone, « Il me manque du matériel » est dans le pied collant ; forme resserrée dès deux arrêts', async () => {
      useEstTelephone.mockReturnValue(true)
      try {
        for (const [autres, serre] of [[[], false], [[{ client_nom: 'Omar Tazi' }], true]]) {
          stops(...autres)
          const store = configureStore({ reducer: { auth: (e = { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }) => e } })
          const { container } = render(<Provider store={store}><MemoryRouter><MaJourneePage /></MemoryRouter></Provider>)
          const bouton = await screen.findByRole('button', { name: 'Il me manque du matériel' })
          expect(bouton.closest('.ch-journee__zone-or')).not.toBeNull()
          expect(container.querySelector('.ch-journee').hasAttribute('data-serre')).toBe(serre)
          cleanup()
        }
      } finally { useEstTelephone.mockReturnValue(false) }
    })
    it('un seul arrêt : la ligne « Demain » seule, comme la maquette', async () => {
      stops()
      rendre()
      expect(await lignes()).toHaveLength(1)
    })
    it('à l’ouverture : la silhouette de l’écran dès la première image, jusqu’aux données', async () => {
      preparer()
      let repond
      const reponse = await installationsApi.getMaTournee()
      installationsApi.getMaTournee.mockReturnValue(new Promise((ok) => { repond = ok }))
      const { container } = rendre()
      const attente = container.querySelector('.ch-journee__squelette')
      expect(attente).toHaveTextContent('Chargement de vos interventions')
      expect(attente).toHaveAttribute('role', 'status')
      repond(reponse)
      await screen.findByRole('region', { name: 'Ensuite' })
      expect(container.querySelector('.ch-journee__squelette')).toBeNull()
    })
    it.each([[1, '1 photo requise'], [6, '6 photos requises']])('T5-J5 — %i photo(s) : accord écrit', async (n, dit) => {
      stops({ client_nom: 'Omar Tazi', photos_obligatoires_manquantes: n })
      rendre()
      await userEvent.click(await screen.findByRole('button', { name: 'Carte et liste du jour' }))
      expect(await screen.findByText(dit)).toBeInTheDocument()
    })
  })

  describe('T4-J4 et point figé 14 — l’accord GPS : une fois, et jamais pour un autre', () => {
    const accord = { name: /J.ai lu et j.accepte/ }
    const aLire = { name: 'Conditions de géolocalisation' }
    const watchPosition = vi.fn(() => 1)
    beforeEach(() => {
      watchPosition.mockClear()
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition, clearWatch: vi.fn() } })
    })
    afterEach(() => { cleanup(); delete navigator.geolocation })
    const ouvrir = (id) => {
      const auth = { user: { id, first_name: `Compte ${id}` }, role: 'normal', permissions: ['installation_voir'] }
      return render(<main id="contenu"><Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
        <MemoryRouter><MaJourneePage /></MemoryRouter></Provider></main>)
    }
    const repondre = (statut) => installationsApi.getMonConsentementGps.mockResolvedValue({
      data: { ...exempleContrat('installations', 'gps_mon_consentement'), statut } })
    const panne = () => installationsApi.getMonConsentementGps.mockRejectedValue(new Error('Network Error'))
    const aAccepte = async () => { // le compte 1 accepte sur ce téléphone
      preparer({ gps_consentement: 'a_accepter' })
      repondre('a_accepter')
      installationsApi.accepterConsentementGps.mockResolvedValue({
        data: { ...exempleContrat('installations', 'gps_mon_consentement'), statut: 'actif' } })
      const vue = ouvrir(1)
      vue.container.querySelector('#contenu').scrollTo = vi.fn()
      await userEvent.click(await screen.findByRole('button', accord))
      expect(vue.container.querySelector('#contenu').scrollTo).toHaveBeenCalledWith(0, 0)
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole('button', accord)).not.toBeInTheDocument()
      cleanup(); watchPosition.mockClear()
    }

    it('T4-J4 — accord donné, tournée relue encore « a_accepter », puis écran rouvert : aucune seconde notice', async () => {
      await aAccepte() // la tournée, relue après l'accord, dit toujours « a_accepter »
      expect(installationsApi.getMaTournee.mock.calls.length).toBeGreaterThanOrEqual(2)
      repondre('actif')
      ouvrir(1)
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole('button', accord)).not.toBeInTheDocument()
      expect(screen.queryByTestId('gps-notice')).not.toBeInTheDocument()
      expect(screen.queryByTestId('gps-carte-accord')).not.toBeInTheDocument()
      expect(installationsApi.accepterConsentementGps).toHaveBeenCalledTimes(1)
    })

    it('accord donné, rouvert sans réseau par le même compte : rien à redemander, le suivi repart', async () => {
      await aAccepte()
      panne(); installationsApi.getMaTournee.mockRejectedValue(new Error('Network Error'))
      ouvrir(1)
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole('button', accord)).not.toBeInTheDocument()
      expect(screen.queryByRole('status', aLire)).not.toBeInTheDocument()
    })

    // La tournée (lue, ou gardée sur le téléphone) porte l'accord de A : elle ne vaut rien pour B.
    it.each([['tournée lue', true], ['tournée gardée sur le téléphone', false]])(
      'téléphone partagé, %s : A accepte, se déconnecte ; B, sans réponse du serveur, n’est pas suivi', async (_n, lue) => {
        await aAccepte()
        preparer({ gps_consentement: 'actif' })
        repondre('actif')
        ouvrir(1)
        await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
        cleanup(); watchPosition.mockClear()
        emitAuthLogout()
        expect(Object.keys(localStorage).filter((c) => c.includes('gps-accord'))).toEqual([])
        panne()
        if (!lue) installationsApi.getMaTournee.mockRejectedValue(new Error('Network Error'))
        ouvrir(2)
        expect(await screen.findByRole('status', aLire)).toHaveTextContent(/Votre position n.est pas relevée/)
        expect(watchPosition).not.toHaveBeenCalled()
        // Le serveur répond : la notice entière se représente à B.
        repondre('a_accepter')
        await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
        expect(await screen.findByTestId('gps-notice')).toBeInTheDocument()
        expect(watchPosition).not.toHaveBeenCalled()
      })

    it('même sans déconnexion entendue, l’accord de A ne sert pas à B', async () => {
      await aAccepte()
      preparer({ gps_consentement: 'actif' }); panne()
      ouvrir(2)
      expect(await screen.findByRole('status', aLire)).toBeInTheDocument()
      expect(watchPosition).not.toHaveBeenCalled()
    })

    it('A se reconnecte : son accord est redemandé au serveur, pas supposé', async () => {
      await aAccepte()
      emitAuthLogout()
      installationsApi.getMonConsentementGps.mockClear()
      preparer({ gps_consentement: 'actif' }); panne()
      ouvrir(1)
      expect(await screen.findByRole('status', aLire)).toBeInTheDocument()
      expect(installationsApi.getMonConsentementGps).toHaveBeenCalled()
      expect(watchPosition).not.toHaveBeenCalled()
      repondre('actif')
      await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole('status', aLire)).not.toBeInTheDocument()
    })

    it('tant que le serveur n’a pas répondu : aucun relevé', async () => {
      preparer({ gps_consentement: 'actif' })
      let repond
      installationsApi.getMonConsentementGps.mockReturnValue(new Promise((ok) => { repond = ok }))
      ouvrir(2)
      await screen.findByRole('region', { name: 'Ensuite' })
      await act(async () => {})
      expect(watchPosition).not.toHaveBeenCalled()
      repond({ data: { statut: 'actif' } })
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
    })

    it.each(['absent', 'revoque'])('réponse « %s » : la tournée qui dit « actif » n’ouvre aucun suivi', async (statut) => {
      preparer({ gps_consentement: 'actif' }); repondre(statut)
      ouvrir(2)
      await screen.findByTestId(statut === 'absent' ? 'gps-non-active' : 'gps-consentement-retire')
      expect(watchPosition).not.toHaveBeenCalled()
    })
  })

  describe('Tour 7 — hors ligne, un seul état', () => {
    // `premiereErreurDeLaCoupure()` : vrai = la prochaine requête du cadre lèverait « Connexion perdue ».
    beforeEach(finDeCoupure)
    afterEach(() => { finDeCoupure(); vi.restoreAllMocks(); vi.useRealTimers() })
    const muet = Object.assign(new Error('Network Error'), { config: {} })

    it('T4-FIN-2 — le téléphone sans réseau : la coupure est dite par l’écran dès son ouverture', async () => {
      preparer()
      vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
      rendre()
      expect(premiereErreurDeLaCoupure()).toBe(false)
      await screen.findByRole('region', { name: 'Ensuite' })
    })

    it('T4-FIN-2 — réseau perdu sans que le téléphone le sache : la tournée sans réponse suffit, sur les deux écrans', async () => {
      preparer()
      installationsApi.getMaTournee.mockRejectedValue(muet)
      rendre()
      await screen.findByText('Tournée indisponible — vérifiez la connexion')
      expect(premiereErreurDeLaCoupure()).toBe(false)
      cleanup(); finDeCoupure()
      render(<MemoryRouter initialEntries={['/ma-journee/fin-de-journee/3']}><Routes>
        <Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} /></Routes></MemoryRouter>)
      await screen.findByText(/Journée non chargée/)
      expect(premiereErreurDeLaCoupure()).toBe(false)
    })

    it('en ligne, ou refus du serveur : l’écran ne fait taire aucun message', async () => {
      preparer()
      rendre()
      await screen.findByRole('region', { name: 'Ensuite' })
      expect(premiereErreurDeLaCoupure()).toBe(true)
      cleanup(); finDeCoupure(); await readCache.vider()
      installationsApi.getMaTournee.mockRejectedValue({ response: { status: 403 } })
      rendre()
      await screen.findByText('Tournée indisponible — vérifiez la connexion')
      expect(premiereErreurDeLaCoupure()).toBe(true)
    })

    it('« Tournée indisponible » avec du réseau : relue seule toutes les 10 s, puis plus rien ; un refus ne se relit pas', async () => {
      preparer()
      const bonne = await installationsApi.getMaTournee()
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
      installationsApi.getMaTournee.mockReset()
      installationsApi.getMaTournee.mockRejectedValueOnce({ response: { status: 502 } }).mockRejectedValueOnce(muet).mockResolvedValue(bonne)
      rendre()
      await screen.findByText('Tournée indisponible — vérifiez la connexion')
      await act(async () => { vi.advanceTimersByTime(10_000) })
      await act(async () => { vi.advanceTimersByTime(10_000) })
      await screen.findByRole('region', { name: 'Ensuite' })
      expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(3)
      await act(async () => { vi.advanceTimersByTime(60_000) })
      expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(3)
      cleanup(); await readCache.vider()
      installationsApi.getMaTournee.mockReset()
      installationsApi.getMaTournee.mockRejectedValue({ response: { status: 403 } })
      rendre()
      await screen.findByText('Tournée indisponible — vérifiez la connexion')
      await act(async () => { vi.advanceTimersByTime(60_000) })
      expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(1)
    })

    it('le retour du réseau relit la tournée aussitôt', async () => {
      preparer()
      const bonne = await installationsApi.getMaTournee()
      installationsApi.getMaTournee.mockRejectedValue(muet)
      publierEtatReseau(false)
      rendre()
      await screen.findByText('Tournée indisponible — vérifiez la connexion')
      installationsApi.getMaTournee.mockResolvedValue(bonne)
      act(() => publierEtatReseau(true))
      await screen.findByRole('region', { name: 'Ensuite' })
    })

    it('deux chantiers demain : « Voir la liste » dans l’en-tête d’« Ensuite », une seule fois', async () => {
      const d = preparer({}, { installations: [105, 106] })
      materiel(d.date, {})
      rendre()
      const zone = await screen.findByRole('region', { name: 'Ensuite' })
      await waitFor(() => expect(within(zone).getAllByRole('link', { name: 'Voir la liste' })).toHaveLength(1))
      expect(within(zone).getByRole('heading', { name: 'Ensuite' }).parentElement)
        .toContainElement(within(zone).getByRole('link', { name: 'Voir la liste' }))
    })
  })

  it('T8-J2 — demain illisible, sans copie : « indisponible pour l’instant » ; servi sans donnée : « à renseigner »', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    const zone = () => screen.findByRole('region', { name: 'Ensuite' })
    // Arrêts du jour gardés, demain jamais lu ; puis aucune copie du tout.
    installationsApi.getMaTournee.mockRejectedValue(new Error('coupé'))
    await readCache.put('tournee', todayLocalIso(), data.stops)
    rendre()
    expect(await zone()).toHaveTextContent('Demain : indisponible pour l’instant')
    expect(await zone()).not.toHaveTextContent('à renseigner')
    cleanup(); await readCache.vider()
    installationsApi.getMaTournee.mockRejectedValue({ response: { status: 502 } })
    rendre()
    expect(await zone()).toHaveTextContent('Demain : indisponible pour l’instant')
    cleanup()
    installationsApi.getMaTournee.mockResolvedValue({ data: { date: data.date, stops: data.stops } })
    rendre()
    expect(await zone()).toHaveTextContent('Demain : à renseigner')
    cleanup()
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, demain: null } })
    rendre()
    expect(await zone()).toHaveTextContent('Aucune intervention prévue demain')
  })

  describe('T8-3 — ce qui se mesure se dit avec son unité, sans pluriel fabriqué', () => {
    const lignes = (...l) => l.map(([quantite, designation, unite, etat = 'a_charger']) => ({ quantite, designation, unite, etat }))
    it.each([
      [[20, 'Câble solaire 6 mm² (au mètre)', 'm'], '20 m de câble solaire 6 mm²'],
      [[20, 'Câble solaire 6 mm² (au mètre)', 'u'], '20 m de câble solaire 6 mm²'],
      [[2.5, 'Enduit de façade', 'kg'], '2.5 kg d’enduit de façade'],
      [[12, 'Membrane EPDM', 'm²'], '12 m² de membrane EPDM'],
      [[3, 'Résine', 'l'], '3 l de résine'],
      [[12, 'Panneau 550 Wc', 'u'], '12 panneaux 550 Wc'],
      [[4, 'Rail de pose', 'unité'], '4 rails de pose'],
    ])('%j → %s', async (ligne, attendu) => {
      if (ligne[2] === 'm') expect(deLigne({ quantite: ligne[0], designation: ligne[1], unite: 'm' })).toBe(attendu)
      const d = preparer()
      materiel(d.date, { source: 'nomenclature', lignes: lignes(ligne) })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent(new RegExp(`^${attendu}$`)))
    })

    it('même règle pour « Manquant », et pour une préparation : l’unité vient de la liste du même chantier', async () => {
      const d = preparer({}, { a_charger: [{ designation: 'Câble terre 16 mm²', quantite: 30 }, { designation: 'Câble AC', quantite: 15 }] })
      materiel(d.date, { source: 'preparation', lignes: lignes([30, 'Câble terre 16 mm²', 'm'], [15, 'Câble AC', 'm', 'manquant']) })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent(/^30 m de câble terre 16 mm²$/))
      expect(screen.getByText(/15 m de câble AC — prévenez le bureau/)).toBeInTheDocument()
    })

    it('Matériel non lu : « (au mètre) » suffit à dire des mètres', async () => {
      preparer({}, { a_charger: [{ designation: 'Câble solaire 6 mm² (au mètre)', quantite: 20 }] })
      installationsApi.getChantiersMateriel.mockRejectedValue(new Error('coupé'))
      rendre()
      expect(await screen.findByText(/20 m de câble solaire 6 mm² : disponibilité à renseigner/)).toBeInTheDocument()
    })
  })

  it('T4-J5 — « Il me manque du matériel » ne propose aucune prestation', async () => {
    installationsApi.getPreparation.mockResolvedValue({ data: { materiel: [
      'Panneau 550 Wc', 'Installation et mise en service', 'Transport', 'Main d’œuvre', 'Rail de pose', 'Interrupteur',
    ].map((designation, i) => ({ id: i + 1, designation, quantite_requise: 1 })) } })
    render(<ManqueMateriel ouvert stop={{ id: 3, installation: 12 }} onFermer={() => {}} />)
    const choix = await screen.findByLabelText('Choisir dans le matériel du chantier')
    expect(within(choix).getAllByRole('option').map((o) => o.textContent))
      .toEqual(['— Choisir —', 'Panneau 550 Wc', 'Rail de pose', 'Interrupteur'])
    fireEvent.change(choix, { target: { value: '5' } })
    expect(screen.getByLabelText('Désignation')).toHaveValue('Rail de pose')
  })
})
