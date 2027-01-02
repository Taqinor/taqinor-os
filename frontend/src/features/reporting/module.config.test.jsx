import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { documentContrat } from '../../test/fixtures/contractSamples'
import { polyfillResizeObserver } from '../../test/selectNatif'

// AANA45 / D-AANA-036-BRANCHER — l'écran « Achats → paiement » (KpiP2pCard) est
// testé ici ; sa charge utile vient du contrat PACT10 `kpi_p2p.json`.
// « Envois programmés » a son fichier : EnvoisProgrammesPage.test.jsx.
vi.mock('../../api/reportingApi', () => ({
  default: {
    kpiP2p: vi.fn(),
  },
}))

import reportingApi from '../../api/reportingApi'
import KpiP2pCard from './KpiP2pCard'

beforeAll(polyfillResizeObserver)


/* WIR17(a) — « Cohortes » (`CohortsPage.jsx`, FG98) avait déjà sa route
   (`/reporting/cohortes`, gatée responsable/admin) mais aucune entrée de menu
   ANALYSE : on vérifie ici — comme `adsengine.test.jsx`/`compta.test.jsx` le
   font pour leur propre module — que route et nav existent et pointent vers
   le même rôle. Le reste des routes `reporting` (ex. archive client/chantier)
   reste sans entrée de nav dédiée (ouvertes par clic depuis leur écran
   d'origine) : ce test ne vérifie donc pas de parité totale route↔nav,
   seulement l'ajout WIR17(a). (WIR283 a depuis branché `/reporting/dashboards`,
   couvert par `module.config.wir283.test.jsx`.) */
describe('reporting — module.config (WIR17 Cohortes)', () => {
  it('déclare /reporting/cohortes en route ET en entrée du menu ANALYSE, gatées responsable/admin', async () => {
    const { default: config } = await import('./module.config.jsx')
    expect(config.key).toBe('reporting')

    const route = config.routes.find((r) => r.path === '/reporting/cohortes')
    expect(route).toBeTruthy()
    expect(route.roles).toEqual(['responsable', 'admin'])

    const navItem = config.nav.items.find((i) => i.to === '/reporting/cohortes')
    expect(navItem).toBeTruthy()
    expect(navItem.label).toBe('Cohortes')
    expect(navItem.roles).toEqual(['responsable', 'admin'])
    expect(navItem.icon).toBeTruthy()
  })
})

/* AANA45 / D-AANA-036-BRANCHER — « Envois programmés » : route ET entrée de
   menu ANALYSE, gatées responsable/admin comme l'endpoint (IsResponsableOrAdmin). */
describe('reporting — module.config (AANA45 Envois programmés)', () => {
  it('déclare /reporting/envois-programmes en route ET en entrée du menu ANALYSE', async () => {
    const { default: config } = await import('./module.config.jsx')

    const route = config.routes.find((r) => r.path === '/reporting/envois-programmes')
    expect(route).toBeTruthy()
    expect(route.roles).toEqual(['responsable', 'admin'])

    const navItem = config.nav.items.find((i) => i.to === '/reporting/envois-programmes')
    expect(navItem).toBeTruthy()
    expect(navItem.label).toBe('Envois programmés')
    expect(navItem.k).toBe('nav.envois_programmes')
    expect(navItem.roles).toEqual(['responsable', 'admin'])
    expect(navItem.icon).toBeTruthy()
  })
})

/* ODY23 — « Reporting/Rapports/Journal → app Rapports ». Le Journal
   d'activité gagne une entrée dans le menu ANALYSE ; sa ROUTE reste déclarée
   dans features/parametres/module.config.jsx (inchangée) — on vérifie donc
   ici seulement l'entrée de nav, pas de parité route/nav dans CE fichier. */
describe('reporting — module.config (ODY23 Journal)', () => {
  it('déclare /journal en entrée du menu ANALYSE, gatée normal/responsable/admin + permission dédiée', async () => {
    const { default: config } = await import('./module.config.jsx')

    const navItem = config.nav.items.find((i) => i.to === '/journal')
    expect(navItem).toBeTruthy()
    expect(navItem.label).toBe("Journal d'activité")
    expect(navItem.roles).toEqual(['normal', 'responsable', 'admin'])
    expect(navItem.perm).toBe('journal_activite_voir')
    expect(navItem.icon).toBeTruthy()

    // La route /journal n'est PAS redéclarée ici (elle vit dans parametres).
    expect(config.routes.find((r) => r.path === '/journal')).toBeFalsy()
  })
})

/* AARG72 — Balance âgée et Quote-to-Cash appellent des routes serveur gardées
   par LectureFactures (code `ventes_voir`, repli palier légacy) : menu ET route
   portent le même droit, sinon Admin RH clique et reçoit « serveur indisponible ». */
describe('reporting — module.config (droit de lecture des factures)', () => {
  it('Balance âgée et Quote-to-Cash refusées à Admin RH et Technicien responsable, ouvertes au Commercial responsable et au légacy', async () => {
    const { default: config } = await import('./module.config.jsx')
    const { estAutoriseEntree } = await import('../../router/moduleGating.js')
    const chemins = ['/reporting/balance-agee', '/reporting/quote-to-cash']
    const entrees = [
      ...chemins.map((to) => config.nav.items.find((i) => i.to === to)),
      ...chemins.map((path) => config.routes.find((r) => r.path === path)),
    ]
    expect(entrees.every(Boolean)).toBe(true)
    const adminRh = ['users_voir', 'users_gerer', 'reporting_voir', 'rh_voir']
    const technicienResp = ['installations_voir', 'sav_voir', 'stock_voir', 'reporting_voir']
    const commercial = ['ventes_voir', 'crm_voir', 'reporting_voir']
    for (const entree of entrees) {
      expect(estAutoriseEntree(entree, 'responsable', adminRh)).toBe(false)
      expect(estAutoriseEntree(entree, 'responsable', technicienResp)).toBe(false)
      expect(estAutoriseEntree(entree, 'responsable', commercial)).toBe(true)
      expect(estAutoriseEntree(entree, 'normal', commercial)).toBe(true)
      expect(estAutoriseEntree(entree, 'admin', [])).toBe(true) // légacy : repli palier
    }
  })
})

const CONTRAT_P2P = documentContrat('reporting', 'kpi_p2p').exemple

describe('KpiP2pCard (AANA45)', () => {
  beforeEach(() => { reportingApi.kpiP2p.mockReset() })
  afterEach(cleanup)

  it('affiche exactement les valeurs servies par le contrat', async () => {
    reportingApi.kpiP2p.mockResolvedValue({ data: CONTRAT_P2P })
    render(<KpiP2pCard />)

    expect(screen.getByTestId('kpi-p2p-chargement')).toBeInTheDocument()
    expect(await screen.findByText('Achats → paiement')).toBeInTheDocument()
    expect(await screen.findByText(/Délai demande → bon de commande/)).toBeInTheDocument()
    expect(screen.getByText(/3[,.]5\s*j/)).toBeInTheDocument()
    expect(screen.getByText(/70[,.]0/)).toBeInTheDocument()
    expect(screen.getByText(/75[,.]0\s*%/)).toBeInTheDocument()
    expect(screen.getByText(/Période : Du .*2026.* au .*2026/)).toBeInTheDocument()

    const budget = CONTRAT_P2P.budgets_departement[0]
    const bloc = screen.getByTestId(`kpi-p2p-budget-${budget.budget_id}`)
    expect(within(bloc).getByText('Budget achats · octobre 2026')).toBeInTheDocument()
    expect(within(bloc).getByText(/42[,.]0\s*%\s*consommé/)).toBeInTheDocument()
    expect(within(bloc).getByText(/100\s?000\s*MAD/)).toBeInTheDocument()
    expect(within(bloc).getByText(/58\s?000\s*MAD/)).toBeInTheDocument()
    expect(bloc).not.toHaveTextContent(/\bDH\b/)
    expect(screen.getByText(/70[,.]0\s*\/ 100/)).toBeInTheDocument()
    expect(reportingApi.kpiP2p).toHaveBeenCalledTimes(1)
  })

  it('omet une valeur null au lieu d’inventer un zéro', async () => {
    reportingApi.kpiP2p.mockResolvedValue({
      data: {
        ...CONTRAT_P2P,
        delai_demande_bcf_jours: null,
        conformite_fournisseur_moyenne: null,
        budgets_departement: [],
      },
    })
    render(<KpiP2pCard />)

    expect(await screen.findByText(/Demandes d’achat commandées/)).toBeInTheDocument()
    expect(screen.queryByText(/Délai demande/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Conformité fournisseurs/)).not.toBeInTheDocument()
    expect(screen.queryByTestId(/kpi-p2p-budget-/)).not.toBeInTheDocument()
  })

  it('écrit « Depuis le début » quand le serveur ne borne aucune date', async () => {
    reportingApi.kpiP2p.mockResolvedValue({ data: { ...CONTRAT_P2P, debut: null, fin: null } })
    render(<KpiP2pCard />)

    expect(await screen.findByText(/Période : Depuis le début/)).toBeInTheDocument()
  })

  it('dit l’état vide quand le serveur ne sert aucune valeur', async () => {
    reportingApi.kpiP2p.mockResolvedValue({
      data: {
        debut: null,
        fin: null,
        delai_demande_bcf_jours: null,
        budgets_departement: [],
        conformite_fournisseur_moyenne: null,
        taux_conversion_pct: null,
      },
    })
    render(<KpiP2pCard />)

    expect(await screen.findByTestId('kpi-p2p-vide')).toBeInTheDocument()
    expect(screen.queryByText(/Période du/)).not.toBeInTheDocument()
  })

  it('montre l’erreur et recharge au clic sur Réessayer', async () => {
    reportingApi.kpiP2p.mockRejectedValueOnce(new Error('boom'))
    reportingApi.kpiP2p.mockResolvedValueOnce({ data: CONTRAT_P2P })
    render(<KpiP2pCard />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger les indicateurs achats.')
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(reportingApi.kpiP2p).toHaveBeenCalledTimes(2))
    expect(await screen.findByText(/Délai demande → bon de commande/)).toBeInTheDocument()
  })
})
