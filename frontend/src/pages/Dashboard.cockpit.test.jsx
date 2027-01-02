import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import api from '../api/axios'
import { Component as Reporting } from './Reporting.jsx'
import { exempleContrat } from '../test/fixtures/contractSamples'
import {
  Component as Dashboard,
  cockpitProfile,
  leadsARelancer,
  devisQuiExpirent,
  ticketsAujourdhui,
  ticketsUrgents,
  ticketsSlaEnRetard,
  lecturesAccueil,
  tuilesLisibles,
} from './Dashboard.jsx'

// TCH125 — la carte lit `taches/aujourdhui/` : client mocké, jamais le réseau ; le reste de l'écran est neutralisé.
const tachesApiMock = vi.hoisted(() => ({ lireAujourdhui: vi.fn() }))
vi.mock('../api/tachesApi', async (importOriginal) => ({
  ...(await importOriginal()),
  lireAujourdhui: tachesApiMock.lireAujourdhui,
}))
const toastErreur = vi.hoisted(() => vi.fn())
vi.mock('../ui/confirm', async (importOriginal) => {
  const reel = await importOriginal()
  return { ...reel, toast: { ...reel.toast, error: toastErreur } }
})
vi.mock('../api/axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: [] })), post: vi.fn(() => Promise.resolve({ data: {} })) } }))
vi.mock('../api/ventesApi', () => ({ default: { getDashboardQuoteToCash: vi.fn(() => Promise.resolve({ data: {} })) } }))
vi.mock('../api/reportingApi', async (importOriginal) => ({ default: { ...(await importOriginal()).default, getDashboard: vi.fn(() => Promise.resolve({ data: {} })) } }))
vi.mock('../components/ActivityFeedWidget', () => ({ default: () => null }))
vi.mock('../components/MesEquipesCard', () => ({ default: () => null }))
vi.mock('../components/ApprobationsAttentionCard', () => ({ default: () => null }))
vi.mock('../components/DemoResumeWidget', () => ({ default: () => null }))
vi.mock('../features/uxviews/RecentEntitiesWidget', () => ({ default: () => null }))
vi.mock('../features/uxviews/FavorisWidget', () => ({ default: () => null }))
vi.mock('../features/reporting/SlaBadgeCard', () => ({ default: () => null }))

/* VX27 — Cockpit du matin : layout par rôle + bandeau « aujourd'hui ».
   On teste les fonctions PURES qui décident CE QUE chaque rôle voit (le
   « rendu conditionnel » du composant est piloté par cockpitProfile) et les
   dérivations de signaux du jour — sans monter le composant ni le store. */

// Date fixe pour des comparaisons déterministes.
const NOW = new Date('2026-07-11T09:00:00')

describe('cockpitProfile — classification de rôle (VX27)', () => {
  it('directeur/admin → vue macro', () => {
    expect(cockpitProfile({ roleNom: 'Directeur' })).toBe('directeur')
    expect(cockpitProfile({ roleNom: 'Gérant' })).toBe('directeur')
    expect(cockpitProfile({ roleTier: 'admin', roleNom: 'Peu importe' })).toBe('directeur')
  })
  it('commercial → cockpit ventes', () => {
    expect(cockpitProfile({ roleNom: 'Commercial' })).toBe('commercial')
    expect(cockpitProfile({ roleNom: 'Commercial responsable' })).toBe('commercial')
    expect(cockpitProfile({ roleNom: 'Chargé de vente' })).toBe('commercial')
  })
  it('SAV/technicien → cockpit terrain', () => {
    expect(cockpitProfile({ roleNom: 'Technicien SAV' })).toBe('sav')
    expect(cockpitProfile({ roleNom: 'Support après-vente' })).toBe('sav')
  })
  it('rôle inconnu ou vide → directeur (repli macro, comportement historique)', () => {
    expect(cockpitProfile({ roleNom: null })).toBe('directeur')
    expect(cockpitProfile({})).toBe('directeur')
    expect(cockpitProfile({ roleNom: 'Magasinier' })).toBe('directeur')
  })
  it('admin l’emporte sur un libellé « commercial »', () => {
    expect(cockpitProfile({ roleTier: 'admin', roleNom: 'Commercial' })).toBe('directeur')
  })
})

describe('leadsARelancer (VX27)', () => {
  const leads = [
    { id: 1, nom: 'A', owner: 7, relance_date: '2026-07-10' }, // hier → à relancer
    { id: 2, nom: 'B', owner: 7, relance_date: '2026-07-11' }, // aujourd'hui → à relancer
    { id: 3, nom: 'C', owner: 7, relance_date: '2026-07-20' }, // futur → non
    { id: 4, nom: 'D', owner: 7, relance_date: null },         // pas de relance → non
    { id: 5, nom: 'E', owner: 9, relance_date: '2026-07-01' }, // autre owner
    { id: 6, nom: 'F', owner: 7, relance_date: '2026-07-01', perdu: true }, // perdu → non
    { id: 7, nom: 'G', owner: 7, relance_date: '2026-07-01', is_archived: true }, // archivé → non
  ]
  it('retient les relances dues ou dépassées, non perdues/archivées', () => {
    const r = leadsARelancer(leads, { now: NOW }).map((l) => l.id)
    expect(r).toEqual([1, 2, 5])
  })
  it('scope à « mes » leads quand ownerId est fourni', () => {
    const r = leadsARelancer(leads, { ownerId: 7, now: NOW }).map((l) => l.id)
    expect(r).toEqual([1, 2])
  })
  it('liste vide / nulle ne casse pas', () => {
    expect(leadsARelancer(null, { now: NOW })).toEqual([])
    expect(leadsARelancer([], { now: NOW })).toEqual([])
  })
})

describe('devisQuiExpirent (VX27)', () => {
  const devis = [
    { id: 1, statut: 'envoye', date_validite: '2026-07-12' },   // ≤7j → oui
    { id: 2, statut: 'brouillon', date_validite: '2026-07-11' },// aujourd'hui → oui
    { id: 3, statut: 'envoye', date_validite: '2026-07-25' },   // >7j → non
    { id: 4, statut: 'accepte', date_validite: '2026-07-12' },  // clôturé → non
    { id: 5, statut: 'envoye', date_validite: null },           // sans date → non
    { id: 6, statut: 'envoye', date_validite: '2026-07-01' },   // déjà expiré → non
  ]
  it('retient les devis ouverts expirant dans la fenêtre de N jours', () => {
    const r = devisQuiExpirent(devis, { days: 7, now: NOW }).map((d) => d.id)
    expect(r).toEqual([1, 2])
  })
})

describe('tickets SAV — signaux terrain (VX27)', () => {
  const tickets = [
    { id: 1, statut: 'nouveau', priorite: 'urgente', date_ouverture: '2026-07-08' },
    { id: 2, statut: 'en_cours', priorite: 'haute', date_ouverture: '2026-07-11' },
    { id: 3, statut: 'cloture', priorite: 'urgente', date_ouverture: '2026-06-01' },
    { id: 4, statut: 'planifie', priorite: 'normale', date_ouverture: '2026-07-11' },
    { id: 5, statut: 'nouveau', priorite: 'urgente', date_ouverture: '2026-07-08', annule: true },
  ]
  it('ticketsAujourdhui = ouverts non annulés', () => {
    expect(ticketsAujourdhui(tickets).map((t) => t.id)).toEqual([1, 2, 4])
  })
  it('ticketsUrgents = haute/urgente ouverts non annulés', () => {
    expect(ticketsUrgents(tickets).map((t) => t.id)).toEqual([1, 2])
  })
  it('ticketsSlaEnRetard = tickets que le serveur déclare sla_breach (ASAV47)', () => {
    // #1 : le serveur dit sla_breach=true → compté.
    const avecSla = tickets.map((t) => (t.id === 1 ? { ...t, sla_breach: true } : t))
    const r = ticketsSlaEnRetard(avecSla, NOW).map((t) => t.id)
    expect(r).toContain(1)
    // #3 clôturé, #5 annulé → jamais late.
    expect(r).not.toContain(3)
    expect(r).not.toContain(5)
  })
})

/* ERR-ACC-ACCUEIL-403-LECTEUR : le Lecteur n'a pas droit à `crm/equipes/
   statistiques/` ni à `monitoring/configs/co2-fleet/` (IsResponsableOrAdmin) :
   la carte « Mes équipes » n'est pas montée pour lui, et ces deux lectures ne
   déclenchent jamais le toast d'erreur global. Test-du-test : retirer la garde
   `peutLireEquipes` ou `suppressErrorToast` fait échouer. */
describe('cartes gardées IsResponsableOrAdmin : accueil du Lecteur (ERR-ACC-ACCUEIL-403-LECTEUR)', () => {
  const lire = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
  it("MesEquipesCard n'est monté que si le rôle peut lire les équipes", () => {
    const src = lire('./Dashboard.jsx')
    expect(src).toMatch(/useCanLireEquipesCrm\(\)/)
    expect(src).toMatch(/peutLireEquipes && \(\s*<Suspense fallback=\{null\}>\s*<MesEquipesCard \/>/)
  })
  it("ImpactPastille n'est monté (dans la Sidebar) que si le rôle peut lire le parc", () => {
    const src = lire('../components/layout/Sidebar.jsx')
    expect(src).toMatch(/peutLireParc && \(\s*<Suspense fallback=\{null\}>\s*<ImpactPastille/)
  })
  // ADRG120 — droits calculés par useDroitMetier('crm_voir') / useCanLireTableauDeBord
  // (useHasPermission.test.jsx) : Technicien (installation_*, sav_*, reporting_voir)
  // = ni CRM ni tableau ; Viewer = CRM seul ; Commercial et légacy responsable = tout.
  it('lecturesAccueil : le Technicien ne lit ni leads, ni tableau de bord, ni Mes chiffres', () => {
    expect(lecturesAccueil({ peutLireVentes: false, peutLireCrm: false, peutLireTableau: false }))
      .toEqual({ ventes: false, leads: false, reporting: false, mesChiffres: false })
    expect(lecturesAccueil({ peutLireVentes: true, peutLireCrm: true, peutLireTableau: false }))
      .toMatchObject({ leads: true, reporting: false, mesChiffres: true })
    expect(lecturesAccueil({ peutLireVentes: true, peutLireCrm: true, peutLireTableau: true }))
      .toMatchObject({ leads: true, reporting: true, mesChiffres: true })
  })
  it('les deux lectures coupent le toast global sur 403', () => {
    expect(lire('../api/monitoringApi.js')).toMatch(/co2-fleet\/', \{ params, suppressErrorToast: true \}/)
    expect(lire('../api/crmApi.js')).toMatch(/equipes\/statistiques\/', \{ suppressErrorToast: true \}/)
  })
})

/* ── TCH125 — la carte « Tâches · Aujourd'hui » du tableau de bord ───────── */
describe('Dashboard — TCH125 : carte des tâches avec taches_voir seulement', () => {
  const aujourdhui = exempleContrat('taches', 'aujourdhui')
  const vide = (s = { items: [], loading: false, error: null }) => s
  const monter = (permissions, modulesDesactives = []) => {
    const auth = { user: { id: 42, username: 'reda' }, role: 'admin', role_nom: 'Administrateur', permissions, modulesDesactives }
    const store = configureStore({
      reducer: {
        auth: (s = auth) => s,
        stock: (s = { produits: [], loading: false, error: null }) => s,
        crm: (s = { clients: [], leads: [], loading: false, error: null }) => s,
        ventes: (s = { devis: [], factures: [], loading: false, error: null }) => s,
        installations: (s = vide()) => s,
        tickets: (s = vide()) => s,
        parametres: (s = { profile: null }) => s,
      },
    })
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/onboarding/demarrage" element={<p>Assistant de démarrage</p>} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
  }

  it('avec taches_voir : la carte lit taches/aujourdhui/ et s\'affiche', async () => {
    tachesApiMock.lireAujourdhui.mockReset()
    tachesApiMock.lireAujourdhui.mockResolvedValue({ data: aujourdhui })
    monter(['taches_voir'])
    expect(await screen.findByRole('region', { name: /Tâches, aujourd'hui/ })).toBeInTheDocument()
    expect(tachesApiMock.lireAujourdhui).toHaveBeenCalledTimes(1)
  })

  it('sans taches_voir : aucune carte, aucune requête Tâches', async () => {
    tachesApiMock.lireAujourdhui.mockReset()
    tachesApiMock.lireAujourdhui.mockResolvedValue({ data: aujourdhui })
    monter([])
    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('region', { name: /Tâches, aujourd'hui/ })).toBeNull()
    expect(tachesApiMock.lireAujourdhui).not.toHaveBeenCalled()
  })

  it('F4 revue #15 — avec taches_voir mais le module Tâches éteint pour la société : aucune carte, aucune requête Tâches', async () => {
    tachesApiMock.lireAujourdhui.mockReset()
    tachesApiMock.lireAujourdhui.mockResolvedValue({ data: aujourdhui })
    monter(['taches_voir'], ['taches'])
    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('region', { name: /Tâches, aujourd'hui/ })).toBeNull()
    expect(tachesApiMock.lireAujourdhui).not.toHaveBeenCalled()
  })

  it('PEM49 — aucun widget « Premiers pas », aucun bandeau ; l’assistant de démarrage reste ouvert par le serveur seul', async () => {
    api.get.mockClear()
    api.get.mockImplementation((url) => Promise.resolve({
      data: url === '/onboarding/progress/' ? { assistant_demarrage_auto: true } : [],
    }))
    monter([])
    expect(await screen.findByText('Assistant de démarrage')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/onboarding/progress/')
    expect(screen.queryByTestId('premiers-pas-widget')).toBeNull()
    expect(screen.queryByTestId('onboarding-banner')).toBeNull()
    api.get.mockImplementation(() => Promise.resolve({ data: [] }))
  })
})

/* Un Technicien lisait « Chiffre d'affaires mensuel » et « … MAD à recouvrer » sur son tableau de bord :
   aucun montant sans `ventes_voir` et `prix_vente_voir` (`useAccesMontant`), pas même « 0 MAD ». */
describe('Dashboard : aucun montant sans le droit de le lire', () => {
  const rien = { items: [], loading: false, error: null }
  const facture = { id: 1, reference: 'FAC-1', client_nom: 'Riad', statut: 'en_retard', date_emission: '2026-07-01', date_echeance: '2026-07-02', total_ttc: '4800', montant_du: '4800' }
  const monter = (auth, factures = []) => {
    const etat = {
      auth: { user: { id: 42, username: 'x' }, modulesDesactives: [], ...auth },
      stock: { produits: [], loading: false, error: null },
      crm: { clients: [{ id: 1 }], leads: [], loading: false, error: null },
      ventes: { devis: [], factures, loading: false, error: null },
      installations: rien, tickets: rien, parametres: { profile: null },
    }
    const store = configureStore({ reducer: Object.fromEntries(Object.entries(etat).map(([k, v]) => [k, (s = v) => s])) })
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard']}><Dashboard /></MemoryRouter>
      </Provider>,
    )
  }
  const TECHNICIEN = ['installation_voir', 'installation_modifier', 'sav_voir', 'reporting_voir', 'taches_voir']
  const COMMERCIAL = ['crm_voir', 'ventes_voir', 'prix_vente_voir', 'reporting_voir']

  it.each([
    ['Technicien', 'normal', TECHNICIEN],
    ['Technicien responsable', 'responsable', TECHNICIEN],
    // Droit aux prix du catalogue sans droit aux ventes : ni « Mes chiffres · CA signé » ni encours.
    ['Commercial terrain', 'normal', ['crm_voir', 'prix_vente_voir']],
    ['Lecture des factures sans les prix', 'normal', ['crm_voir', 'ventes_voir', 'reporting_voir']],
  ])('%s : ni chiffre d\'affaires, ni encours, ni aucun montant', async (role_nom, role, permissions) => {
    const { container } = monter({ role, role_nom, permissions }, [facture])
    expect(await screen.findByText('Chantiers par statut')).toBeInTheDocument()
    expect(screen.queryByText("Chiffre d'affaires mensuel")).toBeNull()
    expect(screen.queryByText('Encours clients (balance âgée)')).toBeNull()
    expect(container).not.toHaveTextContent(/MAD|DH\b|CA signé|4\s?800/)
  })

  it.each([
    ['Commercial', 'normal', COMMERCIAL],
    ['Directeur', 'admin', COMMERCIAL],
    [null, 'responsable', []], // compte hérité sans rôle fin
  ])('%s garde ses montants', async (role_nom, role, permissions) => {
    const { container } = monter({ role, role_nom, permissions }, [facture])
    expect(await screen.findByText("Chiffre d'affaires mensuel")).toBeInTheDocument()
    expect(screen.getByText('Encours clients (balance âgée)')).toBeInTheDocument()
    expect(container).toHaveTextContent(/4\s?800/)
  })
})

/* Tableau de bord vu par chaque profil (codes des rôles livrés, permissions_registre.py) :
   aucune lecture que le serveur refuse ne part, aucun zéro pour ce que le compte ne lit pas. */
describe('Dashboard : ni appel refusé d\'avance, ni faux zéro', () => {
  const rien = { items: [], loading: false, error: null }
  const monter = (role, role_nom, permissions) => {
    api.get.mockClear()
    const etat = {
      auth: { user: { id: 42, username: 'x' }, modulesDesactives: [], role, role_nom, permissions },
      stock: { produits: [], loading: false, error: null },
      crm: { clients: [], leads: [], loading: false, error: null },
      ventes: { devis: [], factures: [], loading: false, error: null },
      installations: rien, tickets: rien, parametres: { profile: null },
    }
    const store = configureStore({ reducer: Object.fromEntries(Object.entries(etat).map(([k, v]) => [k, (s = v) => s])) })
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard']}><Dashboard /></MemoryRouter>
      </Provider>,
    )
  }
  const demande = (debut) => api.get.mock.calls.some(([url]) => url.startsWith(debut))
  const ADMIN_VENTES = ['crm_voir', 'crm_creer', 'ventes_voir', 'ventes_creer', 'stock_voir', 'prix_vente_voir', 'reporting_voir']
  const TECHNICIEN = ['installation_voir', 'installation_gerer', 'sav_voir', 'sav_gerer', 'stock_voir', 'reporting_voir']
  const TERRAIN = ['visites_voir', 'visites_creer', 'prix_vente_voir']

  it('Admin des ventes : la liste SAV n\'est pas demandée, le reste oui', async () => {
    monter('normal', 'Admin Ventes', ADMIN_VENTES)
    expect(await screen.findByText('Factures émises')).toBeInTheDocument()
    await waitFor(() => expect(demande('/crm/clients/')).toBe(true))
    expect(demande('/sav/')).toBe(false)
  })

  it.each([
    ['Technicien', 'normal', TECHNICIEN],
    ['Directeur', 'admin', [...ADMIN_VENTES, 'sav_voir']],
    [null, 'responsable', []], // compte hérité sans rôle fin
  ])('%s : la liste SAV est demandée', async (role_nom, role, permissions) => {
    monter(role, role_nom, permissions)
    await waitFor(() => expect(demande('/sav/tickets/')).toBe(true))
  })

  it('Technicien : aucune tuile ni graphique de clients, devis ou factures ; stock et chantiers restent', async () => {
    const { container } = monter('normal', 'Technicien', TECHNICIEN)
    expect(await screen.findByText('Produits en stock')).toBeInTheDocument()
    expect(screen.getByText('Chantiers par statut')).toBeInTheDocument()
    expect(container).not.toHaveTextContent(/enregistrés|devis|factures/i)
    expect(demande('/crm/')).toBe(false)
    expect(demande('/ventes/')).toBe(false)
  })

  it('Commercial terrain : ni produits, ni clients, ni chantiers demandés ; aucun compteur à 0', async () => {
    const { container } = monter('normal', 'Commercial terrain', TERRAIN)
    expect(await screen.findByText('Non visible avec votre compte.')).toBeInTheDocument()
    expect(container).not.toHaveTextContent(/Produits en stock|enregistrés|0 chantier/)
    for (const route of ['/stock/', '/crm/', '/ventes/', '/sav/', '/installations/']) expect(demande(route)).toBe(false)
  })

  it('un vrai zéro reste affiché à qui a le droit de le lire', async () => {
    monter('admin', 'Directeur', [...ADMIN_VENTES, 'sav_voir'])
    for (const nom of ['Produits en stock', 'Clients', 'Devis acceptés', 'Factures émises', 'Factures en retard']) {
      expect((await screen.findAllByText(nom)).length).toBeGreaterThan(0)
    }
  })

  it('tuilesLisibles : sans le droit nommé, la tuile disparaît ; sans `lecture`, elle reste', () => {
    const tuiles = [{ label: 'a' }, { label: 'b', lecture: 'crm' }, { label: 'c', lecture: 'ventes' }]
    expect(tuilesLisibles(tuiles, { crm: true }).map((t) => t.label)).toEqual(['a', 'b'])
    expect(tuilesLisibles(undefined)).toEqual([])
  })
})

/* Le serveur sert `kpis.valeur_stock: null` à un compte sans le droit aux montants du stock
   de la société : la tuile est absente, jamais « — » ni « 0 DH ». */
const monterReporting = (valeurStock, droits = []) => {
  const contrat = exempleContrat('reporting', 'dashboard')
  const data = { ...contrat, kpis: { ...contrat.kpis, valeur_stock: valeurStock } }
  const store = configureStore({
    reducer: {
      auth: (s = { user: { id: 1 }, role: 'normal', role_nom: 'Commercial', permissions: ['ventes_voir', 'ventes_creer', 'reporting_voir', ...droits] }) => s,
      reporting: (s = { data, loading: false, error: null }) => s,
      parametres: (s = { profile: null }) => s,
    },
  })
  return render(<Provider store={store}><MemoryRouter><Reporting /></MemoryRouter></Provider>)
}

describe('Reporting — valeur du stock selon le droit', () => {
  it('servie : la tuile s\'affiche', () => {
    monterReporting(310000)
    expect(screen.getByText('Valeur du stock')).toBeInTheDocument()
  })
  it('retirée par le serveur (null) : aucune tuile, les autres restent', () => {
    monterReporting(null)
    expect(screen.queryByText('Valeur du stock')).toBeNull()
    expect(screen.getByText('Clients en base')).toBeInTheDocument()
  })
})

// Le serveur refuse les seuls appels listés ; tout le reste répond vide.
const refuser = (refus) => api.get.mockImplementation((url, config) => (refus(url, config)
  ? Promise.reject(new Error('500'))
  : Promise.resolve({ data: [] })))

describe('Reporting — un export raté le dit (S4)', () => {
  it('le message exact est affiché, sans toast global en double', async () => {
    refuser((url, config) => url === '/reporting/pipeline/' || config?.params?.export === 'xlsx')
    monterReporting(310000, ['reporting_export'])
    fireEvent.click(screen.getByRole('button', { name: /Exporter Excel/ }))
    await waitFor(() => expect(toastErreur).toHaveBeenCalledWith("L'export n'a pas pu être fait. Réessayez."))
    expect(api.get).toHaveBeenCalledWith('/reporting/dashboard/',
      expect.objectContaining({ suppressErrorToast: true }))
    api.get.mockImplementation(() => Promise.resolve({ data: [] }))
  })
})

describe('Reporting — un chargement raté propose de réessayer (S3)', () => {
  it.each([
    ['/reporting/pipeline/', 'Valeur du pipeline indisponible'],
    ['/reporting/reports/kpi-federes/', 'Indicateurs fédérés indisponibles'],
  ])('%s : message, bouton Réessayer, aucun zéro, puis relance', async (echec, message) => {
    refuser((url) => url === echec || url === '/reporting/pipeline/')
    monterReporting(310000)
    const texte = await screen.findByText(message)
    const carte = texte.parentElement
    expect(carte).not.toHaveTextContent(/\b0\b/)
    const avant = api.get.mock.calls.filter(([url]) => url === echec).length
    fireEvent.click(within(carte).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(api.get.mock.calls.filter(([url]) => url === echec).length)
      .toBe(avant + 1))
    api.get.mockImplementation(() => Promise.resolve({ data: [] }))
  })
})

describe('Reporting — les tuiles disent ce qu’elles mesurent (F4)', () => {
  it('libellés exacts, aide « Factures payées » absente', () => {
    monterReporting(310000)
    expect(screen.getByText('Encaissé')).toBeInTheDocument()
    expect(screen.getByText('En attente')).toBeInTheDocument()
    expect(screen.queryByText('Factures payées')).toBeNull()
    expect(screen.queryByText('CA encaissé')).toBeNull()
    // F5/D1 — la tuile Reporting dit sa base et sa période (servies).
    expect(screen.queryByText("HT, tout l'historique")).toBeNull()
    expect(screen.getByText(/^TTC.*du 1er au 19 octobre/)).toBeInTheDocument()
  })
})
