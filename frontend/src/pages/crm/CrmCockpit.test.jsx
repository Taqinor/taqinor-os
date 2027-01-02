import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ouvrirLaFile, lignesDeLaFile } from '../../features/crm/relances/ouvrirLigne.testutil'
import {
  render, screen, cleanup, waitFor, within, fireEvent,
} from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import api from '../../api/axios'
import crmApi from '../../api/crmApi'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'
import { mockMatchMedia } from '../../test/matchMedia'
import configCrm from '../../features/crm/module.config'
import CrmCockpit from './CrmCockpit'

/* ODY15 — rendu smoke du cockpit CRM (ModuleHero + actions rapides + KPI).
   Aucun appel réseau réel : `api.get` est espionné (réponses des contrats) et
   `CrmInsightsPanel` (VX219/WR9, son
   propre appel réseau) est mocké en stub — ce test vérifie SEULEMENT que le
   cockpit assemble correctement ModuleHero + actions + KPI + le panneau
   d'insights, pas le comportement interne du panneau (déjà couvert
   ailleurs). */

vi.mock('./leads/CrmInsightsPanel', () => ({
  default: () => <div data-testid="crm-insights-stub" />,
}))

// NTCRM15 — le widget comptes dormants a son propre appel réseau (couvert
// par son propre test) ; ce smoke test ne vérifie que l'assemblage cockpit.
vi.mock('./DormantAccountsWidget', () => ({
  default: () => <div data-testid="dormant-accounts-stub" />,
}))

// NTCRM29 — même patron : le widget portefeuille a son propre appel réseau
// (couvert par son propre test), stubé ici pour ce smoke test d'assemblage.
vi.mock('./dashboard/PortfolioWidget', () => ({
  default: () => <div data-testid="portfolio-widget-stub" />,
}))

// L5S-245 — les blocs du cockpit qu'un test ne pilote pas lisent `api` pour de vrai : chacun
// reçoit ici la réponse vide de son contrat. Un test qui espionne une méthode de `crmApi` passe avant.
const REPONSES_VIDES = [
  ['/relance-etapes/cadences-echues/', 'cadences_echues'],
  ['/relance-etapes/chaine-commerciale/', 'chaine_commerciale'],
  ['/relance-etapes/controle/', 'controle_suivi'],
  ['/relance-etapes/', 'relance_etape_v2'],
  ['/leads/kpi-cadences/', 'kpi_cadences'],
  ['/leads/kpi-premier-contact/', 'kpi_premier_contact'],
  ['/leads/liste-froide/', 'liste_froide'],
  ['/leads/compteurs/', 'lead_compteurs'],
]
const ROUTE_COMPTEURS = '/leads/compteurs/'
/** Sert `reponse()` sur la route des compteurs, le contrat vide ailleurs. */
function servirCompteurs(reponse) {
  const defaut = api.get.getMockImplementation()
  api.get.mockImplementation((url, ...reste) => (url.includes(ROUTE_COMPTEURS) ? reponse() : defaut(url, ...reste)))
}
// L5S-223 — le nombre de clients : `count` de la liste paginée, lue à UNE ligne.
const ROUTE_CLIENTS = '/crm/clients/'
const pageClients = (count) => Promise.resolve({ data: { count, next: null, previous: null, results: [] } })
/** Sert `reponse()` sur la liste des clients, le reste inchangé. */
function servirClients(reponse) {
  const defaut = api.get.getMockImplementation()
  api.get.mockImplementation((url, ...reste) => (url.endsWith(ROUTE_CLIENTS) ? reponse() : defaut(url, ...reste)))
}
beforeEach(() => {
  vi.spyOn(api, 'get').mockImplementation((url) => {
    if (url.endsWith(ROUTE_CLIENTS)) return pageClients(0)
    const contrat = REPONSES_VIDES.find(([route]) => url.includes(route))
    return contrat
      ? Promise.resolve(reponseContrat('crm', contrat[1], 'exemple_vide'))
      : Promise.reject(new Error(`route non simulée : ${url}`))
  })
})

// La préférence « détail du contrôle déplié » du navigateur ne doit pas fuir d'un test à l'autre.
afterEach(() => { cleanup(); vi.clearAllMocks(); window.localStorage.clear() })

function makeStore({ clients = [], leads = [], role = 'admin' } = {}) {
  return configureStore({
    reducer: {
      crm: (state = { clients, leads, loading: false, error: null }) => state,
      // MRY33 — `PlacementAnciensLeadsCard` (rendue pour de vrai ici, comme
      // `KpiRelancesPanel`) se gate au rôle via
      // `useIsAdminOrResponsable` (`useHasPermission.js`, lit `state.auth.role`
      // directement) : sans cette tranche minimale, ce smoke test plantait au
      // montage (`Cannot read properties of undefined`). `admin` par défaut — la
      // carte reste inerte tant qu'on ne clique pas « Aperçu » (aucun appel
      // réseau dans ces trois tests). COCKPIT-CONTRÔLE : le rôle est
      // paramétrable — la carte de placement et l'aide du contrôle en dépendent,
      // l'ORDRE de la page, jamais.
      auth: (state = { role }) => state,
    },
  })
}

function mount(opts) {
  const store = makeStore(opts)
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/crm/cockpit']}>
        <ThemeProvider>
          <CrmCockpit configCoque={opts?.coque ?? configCrm} />
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

describe('CrmCockpit — rendu smoke (ODY15)', () => {
  it('affiche le titre CRM (ModuleHero) et les actions rapides', () => {
    mount()
    expect(screen.getByRole('heading', { name: 'CRM' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Nouveau lead/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Nouveau client/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Carte/ })).toBeInTheDocument()
  })

  it('L5S-223 : « Leads actifs » et « Clients » viennent des nombres servis, aucune liste lue', async () => {
    const servis = exempleContrat('crm', 'lead_compteurs')
    servirCompteurs(() => Promise.resolve({ data: servis }))
    servirClients(() => pageClients(1247))
    // Des listes déjà en mémoire ne sont pas recomptées.
    mount({ clients: [{ id: 1 }, { id: 2 }], leads: [{ id: 1, is_archived: false, perdu: false }] })
    const stats = screen.getByTestId('crm-cockpit-stats')
    const tuile = (nom) => within(stats).getByRole('button', { name: new RegExp(`^${nom}`) })
    await waitFor(() => expect(tuile('Leads actifs')).toHaveTextContent(String(servis.total - servis.perdus)))
    await waitFor(() => expect(tuile('Clients')).toHaveTextContent(/1\s?247/))
    expect(screen.queryByTestId('cockpit-compteurs-panne')).not.toBeInTheDocument()
    const lues = api.get.mock.calls
    expect(lues.filter(([url]) => url.includes(ROUTE_COMPTEURS))).toHaveLength(1)
    // Les clients : UNE lecture, d'UNE ligne ; les leads : aucune liste.
    expect(lues.filter(([url]) => url.endsWith(ROUTE_CLIENTS)).map(([, config]) => config?.params))
      .toEqual([{ page_size: 1 }])
    expect(lues.filter(([url]) => /\/leads\/(\?|$)/.test(url))).toEqual([])
    expect(lues.filter(([, config]) => config?.params?.page !== undefined)).toEqual([])
  })

  it('L5S-223 : le nombre de clients illisible ou en panne se dit, et se relance', async () => {
    let panne = true
    servirClients(() => (panne ? Promise.reject(new Error('panne de test')) : pageClients(12)))
    mount()
    const bloc = await screen.findByTestId('cockpit-compteurs-panne')
    expect(bloc).toHaveTextContent('Le nombre de clients n’a pas pu être chargé.')
    const stats = screen.getByTestId('crm-cockpit-stats')
    expect(within(stats).getByRole('button', { name: /^Clients/ })).toHaveTextContent('indisponible')
    panne = false
    fireEvent.click(within(bloc).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(within(stats).getByRole('button', { name: /^Clients/ })).toHaveTextContent('12'))
    expect(screen.queryByTestId('cockpit-compteurs-panne')).not.toBeInTheDocument()
  })

  it('rend le panneau d’insights CRM existant (VX219/WR9), aucune deuxième implémentation', () => {
    mount()
    expect(screen.getByTestId('crm-insights-stub')).toBeInTheDocument()
  })
})

// PARAM-CADENCE (décision fondateur 25/09/2026) — le panneau « Où en est la
// chaîne » (E6), au-dessus de la file du jour. Charge utile = l'exemple
// COMMITTÉ du contrat `chaine_commerciale` (PACT10), jamais un objet retapé.
// Seul `crmApi.getChaineCommerciale` est espionné (`vi.spyOn`, jamais un
// `vi.mock` du module entier) : les autres widgets du cockpit
// (RelancesDuJourWidget, KpiRelancesPanel…) gardent leur comportement réel
// des tests smoke ci-dessus : leurs lectures reçoivent les réponses vides du haut
// du fichier.
describe('CrmCockpit — L5S-181 l’or va à l’action suivante, à rien d’autre', () => {
  it('file et cartes montrées : « Appeler » est le seul bouton doré de l’écran', async () => {
    const avant = window.matchMedia
    mockMatchMedia((q) => q === '(min-width: 1280px)')
    vi.spyOn(crmApi, 'getRelanceEtapesDues').mockResolvedValue(reponseContrat('crm', 'relance_etape_v2'))
    vi.spyOn(crmApi, 'getListeFroide').mockResolvedValue({
      data: { ...exempleContrat('crm', 'liste_froide'), peut_prendre: true, prise_max: 30, prise_proposee: 10, raison: '' },
    })
    try {
      mount({ coque: configCrm })
      await screen.findByRole('button', { name: 'Prendre 10 fiches' })
      expect(screen.getByRole('button', { name: 'Appliquer' })).toBeInTheDocument()
      await waitFor(() => expect(document.querySelector('.cs-action__principal--dore')).toBeInTheDocument())
      const dores = [...document.querySelectorAll('button, a')]
        .filter((b) => /(^|\s)bg-primary(\s|$)/.test(b.className) || b.matches('.cs-action__principal--dore'))
      expect(dores.map((b) => b.textContent.trim())).toEqual(['Appeler'])
    } finally {
      window.matchMedia = avant
    }
  })
})

describe('PARAM-CADENCE — panneau « Où en est la chaîne » (E6)', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('affiche les trois tuiles depuis le contrat committé, avec liens et « et N autres »', async () => {
    const servi = exempleContrat('crm', 'chaine_commerciale')
    // Le premier dossier servi reçoit un nom neutre, après lecture de l'exemple.
    const [premier, ...autres] = servi.joints_sans_devis.leads
    const donnees = {
      ...servi,
      joints_sans_devis: {
        ...servi.joints_sans_devis, leads: [{ ...premier, prenom: 'Compte', nom: 'A' }, ...autres],
      },
    }
    vi.spyOn(crmApi, 'getChaineCommerciale').mockResolvedValue({ data: donnees })
    mount()
    const panneau = await screen.findByTestId('chaine-commerciale-panel')
    expect(panneau).toHaveTextContent('Où en est la chaîne')
    expect(screen.getByTestId('chaine-total-joints_sans_devis')).toHaveTextContent('3')
    expect(screen.getByTestId('chaine-total-visites_a_venir')).toHaveTextContent('1')
    expect(screen.getByTestId('chaine-total-devis_a_preparer')).toHaveTextContent('2')
    // Chaque dossier servi est un LIEN vers sa fiche (/crm/leads?lead=<id>).
    const lien = screen.getByRole('link', { name: 'Compte A' })
    expect(lien).toHaveAttribute('href', '/crm/leads?lead=1489')
    // « et N autres » : total (3) > le seul dossier servi → N = 2 ; la
    // limite (5) affichée vient du contrat, jamais devinée côté écran.
    const tuileJoints = screen.getByTestId('chaine-tuile-joints_sans_devis')
    expect(tuileJoints).toHaveTextContent('et 2 autres')
    expect(tuileJoints).toHaveTextContent('5')
    // total (2) > 1 dossier servi → N = 1, singulier (« autre », pas « autres »).
    expect(screen.getByTestId('chaine-tuile-devis_a_preparer')).toHaveTextContent('et 1 autre')
    // total === le nombre de dossiers servis (1) → pas de « et N autres ».
    expect(screen.getByTestId('chaine-tuile-visites_a_venir'))
      .not.toHaveTextContent(/et \d+ autres?/)
  })

  it('état vide (`exemple_vide`) : une ligne neutre par tuile', async () => {
    const vide = exempleContrat('crm', 'chaine_commerciale', 'exemple_vide')
    vi.spyOn(crmApi, 'getChaineCommerciale').mockResolvedValue({ data: vide })
    mount()
    await screen.findByTestId('chaine-commerciale-panel')
    expect(screen.getAllByText('Aucune fiche.')).toHaveLength(3)
  })

  it('erreur réseau : la chaîne le dit, le reste du cockpit tient', async () => {
    vi.spyOn(crmApi, 'getChaineCommerciale').mockRejectedValue(new Error('network'))
    mount()
    expect(screen.getByRole('heading', { name: 'CRM' })).toBeInTheDocument()
    expect(await screen.findByText('La chaîne commerciale n’a pas pu être chargée.')).toBeInTheDocument()
    expect(screen.queryByTestId('chaine-commerciale-panel')).not.toBeInTheDocument()
  })
})

// COCKPIT-CONTRÔLE passe 2 (fondateur, 30/09/2026) — UNE seule page, le MÊME ordre
// pour tous les rôles (aucune branche par rôle). Depuis L5S-134 (nouveau dessin) :
// « Contrôle du suivi », la file du jour, puis en-tête, insights, chaîne et grille ;
// l'ancienne vue « Adhérence » et les tuiles perso CKP4 ont quitté la page.
// Charges utiles = les exemples COMMITTÉS du contrat (PACT10).
describe('COCKPIT-CONTRÔLE passe 2 — un seul ordre de page pour tous les rôles', () => {
  beforeEach(() => {
    vi.spyOn(crmApi, 'getControleSuivi').mockResolvedValue(reponseContrat('crm', 'controle_suivi'))
    vi.spyOn(crmApi, 'getRelanceEtapesDues').mockResolvedValue(reponseContrat('crm', 'relance_etape_v2'))
    vi.spyOn(crmApi, 'getChaineCommerciale').mockResolvedValue(reponseContrat('crm', 'chaine_commerciale'))
    // Espion SANS remplacement sur le client HTTP : on relève les routes que le
    // cockpit demande vraiment (les autres widgets reçoivent la réponse vide posée en haut).
    vi.spyOn(api, 'get')
  })
  afterEach(() => { vi.restoreAllMocks() })

  /** Vrai si `a` précède `b` dans l'ordre du document. */
  const precede = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  async function monterEtAttendre(role) {
    mount({ role })
    // Les deux blocs ont chargé leurs données (ils ne sont plus des squelettes).
    await screen.findByTestId('controle-verdict')
    await screen.findAllByTestId('relance-etape-row')
    await screen.findByTestId('chaine-commerciale-panel')
    return {
      controle: screen.getByTestId('cockpit-controle-suivi'),
      file: screen.getByTestId('cockpit-file'),
      insights: screen.getByTestId('crm-insights-stub'),
      chaine: screen.getByTestId('chaine-commerciale-panel'),
      dormants: screen.getByTestId('dormant-accounts-stub'),
    }
  }

  // Les blocs de la page, par leur hook DOM, dans l'ordre où on les rencontre.
  const BLOCS = [
    'cockpit-file', 'cockpit-controle-suivi', 'crm-cockpit-stats', 'crm-insights-stub',
    'chaine-commerciale-panel', 'kpi-relances-panel', 'placement-anciens-leads-card', 'dormant-accounts-stub',
    'portfolio-widget-stub',
  ]
  const ordreDuDocument = () => [...document.querySelectorAll('[data-testid]')]
    .map((el) => el.getAttribute('data-testid'))
    .filter((id) => BLOCS.includes(id))

  it.each(['admin', 'responsable', 'normal'])(
    '%s : le MÊME ordre — contrôle, file, puis en-tête, insights, chaîne et la grille (étroit, L5S-286)',
    async (role) => {
      await monterEtAttendre(role)
      expect(ordreDuDocument()).toEqual([
        'cockpit-controle-suivi', 'cockpit-file', 'crm-cockpit-stats', 'crm-insights-stub',
        'chaine-commerciale-panel', 'kpi-relances-panel',
        // La carte de placement se gate elle-même aux rôles responsable / admin
        // (MRY33) : c'est la SEULE différence entre les rôles.
        ...(role === 'normal' ? [] : ['placement-anciens-leads-card']),
        'dormant-accounts-stub', 'portfolio-widget-stub',
      ])
    },
  )

  it('le contrôle est là pour tous les rôles — jamais caché —, replié par défaut : le bandeau, pas la frise', async () => {
    for (const role of ['admin', 'responsable', 'normal']) {
      const { unmount } = mount({ role })
      await screen.findByTestId('controle-verdict')
      expect(within(screen.getByTestId('cockpit-controle-suivi')).getByTestId('controle-suivi-panel'))
        .toBeInTheDocument()
      // Sous 1280 px : replié sur une ligne (le signe du verdict et les points à voir), puis son bandeau.
      const bloc = await screen.findByRole('button', { name: /^Contrôle : (\d+ points? à voir|rien à signaler|à surveiller)$/ })
      expect(bloc).toHaveAttribute('aria-expanded', 'false')
      fireEvent.click(bloc)
      expect(screen.getByRole('button', { name: 'Voir le détail' })).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByTestId('controle-frise')).not.toBeInTheDocument()
      unmount()
    }
  })

  it('le même titre de file pour tous les rôles ; « Ma journée » a quitté la page', async () => {
    for (const role of ['admin', 'responsable', 'normal']) {
      const { unmount } = mount({ role })
      await screen.findAllByTestId('relance-etape-row')
      // L5S-186 — dans la coque, le titre est au-dessus de la file : le compte servi, ou « À faire aujourd'hui ».
      expect(screen.getByRole('heading', { name: /^(\d+ relances? à faire|À faire aujourd'hui)$/ })).toBeInTheDocument()
      expect(screen.queryByText(/Ma journée/)).not.toBeInTheDocument()
      unmount()
    }
  })

  it.each(['admin', 'normal'])('%s : le contrôle puis la file sont AU-DESSUS du reste de la page (L5S-134, L5S-286)', async (role) => {
    const {
      controle, file, insights, chaine, dormants,
    } = await monterEtAttendre(role)
    const entete = screen.getByRole('heading', { name: 'CRM' })
    expect(precede(controle, file)).toBe(true)
    ;[entete, insights, chaine, dormants].forEach((reste) => expect(precede(file, reste)).toBe(true))
  })

  it('pleine largeur : ni le contrôle ni la file ne sont dans la grille à deux colonnes', async () => {
    const { controle, file } = await monterEtAttendre('admin')
    expect(controle.closest('.md\\:grid-cols-2')).toBeNull()
    expect(file.closest('.md\\:grid-cols-2')).toBeNull()
    // Le reste de la page (comptes dormants…) reste, lui, dans la grille du bas.
    expect(screen.getByTestId('dormant-accounts-stub').closest('.md\\:grid-cols-2')).not.toBeNull()
  })

  it('l\'ancienne vue « Adhérence » et les tuiles perso CKP4 ont quitté la page (les deux rôles)', async () => {
    for (const role of ['admin', 'normal']) {
      const { unmount } = mount({ role })
      // Un rôle après l'autre, par construction.
      await screen.findByTestId('controle-verdict')
      expect(screen.queryByTestId('adherence-relances-panel')).not.toBeInTheDocument()
      expect(screen.queryByTestId('mes-stats-relance-tuiles')).not.toBeInTheDocument()
      unmount()
    }
    // Le code mort a suivi : plus aucune méthode cliente pour ces deux routes
    // serveur (`kpi-adherence/`, `mes-stats/` — les routes restent côté serveur)…
    expect(crmApi.getKpiAdherence).toBeUndefined()
    expect(crmApi.getMesStatsRelance).toBeUndefined()
    // … et le cockpit n'en demande aucune (l'espion a bien vu passer d'autres routes).
    const routes = api.get.mock.calls.map(([url]) => String(url))
    expect(routes.length).toBeGreaterThan(0)
    expect(routes.filter((url) => /kpi-adherence|mes-stats/.test(url))).toEqual([])
  })

  it('le contrôle et la file lisent chacun leur route, une fois', async () => {
    await monterEtAttendre('admin')
    expect(crmApi.getControleSuivi).toHaveBeenCalledTimes(1)
    expect(crmApi.getControleSuivi).toHaveBeenCalledWith({ jours: 14 })
    expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith({ scope: 'all' })
  })

  it('un geste réussi dans la file fait RELIRE le contrôle (le bandeau ne reste pas sur un retard déjà traité)', async () => {
    vi.spyOn(crmApi, 'marquerRelanceEtapeSautee').mockResolvedValue({ data: { statut: 'sautee' } })
    await monterEtAttendre('responsable')
    expect(crmApi.getControleSuivi).toHaveBeenCalledTimes(1)
    await ouvrirLaFile()
    const sautable = lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))
      .find((ligne) => within(ligne).queryByRole('button', { name: /Sauter/ }))
    fireEvent.click(within(sautable).getByRole('button', { name: /Sauter/ }))
    fireEvent.click(within(sautable).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalled())
    await waitFor(() => expect(crmApi.getControleSuivi).toHaveBeenCalledTimes(2))
    expect(crmApi.getControleSuivi).toHaveBeenLastCalledWith({ jours: 14 })
  })
})

/* Ce qui se voit quand UN chargement du cockpit échoue : chaque appel rejette à son
   tour, tous les autres répondent l'exemple du contrat (ou une liste vide). Une panne
   nomme ce qui manque et se relance ; « constat » = la panne ne dit rien à l'écran. */
describe('CrmCockpit — ce qui se voit quand un chargement échoue', () => {
  const INDISPONIBLE = 'Indisponible pour le moment.'
  const panne = () => Promise.reject(new Error('panne de test'))

  beforeEach(() => {
    const reponses = {
      getControleSuivi: reponseContrat('crm', 'controle_suivi'),
      getRelanceEtapesDues: reponseContrat('crm', 'relance_etape_v2'),
      getChaineCommerciale: reponseContrat('crm', 'chaine_commerciale'),
      getCadencesEchues: reponseContrat('crm', 'cadences_echues'),
      getKpiPremierContact: reponseContrat('crm', 'kpi_premier_contact'),
      getKpiCadences: reponseContrat('crm', 'kpi_cadences'),
      getListeFroide: reponseContrat('crm', 'liste_froide'),
      getComptesDormants: { data: { results: [] } },
      getMonPortefeuille: { data: { results: [] } },
      getObjectifsAttainment: { data: [] },
      getRoiSources: { data: [] },
      getSlaBreach: { data: { count: 0, results: [] } },
    }
    Object.entries(reponses).forEach(([methode, reponse]) => {
      vi.spyOn(crmApi, methode).mockResolvedValue(reponse)
    })
  })
  afterEach(() => { vi.restoreAllMocks() })

  /** Attend que les blocs qui chargent au montage aient tous répondu. */
  async function attendreLesBlocs(sauf) {
    if (sauf !== 'controle') await screen.findByTestId('controle-verdict')
    if (sauf !== 'file') await screen.findAllByTestId('relance-etape-row')
    if (sauf !== 'chaine') await screen.findByTestId('chaine-commerciale-panel')
    if (sauf !== 'froide') await screen.findByTestId('liste-froide-card')
    // F6 — sans file lue, le compte « à clore » ne se dit pas.
    if (sauf !== 'echues' && sauf !== 'file') await screen.findByTestId('cad99-cadences-echues')
  }

  it('contrôle du suivi en panne : son bloc dit « Indisponible » et offre « Réessayer », la file reste', async () => {
    crmApi.getControleSuivi.mockImplementation(panne)
    mount()
    await attendreLesBlocs('controle')
    const controle = within(screen.getByTestId('cockpit-controle-suivi'))
    expect(await controle.findByText(INDISPONIBLE)).toBeInTheDocument()
    // Replié, son résumé dit déjà la panne ; « Réessayer » est à un clic.
    fireEvent.click(screen.getByRole('button', { name: 'Contrôle : indisponible, réessayer' }))
    expect(controle.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  /** La panne se lit dans un bloc d'alerte ; « Réessayer » relance ce chargement. */
  async function relancer(message, methode, reponse) {
    const bloc = (await screen.findByText(message)).closest('[role="alert"]')
    expect(bloc).not.toBeNull()
    crmApi[methode].mockResolvedValue(reponse)
    fireEvent.click(within(bloc).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByText(message)).not.toBeInTheDocument())
  }

  it('file du jour en panne : elle le dit et « Réessayer » la recharge', async () => {
    crmApi.getRelanceEtapesDues.mockImplementation(panne)
    mount()
    await attendreLesBlocs('file')
    await relancer('La file du jour n’a pas pu être chargée.', 'getRelanceEtapesDues',
      reponseContrat('crm', 'relance_etape_v2'))
    const file = within(screen.getByTestId('cockpit-file'))
    expect(await file.findAllByTestId('relance-etape-row')).not.toHaveLength(0)
  })

  it('constat : cadences échues en panne : la ligne « à clore » disparaît sans rien dire', async () => {
    crmApi.getCadencesEchues.mockImplementation(panne)
    mount()
    await attendreLesBlocs('echues')
    expect(screen.queryByTestId('cad99-cadences-echues')).not.toBeInTheDocument()
    expect(screen.queryByText(INDISPONIBLE)).not.toBeInTheDocument()
  })

  it('chaîne commerciale en panne : elle le dit et « Réessayer » la recharge', async () => {
    crmApi.getChaineCommerciale.mockImplementation(panne)
    mount()
    await attendreLesBlocs('chaine')
    await relancer('La chaîne commerciale n’a pas pu être chargée.', 'getChaineCommerciale',
      reponseContrat('crm', 'chaine_commerciale'))
    expect(await screen.findByTestId('chaine-commerciale-panel')).toBeInTheDocument()
  })

  it.each(['getKpiPremierContact', 'getKpiCadences'])(
    '%s en panne : la carte « Premier contact & relances » le dit et « Réessayer » la recharge',
    async (methode) => {
      crmApi[methode].mockImplementation(panne)
      mount()
      await attendreLesBlocs()
      await relancer('Les chiffres de premier contact et de relances n’ont pas pu être chargés.',
        methode, reponseContrat('crm', methode === 'getKpiCadences' ? 'kpi_cadences' : 'kpi_premier_contact'))
      const carte = within(screen.getByTestId('kpi-relances-panel'))
      expect(await carte.findByText('Relances complètes')).toBeInTheDocument()
    },
  )

  it('liste froide en panne : elle le dit et « Réessayer » la recharge', async () => {
    crmApi.getListeFroide.mockImplementation(panne)
    mount()
    await attendreLesBlocs('froide')
    await relancer('La liste froide n’a pas pu être chargée.', 'getListeFroide',
      reponseContrat('crm', 'liste_froide'))
    expect(await screen.findByTestId('liste-froide-vivier')).toBeInTheDocument()
  })

  it.each([
    ['getChaineCommerciale', 'chaine', 'chaine-commerciale-panel'],
    ['getListeFroide', 'froide', 'liste-froide-card'],
  ])('%s refusé (403) : un droit manquant n’est pas une panne, le bloc reste absent', async (methode, nom, testid) => {
    crmApi[methode].mockRejectedValue(Object.assign(new Error('refus'), { response: { status: 403 } }))
    mount()
    await attendreLesBlocs(nom)
    expect(screen.queryByTestId(testid)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument()
  })

  it('la liste froide, quand elle répond, se range avant les comptes dormants', async () => {
    mount()
    await attendreLesBlocs()
    const froide = screen.getByTestId('liste-froide-card')
    expect(froide.compareDocumentPosition(screen.getByTestId('dormant-accounts-stub'))
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('constat : clients / leads en échec : les compteurs de tête restent affichés, sans message', async () => {
    // La tranche Redux porte l'erreur ; l'en-tête ne la lit pas.
    const store = configureStore({
      reducer: {
        crm: (state = { clients: [], leads: [], loading: false, error: 'panne de test' }) => state,
        auth: (state = { role: 'admin' }) => state,
      },
    })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/crm/cockpit']}>
          <ThemeProvider><CrmCockpit configCoque={configCrm} /></ThemeProvider>
        </MemoryRouter>
      </Provider>,
    )
    await attendreLesBlocs()
    expect(screen.getByTestId('crm-cockpit-stats')).toHaveTextContent('Leads actifs')
    expect(screen.queryByText(/panne de test/)).not.toBeInTheDocument()
    expect(screen.queryByText(INDISPONIBLE)).not.toBeInTheDocument()
  })

  // Les comptes dormants, le portefeuille et les insights sont doublés dans ce
  // fichier : leur panne se lit sur le composant réel, monté seul.
  async function monterSeul(chemin) {
    const { default: Bloc } = await vi.importActual(chemin)
    render(
      <Provider store={makeStore()}>
        <MemoryRouter><Bloc /></MemoryRouter>
      </Provider>,
    )
  }

  it.each([
    ['comptes dormants', './DormantAccountsWidget', 'getComptesDormants'],
    ['portefeuille', './dashboard/PortfolioWidget', 'getMonPortefeuille'],
  ])('%s en panne : la carte dit « Indisponible »', async (nom, chemin, methode) => {
    crmApi[methode].mockImplementation(panne)
    await monterSeul(chemin)
    expect(await screen.findByText(INDISPONIBLE)).toBeInTheDocument()
  })

  it.each(['getObjectifsAttainment', 'getRoiSources', 'getSlaBreach'])(
    'insights, %s en panne : sa carte dit « Données indisponibles », les deux autres se lisent',
    async (methode) => {
      crmApi[methode].mockImplementation(panne)
      const { default: Insights, resetInsightsCache } = await vi.importActual('./leads/CrmInsightsPanel')
      resetInsightsCache()
      render(
        <Provider store={makeStore()}>
          <MemoryRouter><Insights /></MemoryRouter>
        </Provider>,
      )
      expect(await screen.findByText('Données indisponibles — réessayez.')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByText('Chargement…')).not.toBeInTheDocument())
      expect(screen.getAllByText('Données indisponibles — réessayez.')).toHaveLength(1)
    },
  )

  // L5S-226 — deux nombres, deux règles (`_premier_contact_hors_delai` retire les jours non ouvrés, `sla-breach` compte
  // toutes les heures) : sur la même page, chacun dit la sienne.
  it('L5S-226 « premier contact » : le contrôle et la carte SLA nomment chacun leur règle', async () => {
    const { default: Insights, resetInsightsCache } = await vi.importActual('./leads/CrmInsightsPanel')
    const { titreDeListe, regleDeListe } = await vi.importActual('../../features/crm/relances/controle/DetailControle')
    resetInsightsCache()
    crmApi.getSlaBreach.mockImplementation(() => Promise.resolve({ data: { sla_hours: 24, count: 948, ids: [], results: [] } }))
    render(<Provider store={makeStore()}><MemoryRouter><Insights /></MemoryRouter></Provider>)
    const carte = (await screen.findByText(/non contactés depuis plus de 24 h/)).textContent
    const controle = titreDeListe('premier_contact_hors_delai', { premier_contact_heures: 24 })
    expect(controle).toBe('Premier contact hors délai (24 h, jours non ouvrés retirés)')
    expect(carte).not.toMatch(/jours non ouvrés/)
    // La carte dit SA règle, à côté de son nombre : toutes les heures, en face du contrôle qui en retire.
    expect(screen.getByTestId('sla-regle')).toHaveTextContent(
      'Toutes les heures comptent ici, nuits et jours non ouvrés compris, ainsi que les fiches reprises de l’ancien CRM. '
      + 'Le contrôle du suivi retire ces jours et ces fiches : son nombre peut être plus petit.')
    // L'écart entre les deux nombres est servi et dit ; sans clé servie, rien n'est inventé.
    expect(regleDeListe({ total: 848, regle: 'Règle servie.', delai_calendaire_seul: 100 }))
      .toBe('Règle servie. 100 autres fiches ne sont hors délai qu’en comptant les jours non ouvrés : la carte « SLA premier contact » les compte.')
    expect(regleDeListe({ delai_calendaire_seul: 1 })).toMatch(/^1 autre fiche n’est hors délai/)
    for (const bloc of [undefined, {}, { regle: null, delai_calendaire_seul: 0 }]) expect(regleDeListe(bloc)).toBe('')
  })
})

describe('CrmCockpit — L5S-224 (un compteur attend au lieu d’afficher zéro)', () => {
  const tuile = (nom) => within(screen.getByTestId('crm-cockpit-stats'))
    .getByRole('button', { name: new RegExp(`^${nom}`) })
  const servis = (total, perdus) => ({ data: { ...exempleContrat('crm', 'lead_compteurs'), total, perdus } })

  it('réponse retardée : ni zéro ni total partiel, puis le nombre', async () => {
    let finir
    servirCompteurs(() => new Promise((ok) => { finir = () => ok(servis(7, 2)) }))
    // La tranche porte déjà des leads : ils ne sont pas comptés.
    mount({ leads: [{ id: 1, is_archived: false, perdu: false }] })
    expect(tuile('Leads actifs')).toHaveTextContent('chargement en cours')
    expect(tuile('Leads actifs')).not.toHaveTextContent(/\d/)
    await waitFor(() => expect(finir).toBeTypeOf('function'))
    finir()
    await waitFor(() => expect(tuile('Leads actifs')).toHaveTextContent('5'))
    expect(screen.queryByTestId('cockpit-compteurs-panne')).not.toBeInTheDocument()
  })

  it('réponse en échec : un message le dit, jamais un nombre, et « Réessayer » relit', async () => {
    let panne = true
    servirCompteurs(() => (panne ? Promise.reject(new Error('panne de test')) : Promise.resolve(servis(3, 0))))
    mount()
    const bloc = await screen.findByTestId('cockpit-compteurs-panne')
    expect(bloc).toHaveTextContent('Le nombre de leads actifs n’a pas pu être chargé.')
    expect(tuile('Leads actifs')).toHaveTextContent('indisponible')
    expect(tuile('Leads actifs')).not.toHaveTextContent(/\d/)
    panne = false
    fireEvent.click(within(bloc).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(tuile('Leads actifs')).toHaveTextContent('3'))
    expect(screen.queryByTestId('cockpit-compteurs-panne')).not.toBeInTheDocument()
  })

  it('réponse sans les deux entiers attendus : « indisponible », jamais un nombre inventé', async () => {
    servirCompteurs(() => Promise.resolve({ data: { total: 12 } }))
    mount()
    await screen.findByTestId('cockpit-compteurs-panne')
    expect(tuile('Leads actifs')).toHaveTextContent('indisponible')
    expect(tuile('Leads actifs')).not.toHaveTextContent(/\d/)
  })
})

// L5S-136 — la coupe à 50 se vérifie sur l'écran qui la porte, pas sur le seul crochet.
describe('CrmCockpit — L5S-136 la file ne dessine que 50 lignes à l’ouverture', () => {
  it('L5S-136 393 étapes servies : 50 lignes dans la page, puis 100 ; les pastilles comptent la file entière', async () => {
    const DUES = reponseContrat('crm', 'relance_etape_v2').data
    const results = Array.from({ length: 393 }, (_, i) => ({
      ...DUES.results[0], id: 5000 + i, lead: 6000 + i, lead_nom: `Client ${i}`,
    }))
    vi.spyOn(crmApi, 'getRelanceEtapesDues').mockResolvedValue({
      data: { ...DUES, count: 393, results, file: { maintenant: 393, demain: 0, semaine: 393, traitees_aujourdhui: 0 } },
    })
    mount()
    const lignes = () => lignesDeLaFile(within(screen.getByTestId('cockpit-file')).queryAllByTestId('relance-etape-row'))
    const suite = await screen.findByRole('button', { name: 'Voir les 50 suivantes' }, { timeout: 20000 })
    const pastilles = () => screen.getByRole('group', { name: 'Filtrer par type' }).textContent
    const comptes = pastilles()
    expect(comptes).toContain('393')
    expect(lignes()).toHaveLength(50)
    fireEvent.click(suite)
    expect(lignes()).toHaveLength(100)
    expect(pastilles()).toBe(comptes)
  }, 60000)
})
