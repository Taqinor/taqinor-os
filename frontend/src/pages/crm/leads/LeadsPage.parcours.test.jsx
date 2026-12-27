/* Nouveau fichier car : aucun test existant de la page ne fige son adresse ni sa
   session en la RENDANT. Regardés :
   - LeadsPage.droits.test.jsx : page rendue, mais il ne couvre que les droits par
     code (ses attentes et son montage n'ont pas d'adresse observable) ;
   - LeadsPageUrlFilters.test.mjs, urlFilters.test.mjs, les autres
     LeadsPage*.test.mjs : ils lisent le code source ou le module pur, ils ne
     rendent jamais la page ;
   - ArchivedAccess.test.jsx : composants isolés (FilterBar, ArchivedSearchHint),
     pas la page ;
   - views/ListView.confirmMaison.test.jsx : la vue liste seule, sans la page ;
     il simule le toast, donc ne voit ni le texte affiché ni « Annuler ».

   Store Redux et page réels ; seul le réseau (`crmApi`) est simulé. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, screen, waitFor, fireEvent, within, act, configure } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import {
  MemoryRouter, RouterProvider, createMemoryRouter, useLocation, useNavigationType,
} from 'react-router-dom'
import crmReducer from '../../../features/crm/store/crmSlice'
import {
  PIPELINE_STAGES, STAGE_LABELS, COLD_STAGE, CONVERSION_STAGE, EMPTY_FILTERS, CANAL_LABELS,
} from '../../../features/crm/stages'
import { RAISONS_FROID } from '../../../features/crm/raisonsFroid'

vi.mock('../../../api/crmApi', () => {
  const vide = () => Promise.resolve({ data: [] })
  const defaut = {}
  return { default: new Proxy(defaut, { get: (t, k) => (k in t ? t[k] : (t[k] = vi.fn(vide))) }) }
})

import crmApi from '../../../api/crmApi'
import recordsApi from '../../../api/recordsApi'
import ventesApi from '../../../api/ventesApi'
import BulkActionBar from './BulkActionBar'
import LeadsPage from './LeadsPage'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { ThemeProvider } from '../../../design/ThemeProvider'
import { Toaster } from '../../../ui/Toaster'
import { mockMatchMedia } from '../../../test/matchMedia'
import { documentContrat, exempleContrat } from '../../../test/fixtures/contractSamples'
import { installerShimsJsdom } from '../../../test/shimsEcran'
import LeadWorkspace from '../../../features/crm/workspace/LeadWorkspace'

// Le vrai DndContext, dont on capte `onDragEnd` : un dépôt sur une colonne n'est
// pas jouable dans jsdom (toutes les boîtes mesurent zéro).
const dnd = vi.hoisted(() => ({ onDragEnd: null }))
vi.mock('@dnd-kit/core', async (charger) => {
  const reel = await charger()
  // Enveloppe transparente : le contexte reste le vrai.
  const DndContext = (props) => {
    dnd.onDragEnd = props.onDragEnd
    return <reel.DndContext {...props} />
  }
  return { ...reel, DndContext }
})

// La vue liste est `lazy` : elle se transforme ici, pas sous le délai d'un `findBy`.
await import('./views/ListView')

// La page entière est lourde à rendre : sur une machine chargée, la seconde par défaut d'un `findBy` ne suffit pas
// (vu une fois : « recherche sans lead actif » en échec dans une passe du dossier entier, vert seul).
configure({ asyncUtilTimeout: 10000 })

const [PREMIERE] = PIPELINE_STAGES
const LISTE = exempleContrat('crm', 'lead_list')
const lead = (id, nom, plus = {}) => ({
  ...LISTE.results[0], id, nom, prenom: '', societe: '', stage: PREMIERE, owner: null, owner_nom: '',
  devis: [], tags: [], perdu: false, is_archived: false, stage_since_days: 1, ...plus,
})
const LEADS = [
  lead(1, 'Alpha', { owner_nom: 'moi', score_label: 'Froid' }),
  lead(2, 'Bravo', { owner_nom: 'collegue', score_label: 'Chaud' }),
]

// Le rôle de repli (`auth.role`) décide le défaut « Mes leads » ; les permissions
// ouvrent les gestes (mêmes codes CRM que LeadsPage.droits.test.jsx).
const PERMISSIONS = ['crm_voir', 'crm_creer', 'crm_modifier', 'crm_export']

function Adresse() {
  // `data-navigation` : PUSH, REPLACE ou POP (dernière écriture d'adresse).
  return <div data-testid="adresse" data-navigation={useNavigationType()}>{useLocation().search}</div>
}
const params = () => new URLSearchParams(screen.getByTestId('adresse').textContent)

function monter({ role = 'responsable', url = '/crm/leads', permissions = PERMISSIONS } = {}) {
  const auth = { role, permissions, user: { id: 5, username: 'moi', is_staff: false } }
  const store = configureStore({
    reducer: { crm: crmReducer, auth: (s = auth) => s },
    middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
  })
  return render(
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter initialEntries={[url]}>
          <ConfirmProvider>
            <LeadsPage />
            <Adresse />
            <Toaster />
          </ConfirmProvider>
        </MemoryRouter>
      </ThemeProvider>
    </Provider>,
  )
}

// Le premier montage à froid de la page dépasse la seconde par défaut.
const attendreLead = (nom) => screen.findByRole('button', { name: nom }, { timeout: 10000 })
const attendreCarte = (nom) => screen.findByText(nom, {}, { timeout: 10000 })
const recherche = () => screen.getByPlaceholderText('Rechercher nom, téléphone, email…')
const chip = (nom) => screen.getByRole('button', { name: nom })

beforeEach(() => {
  mockMatchMedia(false)
  crmApi.getLeads.mockResolvedValue({ data: { ...LISTE, results: LEADS, next: null } })
  // `clearAllMocks` garde les réponses posées : sans vue enregistrée par défaut.
  crmApi.listSavedViews.mockResolvedValue({ data: [] })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  sessionStorage.clear()
  localStorage.clear()
})

describe('LeadsPage — adresse et session', () => {
  it('une recherche, un filtre rapide et la vue se lisent dans l\'adresse et reviennent après démontage', async () => {
    monter()
    await attendreCarte('Alpha')
    expect(screen.getByTestId('adresse').textContent).toBe('')

    await userEvent.type(recherche(), 'Brav')
    await userEvent.click(chip(/^Chauds/))
    await userEvent.click(screen.getByRole('radio', { name: 'Vue liste' }))
    await waitFor(() => {
      expect(params().get('q')).toBe('Brav')
      expect(params().get('score')).toBe('chaud')
      expect(params().get('view')).toBe('liste')
    })
    expect([...params().keys()].sort()).toEqual(['q', 'score', 'view'])
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull())

    // Retour sur la page par le menu : adresse nue, la session rend filtre et vue.
    cleanup()
    monter()
    await attendreLead('Bravo')
    expect(recherche()).toHaveValue('Brav')
    expect(chip(/^Chauds/)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()
    await waitFor(() => {
      expect(params().get('q')).toBe('Brav')
      expect(params().get('view')).toBe('liste')
    })
  })

  it('une adresse collée, sans session, rend le même écran et l\'emporte sur la session', async () => {
    sessionStorage.setItem('taqinor.leads.filters', JSON.stringify({ q: 'Alpha' }))
    sessionStorage.setItem('taqinor.leads.view', 'kanban')
    monter({ url: '/crm/leads?q=Bravo&view=liste' })
    await attendreLead('Bravo')
    expect(recherche()).toHaveValue('Bravo')
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()
  })

  it('rôle Commercial (palier « normal ») : « Mes leads » actif d\'office et écrit dans l\'adresse', async () => {
    monter({ role: 'normal' })
    await attendreCarte('Alpha')
    expect(chip('Mes leads')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Bravo')).toBeNull()
    await waitFor(() => expect(params().get('mesLeads')).toBe('true'))
  })

  it('autre rôle : « Mes leads » inactif, tous les leads visibles', async () => {
    monter({ role: 'responsable' })
    await attendreCarte('Alpha')
    expect(chip('Mes leads')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Bravo')).toBeInTheDocument()
    expect(params().has('mesLeads')).toBe(false)
  })

  it('« Mes leads » désactivé par le Commercial le reste au retour sur la page', async () => {
    monter({ role: 'normal' })
    await attendreCarte('Alpha')
    await userEvent.click(chip('Mes leads'))
    await attendreCarte('Bravo')

    cleanup()
    monter({ role: 'normal' })
    await attendreCarte('Bravo')
    expect(chip('Mes leads')).toHaveAttribute('aria-pressed', 'false')
  })

  // Comportement ACTUEL, figé tel quel : une puce cochée puis décochée avant les
  // 250 ms de la saisie ramène tous les filtres au défaut, ce que la barre
  // traite comme « Effacer les filtres » : la recherche tapée disparaît.
  it('une puce cochée puis décochée pendant la saisie efface le texte tapé', async () => {
    monter()
    await attendreCarte('Alpha')
    fireEvent.change(recherche(), { target: { value: 'Brav' } })
    fireEvent.click(chip('☎ Rappels'))
    fireEvent.click(chip('☎ Rappels'))
    await waitFor(() => expect(recherche()).toHaveValue(''))
    expect(screen.getByText('Alpha')).toBeInTheDocument()
  })
})

// Gestes de la page : chacun vérifie l'appel à `crmApi` ET le texte affiché.
describe('LeadsPage — gestes', () => {
  const VUE_LISTE = '/crm/leads?view=liste'
  const ligne = (nom) => screen.getByRole('button', { name: nom }).closest('tr')
  const barre = () => screen.getByRole('region', { name: 'Actions en masse' })

  // La file des toasts est globale : on vise le « Annuler » du message voulu.
  const annulerDe = (message) =>
    within(screen.getByText(message).closest('li')).getByRole('button', { name: 'Annuler' })

  async function monterListe() {
    monter({ url: VUE_LISTE })
    await attendreLead('Alpha')
  }

  it('ouvrir : cliquer le nom lit la fiche du lead et l\'affiche', async () => {
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[0], note: '' } })
    await monterListe()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(crmApi.getLead).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Alpha' }))

    const fiche = await screen.findByRole('dialog', {}, { timeout: 10000 })
    expect(within(fiche).getByRole('button', { name: 'Fermer' })).toBeInTheDocument()
    expect(fiche).toHaveTextContent('Alpha')
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(1))
  })

  it('archiver depuis une ligne : confirmation nommée, « Lead archivé. », il sort des actifs ; « Annuler » l\'y ramène', async () => {
    crmApi.archiverLead.mockResolvedValue({ data: { ...LEADS[0], is_archived: true } })
    crmApi.restaurerLead.mockResolvedValue({ data: LEADS[0] })
    crmApi.getLead.mockImplementation(async () => ({
      data: { ...LEADS[0], is_archived: crmApi.restaurerLead.mock.calls.length === 0 },
    }))
    await monterListe()

    await userEvent.click(within(ligne('Alpha')).getByRole('button', { name: 'Archiver' }))
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent('Archiver « Alpha » ?')
    expect(crmApi.archiverLead).not.toHaveBeenCalled()
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Archiver' }))

    expect(await screen.findByText('Lead archivé.')).toBeInTheDocument()
    expect(crmApi.archiverLead.mock.calls).toEqual([[1]])
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull())

    await userEvent.click(annulerDe('Lead archivé.'))
    await waitFor(() => expect(crmApi.restaurerLead.mock.calls).toEqual([[1]]))
    await attendreLead('Alpha')
    expect(within(ligne('Alpha')).getByRole('button', { name: 'Archiver' })).toBeInTheDocument()
    crmApi.getLead.mockReset()
  })

  it('action de masse : la charge envoyée, le bilan affiché, la relecture et « Annuler »', async () => {
    crmApi.bulkLeads.mockResolvedValue({
      data: { updated: 1, unchanged: 0, skipped: [{ id: 2, nom: 'Bravo', reason: 'devis en cours' }] },
    })
    await monterListe()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner Alpha' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner Bravo' }))
    expect(barre()).toHaveTextContent('2 sélectionnés')
    const lectures = crmApi.getLeads.mock.calls.length

    await userEvent.click(within(barre()).getByRole('button', { name: 'Archiver' }))

    expect(await screen.findByText('1 mis à jour · 1 ignoré — Bravo (devis en cours)')).toBeInTheDocument()
    expect(crmApi.bulkLeads.mock.calls).toEqual([[{ ids: [1, 2], action: 'archive' }]])
    expect(await screen.findByText('Leads archivés.')).toBeInTheDocument()
    await waitFor(() => expect(crmApi.getLead.mock.calls.map(([id]) => id)).toContain(1))
    expect(crmApi.getLeads.mock.calls.length).toBe(lectures)

    await userEvent.click(annulerDe('Leads archivés.'))
    await waitFor(() => expect(crmApi.bulkLeads).toHaveBeenLastCalledWith({ ids: [1, 2], action: 'unarchive' }))
  })

  it('vue enregistrée : l\'appliquer filtre la liste et donne son nom au sélecteur', async () => {
    crmApi.listSavedViews.mockResolvedValue({
      data: [{ id: 7, name: 'Chauds du jour', rank: 0, payload: { filters: { score: 'chaud' }, view: 'liste' } }],
    })
    // Une session existe déjà : la vue de rang 1 ne s'applique pas d'office.
    sessionStorage.setItem('taqinor.leads.view', 'liste')
    await monterListe()
    expect(crmApi.listSavedViews).toHaveBeenCalledWith('crm.leads')
    await userEvent.click(screen.getByRole('button', { name: 'Vues — vue active : Pipeline 2' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Chauds du jour/ }))

    expect(await screen.findByRole('button', { name: 'Vues — vue active : Chauds du jour 1' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull())
    await waitFor(() => expect(params().get('score')).toBe('chaud'))
  })

  it('vue enregistrée : la vue de rang 1 s\'applique d\'office à une connexion nue', async () => {
    crmApi.listSavedViews.mockResolvedValue({
      data: [{ id: 7, name: 'Chauds du jour', rank: 0, payload: { filters: { score: 'chaud' }, view: 'liste' } }],
    })
    monter()
    expect(await screen.findByRole('button', { name: 'Vues — vue active : Chauds du jour 1' },
      { timeout: 10000 })).toBeInTheDocument()
    expect(await attendreLead('Bravo')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()
  })

  it('vue enregistrée : « Enregistrer la vue actuelle… » envoie les filtres et la vue, puis la liste', async () => {
    let vues = []
    crmApi.listSavedViews.mockImplementation(() => Promise.resolve({ data: vues }))
    crmApi.createSavedView.mockImplementation((corps) => {
      vues = [{ id: 8, rank: 0, ...corps }]
      return Promise.resolve({ data: vues[0] })
    })
    await monterListe()
    await userEvent.click(screen.getByRole('button', { name: /^Vues —/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Enregistrer la vue actuelle/ }))
    await userEvent.type(await screen.findByLabelText('Nom de la vue enregistrée'), 'Ma vue')
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }))

    await waitFor(() => expect(crmApi.createSavedView.mock.calls).toEqual([[{
      page: 'crm.leads', name: 'Ma vue', payload: { filters: EMPTY_FILTERS, view: 'liste' },
    }]]))
    await userEvent.click(screen.getByRole('button', { name: /^Vues —/ }))
    expect(await screen.findByRole('menuitem', { name: /Ma vue/ })).toBeInTheDocument()
  })

  it('recherche sans lead actif : les archivés sont proposés et le clic les lit', async () => {
    const archive = lead(3, 'Charlie', { is_archived: true })
    crmApi.getLeads.mockImplementation((p) => Promise.resolve({
      data: { ...LISTE, results: p?.archived ? [...LEADS, archive] : LEADS, next: null },
    }))
    await monterListe()
    expect(crmApi.getLeads.mock.calls[0][0]).not.toHaveProperty('archived')

    await userEvent.type(recherche(), 'Charlie')
    expect(await screen.findByText(/Aucun lead actif ne correspond à « Charlie »/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Chercher aussi dans les leads archivés' }))

    expect(await attendreLead('Charlie')).toBeInTheDocument()
    expect(crmApi.getLeads).toHaveBeenLastCalledWith(
      { archived: 'all', page: 1, page_size: expect.any(Number) }, expect.anything())
    expect(screen.queryByText(/Aucun lead actif ne correspond/)).toBeNull()
  })
})

/* ── Barre d'actions en masse, sélection, perdu, relance ─────────────────── */

const VUE_LISTE_ = '/crm/leads?view=liste'
const barreMasse = () => screen.queryByRole('region', { name: 'Actions en masse' })
const coche = (nom) => screen.getByRole('checkbox', { name: `Sélectionner ${nom}` })
const menuCarte = async (nom) => {
  await userEvent.click(await screen.findByRole(
    'button', { name: `Actions du lead ${nom}` }, { timeout: 10000 }))
}
const servir = (...leads) => crmApi.getLeads.mockResolvedValue({
  data: { ...LISTE, count: leads.length, results: leads, next: null },
})

async function ouvrirListeEtCocher(...noms) {
  installerShimsJsdom({ pointerCapture: true })
  const rendu = monter({ url: VUE_LISTE_ })
  await attendreLead(noms[0])
  for (const nom of noms) await userEvent.click(coche(nom))
  return rendu
}

describe('LeadsPage — retour de la fiche dans la liste', () => {
  it('fermer la fiche repère la ligne ouverte', async () => {
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: VUE_LISTE_ })
    await userEvent.click(await attendreLead('Bravo'))
    const fiche = await screen.findByRole('dialog')
    expect(document.querySelector('tr.lv-row-repere')).toBeNull()
    await userEvent.click(within(fiche).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(document.querySelector('tr.lv-row-repere'))
      .toHaveAttribute('data-lead-id', '2'))
  })
})

describe('LeadsPage — barre d\'actions en masse', () => {
  it('vers l\'étape « au froid » : la raison est exigée, sans « plus tard à date », et envoyée', async () => {
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 1, unchanged: 0, skipped: [] } })
    await ouvrirListeEtCocher('Alpha')
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Étape' }))
    await userEvent.click(within(barreMasse()).getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: STAGE_LABELS[COLD_STAGE] }))

    const appliquer = within(barreMasse()).getByRole('button', { name: 'Appliquer' })
    expect(appliquer).toBeDisabled()

    await userEvent.click(within(barreMasse()).getByRole('combobox', { name: 'Raison de mise au Froid' }))
    const proposees = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(proposees).toEqual(RAISONS_FROID.map(([, libelle]) => libelle))
    // Le contrat serveur fait foi : tous ses codes sauf ceux en attente.
    const attendus = Object.entries(documentContrat('crm', 'lead').notes.codes_raison)
      .filter(([, etat]) => etat !== 'standby').map(([code]) => code).sort()
    expect(RAISONS_FROID.map(([code]) => code).sort()).toEqual(attendus)
    expect(attendus).not.toContain('plus_tard_date')

    const [code, libelle] = RAISONS_FROID[0]
    await userEvent.click(screen.getByRole('option', { name: libelle }))
    await userEvent.click(appliquer)
    await waitFor(() => expect(crmApi.bulkLeads.mock.calls).toEqual([[{
      ids: [1], action: 'set_stage', stage: COLD_STAGE, parc_raison: code,
    }]]))
  })

  it('les canaux proposés sont ceux des Paramètres : l\'ajouté s\'envoie, l\'archivé disparaît', async () => {
    const [[archive, libelleArchive]] = Object.entries(CANAL_LABELS)
    crmApi.getCanaux.mockImplementation(() => Promise.resolve({ data: [
      { cle: 'salon_habitat', libelle: 'Salon de l\'habitat', ordre: 1, archived: false },
      { cle: archive, libelle: libelleArchive, ordre: 2, archived: true },
    ] }))
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 1, unchanged: 0, skipped: [] } })
    await ouvrirListeEtCocher('Alpha')
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Plus d\'actions en masse' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Canal' }))
    await userEvent.click(within(barreMasse()).getByRole('combobox'))
    await screen.findAllByRole('option')
    const proposes = screen.getAllByRole('option').map((o) => o.textContent)
    expect(proposes).toContain('Salon de l\'habitat')
    expect(proposes).not.toContain(libelleArchive)

    await userEvent.click(screen.getByRole('option', { name: 'Salon de l\'habitat' }))
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Appliquer' }))
    await waitFor(() => expect(crmApi.bulkLeads.mock.calls).toEqual([[{
      ids: [1], action: 'set_canal', canal: 'salon_habitat',
    }]]))
  })

  it('la barre flotte dans son enveloppe, exporte la sélection et « Désélectionner » la ferme', async () => {
    crmApi.exportLeadsXlsx.mockRejectedValue(new Error('hors ligne'))
    await ouvrirListeEtCocher('Alpha', 'Bravo')
    expect(barreMasse().closest('.lp-bulk-float')).not.toBeNull()
    expect(barreMasse()).toHaveTextContent('2 sélectionnés')

    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Exporter Excel' }))
    await waitFor(() => expect(crmApi.exportLeadsXlsx.mock.calls).toEqual([[[1, 2]]]))

    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Désélectionner' }))
    expect(barreMasse()).toBeNull()
    expect(coche('Alpha')).not.toBeChecked()
  })

  it('Échap ferme la barre, et ses écouteurs clavier sont tous retirés', async () => {
    const actifs = new Set()
    const { addEventListener, removeEventListener } = window
    const poser = vi.spyOn(window, 'addEventListener').mockImplementation((type, fn, opts) => {
      if (type === 'keydown') actifs.add(fn)
      addEventListener.call(window, type, fn, opts)
    })
    const oter = vi.spyOn(window, 'removeEventListener').mockImplementation((type, fn, opts) => {
      if (type === 'keydown') actifs.delete(fn)
      removeEventListener.call(window, type, fn, opts)
    })
    try {
      const { unmount } = await ouvrirListeEtCocher('Alpha')
      fireEvent.keyDown(document.body, { key: 'Enter' })
      expect(barreMasse()).not.toBeNull()
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(barreMasse()).toBeNull()

      await userEvent.click(coche('Alpha'))
      unmount()
      expect(actifs.size).toBe(0)
    } finally {
      poser.mockRestore()
      oter.mockRestore()
    }
  })

  it('Échap ne vide jamais la sélection à travers une couche ouverte', async () => {
    await ouvrirListeEtCocher('Alpha')

    // Échap déjà consommé par un autre composant.
    const consommer = (e) => e.preventDefault()
    document.body.addEventListener('keydown', consommer)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    document.body.removeEventListener('keydown', consommer)
    expect(barreMasse()).not.toBeNull()

    // Menu « Plus » réellement ouvert : Échap ferme le menu, pas la sélection.
    await userEvent.click(within(barreMasse()).getByRole('button', { name: "Plus d'actions en masse" }))
    await screen.findByRole('menu')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(barreMasse()).not.toBeNull()

    // Chaque forme de couche ouverte, une par une.
    for (const attributs of [
      { role: 'dialog', 'data-state': 'open' },
      { role: 'menu', 'data-state': 'open' },
      { 'data-radix-popper-content-wrapper': '' },
    ]) {
      const couche = document.createElement('div')
      Object.entries(attributs).forEach(([k, v]) => couche.setAttribute(k, v))
      document.body.appendChild(couche)
      fireEvent.keyDown(document.body, { key: 'Escape' })
      couche.remove()
      expect(barreMasse()).not.toBeNull()
    }

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(barreMasse()).toBeNull()
  })

  it('pendant un glisser, la copie de la carte passe au-dessus de la barre (z 1200)', async () => {
    monter()
    await attendreCarte('Alpha')
    const carte = document.querySelector('[data-lead-id="1"]')
    fireEvent.mouseDown(carte, { button: 0, clientX: 100, clientY: 50 })
    fireEvent.mouseMove(document, { clientX: 140, clientY: 50 })
    await waitFor(() => expect(document.querySelector('[style*="z-index: 1200"]')).not.toBeNull())
    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })
    fireEvent.mouseUp(document)
  })

  it('chaque vue du sélecteur a une infobulle qui commence par son nom accessible', async () => {
    monter()
    await attendreCarte('Alpha')
    const radios = within(screen.getByRole('radiogroup', { name: 'Changer de vue' })).getAllByRole('radio')
    expect(radios).toHaveLength(6)
    for (const radio of radios) {
      const nom = radio.textContent.trim()
      expect(nom).not.toBe('')
      expect(radio.getAttribute('title')?.split(' — ')[0]).toBe(nom)
    }
    expect(screen.getByRole('radio', { name: 'Vue liste' }))
      .toHaveAttribute('title', 'Vue liste — la vue la plus dense')
  })
})

describe('LeadsPage — sélection élaguée par le filtre', () => {
  const TROIS = [lead(1, 'Alpha'), lead(2, 'Bravo'), lead(3, 'Charlie')]

  it('le filtre réduit la sélection agie sans la perdre : 3, puis 1, puis 3', async () => {
    servir(...TROIS)
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 1, unchanged: 0, skipped: [] } })
    await ouvrirListeEtCocher('Alpha', 'Bravo', 'Charlie')
    expect(barreMasse()).toHaveTextContent('3 sélectionnés')

    await userEvent.type(recherche(), 'Bravo')
    await waitFor(() => expect(barreMasse()).toHaveTextContent('1 sélectionné'))
    await userEvent.clear(recherche())
    await waitFor(() => expect(barreMasse()).toHaveTextContent('3 sélectionnés'))

    await userEvent.type(recherche(), 'Bravo')
    await waitFor(() => expect(barreMasse()).toHaveTextContent('1 sélectionné'))
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))
    await waitFor(() => expect(crmApi.bulkLeads.mock.calls[0]).toEqual([{ ids: [2], action: 'archive' }]))
  })

  it('un lead sélectionné mais disparu à la relecture sort du compte', async () => {
    servir(...TROIS)
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 3, unchanged: 0, skipped: [] } })
    await ouvrirListeEtCocher('Alpha', 'Bravo', 'Charlie')

    // La relecture des trois leads qui suit l'action de masse ne trouve plus Bravo.
    crmApi.getLead.mockImplementation((id) => (id === 2
      ? Promise.reject({ response: { status: 404 } })
      : Promise.resolve({ data: TROIS[id - 1] })))
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Bravo' })).toBeNull())
    await waitFor(() => expect(barreMasse()).toHaveTextContent('2 sélectionnés'))
  })
})

describe('LeadsPage — marquer perdu depuis la carte, la ligne et la prévision', () => {
  afterEach(() => { crmApi.getLead.mockReset() })
  // `perdus=avec` : par défaut un lead perdu quitte l'écran.
  const MOTIF = 'Budget'
  const perduOk = () => {
    crmApi.updateLead.mockImplementation(async (id, data) => {
      const ecrit = { data: { ...LEADS[0], ...data, id } }
      crmApi.getLead.mockResolvedValue(ecrit)
      return ecrit
    })
  }
  async function saisirMotif() {
    await userEvent.type(await screen.findByPlaceholderText('Motif de perte'), MOTIF)
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
  }
  async function depuisCarte(url) {
    monter({ url })
    await menuCarte('Alpha')
    await userEvent.click(await screen.findByRole('menuitem', { name: /Marquer perdu/ }))
  }
  async function depuisLigne() {
    monter({ url: `${VUE_LISTE_}&perdus=avec` })
    await attendreLead('Alpha')
    const rangee = screen.getByRole('button', { name: 'Alpha' }).closest('tr')
    await userEvent.click(within(rangee).getByRole('button', { name: 'Marquer perdu' }))
  }

  it.each([
    ['la carte du kanban', () => depuisCarte('/crm/leads?perdus=avec'), 'affiche'],
    ['la ligne de la liste', depuisLigne, 'affiche'],
    ['la carte de la prévision', () => depuisCarte('/crm/leads?view=prevision&perdus=avec'), 'retire'],
  ])('depuis %s : envoie le motif et met l\'écran à jour sans relire la liste', async (_, ouvrir, apres) => {
    perduOk()
    await ouvrir()
    const lectures = crmApi.getLeads.mock.calls.length

    await saisirMotif()

    await waitFor(() => expect(crmApi.updateLead.mock.calls).toEqual(
      [[1, { perdu: true, motif_perte: MOTIF }]]))
    if (apres === 'affiche') {
      expect(await screen.findByText('Perdu', { selector: '.lv-badge-perdu, .kb-card *' }))
        .toBeInTheDocument()
    } else {
      // La prévision ne compte que les leads ouverts : la carte en sort.
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Actions du lead Alpha' })).toBeNull())
    }
    expect(screen.queryByPlaceholderText('Motif de perte')).toBeNull()
    expect(crmApi.getLeads.mock.calls.length).toBe(lectures)
  })

  it('en échec : la fenêtre reste ouverte, le message serveur est sous le champ, sans toast', async () => {
    crmApi.updateLead.mockRejectedValue({
      response: { status: 400, data: { motif_perte: ['Motif refusé par le serveur.'] } },
    })
    await depuisCarte('/crm/leads')

    await saisirMotif()

    expect(await screen.findByText('Motif refusé par le serveur.')).toHaveAttribute('role', 'alert')
    expect(screen.getByPlaceholderText('Motif de perte')).toHaveValue(MOTIF)
    expect(screen.getAllByText('Motif refusé par le serveur.')).toHaveLength(1)
    expect(screen.queryByText('Perdu')).toBeNull()
  })

  it('carte du kanban : l\'espace tapé dans le motif s\'écrit', async () => {
    await depuisCarte('/crm/leads')
    const champ = await screen.findByPlaceholderText('Motif de perte')
    await userEvent.type(champ, 'Trop cher')
    expect(champ).toHaveValue('Trop cher')
  })

  it('sans le droit de modifier : aucune action « perdu », ni au menu ni en ligne', async () => {
    const droits = PERMISSIONS.filter((p) => p !== 'crm_modifier')
    monter({ permissions: droits })
    await attendreCarte('Alpha')
    await menuCarte('Alpha')
    expect(await screen.findByRole('menuitem', { name: 'Ouvrir' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Marquer perdu/ })).toBeNull()

    cleanup()
    monter({ url: VUE_LISTE_, permissions: droits })
    await attendreLead('Alpha')
    expect(screen.queryByRole('button', { name: 'Marquer perdu' })).toBeNull()
  })
})

describe('LeadsPage — planifier une relance depuis une carte', () => {
  const fenetre = () => document.querySelector('[data-call-log-popover]')
  // Le refus posé par le cas « perdu en échec » survit à `clearAllMocks`.
  // Accolades : une fonction rendue par `beforeEach` serait rejouée au nettoyage.
  beforeEach(() => {
    crmApi.updateLead.mockResolvedValue({ data: {} })
  })

  async function ouvrirDepuisMenu(nom) {
    await menuCarte(nom)
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Planifier une relance' }))
    await waitFor(() => expect(fenetre()).not.toBeNull())
  }

  it('menu de carte : la planification s\'ouvre sans issue d\'appel, puis enregistre et relit', async () => {
    servir(lead(1, 'Alpha'))
    crmApi.getLead.mockResolvedValue({ data: lead(1, 'Alpha') })
    const activite = vi.spyOn(recordsApi, 'createActivity').mockResolvedValue({ data: {} })
    monter()
    await attendreCarte('Alpha')
    await ouvrirDepuisMenu('Alpha')
    expect(within(fenetre()).getByText('Planifier une relance')).toBeInTheDocument()
    expect(within(fenetre()).queryByRole('group')).toBeNull()
    const lectures = crmApi.getLeads.mock.calls.length

    // La saisie survit à une fermeture puis une réouverture (fenêtre montée).
    await userEvent.type(within(fenetre()).getByLabelText('Objet (facultatif)'), 'Rappeler le matin')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(fenetre()).toBeNull())
    await ouvrirDepuisMenu('Alpha')
    expect(within(fenetre()).getByLabelText('Objet (facultatif)')).toHaveValue('Rappeler le matin')

    await userEvent.click(within(fenetre()).getByRole('button', { name: 'Demain' }))
    await userEvent.click(within(fenetre()).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      1, expect.objectContaining({ relance_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })))
    await waitFor(() => expect(fenetre()).toBeNull())
    await waitFor(() => expect(crmApi.getLead.mock.calls.map(([id]) => id)).toContain(1))
    expect(crmApi.getLeads.mock.calls.length).toBe(lectures)
    expect(activite).toHaveBeenCalledWith(expect.objectContaining({ id: 1, summary: 'Rappeler le matin' }))
    activite.mockRestore()
  })

  it('ligne d\'action de la carte : ouvre la planification du lead concerné', async () => {
    servir(lead(1, 'Alpha'), lead(2, 'Bravo', { stage: PIPELINE_STAGES[2] }))
    monter()
    await attendreCarte('Bravo')
    const raccourci = screen.getByRole('button', { name: '→ Planifier une relance' })
    expect(raccourci.closest('[data-lead-id]')).toHaveAttribute('data-lead-id', '2')

    await userEvent.click(raccourci)
    await waitFor(() => expect(fenetre()).not.toBeNull())
    await userEvent.click(within(fenetre()).getByRole('button', { name: 'Demain' }))
    await userEvent.click(within(fenetre()).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead.mock.calls[0]?.[0]).toBe(2))
  })

  it('une relance déjà prévue est affichée dans la fenêtre', async () => {
    servir(lead(1, 'Alpha', { relance_date: '2031-03-04' }))
    monter()
    await attendreCarte('Alpha')
    await ouvrirDepuisMenu('Alpha')
    await userEvent.click(within(fenetre()).getByRole('button', { name: 'Demain' }))
    expect(within(fenetre()).getByRole('group', { name: 'Relance déjà planifiée' }))
      .toHaveTextContent('Une relance est déjà prévue le 04/03/2031.')
  })

  it('la fiche ouverte sur `focusSection` déplie la section visée et l\'amène à l\'écran', async () => {
    installerShimsJsdom()
    const defilement = vi.spyOn(Element.prototype, 'scrollIntoView')
    const fiche = { ...LEADS[0], note: '' }
    crmApi.getLead.mockResolvedValue({ data: fiche })
    const ouvrirFiche = (focusSection) => {
      const store = configureStore({
        reducer: { crm: crmReducer, auth: (s = { permissions: PERMISSIONS, user: { id: 5 } }) => s },
      })
      return render(
        <Provider store={store}>
          <MemoryRouter>
            <ConfirmProvider>
              <LeadWorkspace lead={fiche} onClose={vi.fn()} onSaved={vi.fn()} focusSection={focusSection} />
            </ConfirmProvider>
          </MemoryRouter>
        </Provider>,
      )
    }
    const sections = () => [...document.querySelectorAll('[data-nav-id]')]
      .filter((n) => n.querySelector('button[aria-expanded]'))

    ouvrirFiche(null)
    await waitFor(() => expect(sections().length).toBeGreaterThan(0))
    const repliee = sections().find((n) => n.querySelector('button[aria-expanded="false"]'))
    const cible = repliee.getAttribute('data-nav-id')
    cleanup()
    localStorage.clear()
    defilement.mockClear()

    ouvrirFiche(cible)
    await waitFor(() => expect(document.querySelector(`[data-nav-id="${cible}"] button[aria-expanded]`))
      .toHaveAttribute('aria-expanded', 'true'))
    await waitFor(() => expect(defilement.mock.contexts.map((n) => n.getAttribute?.('data-nav-id')))
      .toContain(cible))
    defilement.mockRestore()
  })
})

/* ── Adresse, téléphone, textes sans emoji ───────────────────────────────── */

describe('LeadsPage — filtres et vue dans l\'adresse', () => {
  const VUES = [
    ['kanban', 'Vue kanban'], ['liste', 'Vue liste'], ['calendrier', 'Vue calendrier'],
    ['graphique', 'Vue graphique'], ['carte', 'Vue carte'], ['prevision', 'Vue prévision'],
  ]
  const RANG_UN = [{ id: 7, name: 'Chauds du jour', rank: 0, payload: { filters: { score: 'chaud' }, view: 'liste' } }]
  const vueCochee = (nom) => expect(screen.getByRole('radio', { name: nom })).toBeChecked()

  it.each(VUES)('`?view=%s` ouvre la vue correspondante', async (code, nom) => {
    monter({ url: `/crm/leads?view=${code}` })
    await waitFor(() => vueCochee(nom), { timeout: 10000 })
  })

  it('sans adresse ni session : kanban ; une vue gardée en stockage local est ignorée', async () => {
    localStorage.setItem('taqinor.leads.view', 'liste')
    monter({ url: '/crm/leads?view=inconnue' })
    await attendreCarte('Alpha')
    vueCochee('Vue kanban')
  })

  it('une adresse avec filtres ne reçoit ni les filtres de session ni la vue de rang 1', async () => {
    crmApi.listSavedViews.mockResolvedValue({ data: RANG_UN })
    sessionStorage.setItem('taqinor.leads.filters', JSON.stringify({ q: 'Alpha' }))
    monter({ url: '/crm/leads?score=chaud' })
    await attendreCarte('Bravo')
    await waitFor(() => expect(crmApi.listSavedViews).toHaveBeenCalled())
    await waitFor(() => expect(document.querySelector('[data-lead-id="1"]')).toBeNull())
    expect(document.querySelector('[data-lead-id="2"]')).not.toBeNull()
    expect(recherche()).toHaveValue('')
    vueCochee('Vue kanban')
  })

  it('la vue de rang 1 ne s\'impose qu\'une fois : « Chauds » décoché le reste', async () => {
    let vues = RANG_UN
    crmApi.listSavedViews.mockImplementation(() => Promise.resolve({ data: vues }))
    crmApi.createSavedView.mockImplementation((corps) => {
      vues = [...RANG_UN, { id: 8, rank: 1, ...corps }]
      return Promise.resolve({ data: vues[1] })
    })
    monter()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull(),
      { timeout: 10000 })
    await attendreLead('Bravo')

    await userEvent.click(chip(/^Chauds/))
    expect(await attendreLead('Alpha')).toBeInTheDocument()
    // Enregistrer une vue relit la liste des vues : la vue de rang 1 reste à l'écart.
    await userEvent.click(screen.getByRole('button', { name: /^Vues —/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Enregistrer la vue actuelle/ }))
    await userEvent.type(await screen.findByLabelText('Nom de la vue enregistrée'), 'Ma vue')
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }))
    // La liste relue est à l'écran (la nouvelle vue est au menu).
    await userEvent.click(await screen.findByRole('button', { name: /^Vues —/ }))
    expect(await screen.findByRole('menuitem', { name: /Ma vue/ })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Alpha' })).toBeInTheDocument()
  })

  it('l\'adresse est écrite 300 ms après le dernier changement, en remplacement d\'historique', async () => {
    monter()
    await attendreCarte('Alpha')
    vi.useFakeTimers()
    try {
      fireEvent.click(chip(/^Chauds/))
      await act(() => vi.advanceTimersByTimeAsync(200))
      expect(params().has('score')).toBe(false)
      fireEvent.click(chip('☎ Rappels'))
      await act(() => vi.advanceTimersByTimeAsync(200))
      expect(params().has('score')).toBe(false)
      await act(() => vi.advanceTimersByTimeAsync(150))
      expect(params().get('score')).toBe('chaud')
      expect(screen.getByTestId('adresse')).toHaveAttribute('data-navigation', 'REPLACE')
    } finally {
      vi.useRealTimers()
    }
  })

  it('le lien profond `?lead=` ouvre la fiche, à côté des filtres', async () => {
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[0], note: '' } })
    monter({ url: '/crm/leads?lead=1&view=liste' })
    const fiche = await screen.findByRole('dialog', {}, { timeout: 10000 })
    expect(fiche).toHaveTextContent('Alpha')
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(1))
  })
})

describe('LeadsPage — au téléphone', () => {
  const plus = () => userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
  const express = () => screen.findByRole('menuitem', { name: 'Express' })

  it.each([['au téléphone', true], ['sur grand écran', false]])(
    '%s : « Express » est au menu ⋯ et ouvre la saisie express', async (_, mobile) => {
      mockMatchMedia(mobile)
      monter()
      await attendreCarte('Alpha')
      await plus()
      await userEvent.click(await express())
      expect(await screen.findByRole('dialog')).toHaveTextContent('Nouveau lead express')
    })

  it('le menu ⋯ porte le changement de vue, pas les vues enregistrées', async () => {
    mockMatchMedia(true)
    crmApi.listSavedViews.mockResolvedValue({
      data: [{ id: 7, name: 'Chauds du jour', rank: 0, payload: { filters: {}, view: 'kanban' } }],
    })
    sessionStorage.setItem('taqinor.leads.view', 'kanban')
    monter()
    await attendreCarte('Alpha')
    expect(screen.queryByRole('radiogroup', { name: 'Changer de vue' })).toBeNull()

    await plus()
    await express()
    expect(screen.queryByRole('menuitem', { name: /Chauds du jour/ })).toBeNull()
    await userEvent.click(screen.getByRole('menuitem', { name: /Vue liste/ }))
    expect(await attendreLead('Alpha')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /^Vues —/ }))
    expect(await screen.findByRole('menuitem', { name: /Chauds du jour/ })).toBeInTheDocument()
  })

  it('sur grand écran, le menu ⋯ ne porte pas les vues', async () => {
    monter()
    await attendreCarte('Alpha')
    await plus()
    await express()
    expect(screen.queryByRole('menuitem', { name: /Vue liste/ })).toBeNull()
  })

  it.each([['au téléphone', true], ['sur grand écran', false]])(
    '%s : un seul bouton « + Nouveau lead »', async (_, mobile) => {
      mockMatchMedia(mobile)
      monter()
      await attendreCarte('Alpha')
      const boutons = screen.getAllByRole('button', { name: '+ Nouveau lead' })
      expect(boutons).toHaveLength(1)
      // Au téléphone c'est le bouton flottant (nom porté par `aria-label`).
      expect(boutons[0].hasAttribute('aria-label')).toBe(mobile)
    })

  it('les entrées du menu ⋯ portent une icône dessinée, aucun emoji', async () => {
    monter()
    await attendreCarte('Alpha')
    await plus()
    const menu = await screen.findByRole('menu')
    for (const nom of ['Express', 'Doublons']) {
      expect(within(menu).getByRole('menuitem', { name: new RegExp(`^${nom}`) })
        .querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    }
    expect(document.body.textContent).not.toMatch(/⚡|🔀/u)
  })
})

describe('LeadsPage — un geste ne relit que les leads touchés', () => {
  // Faux serveur : la fiche d'un lead lue seule ; absente = 404.
  let fiches
  const poser = (...liste) => {
    fiches = new Map(liste.map((l) => [l.id, l]))
    servir(...liste)
  }
  const changer = (id, plus) => fiches.set(id, { ...fiches.get(id), ...plus })
  const pages = () => crmApi.getLeads.mock.calls.length
  const lus = () => crmApi.getLead.mock.calls.map(([id]) => id)
  const ligne = (nom) => screen.getByRole('button', { name: nom }).closest('tr')
  const rangee = (nom) => screen.queryByRole('button', { name: nom })
  // La file des toasts est globale : les cas précédents y laissent les leurs.
  const annulerDe = (message) =>
    within(screen.getAllByText(message)[0].closest('li')).getByRole('button', { name: 'Annuler' })
  const confirmer = async (nom) => userEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', { name: nom }))
  beforeEach(() => {
    crmApi.getLead.mockImplementation((id) => (fiches.has(id)
      ? Promise.resolve({ data: fiches.get(id) })
      : Promise.reject({ response: { status: 404 } })))
  })
  // Les réponses posées ici survivraient à `clearAllMocks`.
  afterEach(() => {
    crmApi.getLead.mockReset()
    crmApi.bulkLeads.mockReset()
    vi.restoreAllMocks()
  })

  it('action de masse puis « Annuler » : seuls les leads touchés sont relus, aucune page', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    crmApi.bulkLeads.mockImplementation(async ({ action }) => {
      changer(1, { is_archived: action === 'archive' })
      return { data: { updated: 1, unchanged: 0, skipped: [{ id: 2, nom: 'Bravo', reason: 'devis en cours' }] } }
    })
    await ouvrirListeEtCocher('Alpha', 'Bravo')
    const avant = pages()

    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))
    await waitFor(() => expect(rangee('Alpha')).toBeNull())
    expect(rangee('Bravo')).not.toBeNull()
    expect(lus()).toEqual([1, 2])

    await userEvent.click(annulerDe('Leads archivés.'))
    await waitFor(() => expect(rangee('Alpha')).not.toBeNull())
    expect(pages()).toBe(avant)
    expect(lus().filter((id) => id === 1)).toHaveLength(2)
  })

  it('action de masse refusée : la sélection reste, ses leads sont relus, aucune page', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    crmApi.bulkLeads.mockRejectedValue({ response: { status: 400, data: { detail: 'Refus du serveur.' } } })
    await ouvrirListeEtCocher('Alpha', 'Bravo')
    const avant = pages()
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))
    expect(await screen.findByText('Refus du serveur.')).toBeInTheDocument()
    expect(barreMasse()).toHaveTextContent('2 sélectionnés')
    expect(pages()).toBe(avant)
    expect(lus()).toEqual([1, 2])
  })

  it.each([[403, '(code 403)'], [500, 'Erreur serveur.']])('un lead qui ne se relit pas (%i) : sa ligne reste, la liste est dite « pas à jour », puis relue à la demande', async (status, cause) => {
    poser(lead(1, 'Alpha'))
    crmApi.getLead.mockRejectedValue({ response: { status } })
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 1, unchanged: 0, skipped: [] } })
    await ouvrirListeEtCocher('Alpha')
    const avant = pages()
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))
    const bandeau = await screen.findByTestId('leads-pas-a-jour')
    expect(bandeau).toHaveTextContent('Liste pas à jour —')
    expect(bandeau).toHaveTextContent(cause)
    expect(rangee('Alpha')).not.toBeNull()
    expect(pages()).toBe(avant)
    await userEvent.click(within(bandeau).getByRole('button'))
    await waitFor(() => expect(pages()).toBe(avant + 1))
    await waitFor(() => expect(screen.queryByTestId('leads-pas-a-jour')).toBeNull())
  })

  it('plus de 25 leads à la fois : la liste entière est relue, aucun lead un par un', async () => {
    const noms = Array.from({ length: 26 }, (_, i) => `Essai${i + 1}`)
    poser(...noms.map((nom, i) => lead(i + 1, nom)))
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 26, unchanged: 0, skipped: [] } })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Essai1')
    await userEvent.click(screen.getByRole('checkbox', { name: /^(Tout sélectionner|Sélectionner tou)/ }))
    const avant = pages()
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))
    await waitFor(() => expect(pages()).toBe(avant + 1))
    expect(lus()).toEqual([])
  })

  it('« Signé » depuis la liste : le seul lead signé est relu, à l\'annulation comme à l\'acceptation', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    vi.spyOn(ventesApi, 'getDevis').mockResolvedValue({
      data: { results: [{
        id: 77, reference: 'DEV-ESSAI-77', statut: 'envoye', total_ttc: 90000, nb_options: 1,
        date_creation: '2026-09-01', mode_installation: 'residentiel',
      }] },
    })
    const accepter = vi.spyOn(ventesApi, 'accepterDevis').mockImplementation(async () => {
      changer(1, { stage: CONVERSION_STAGE })
      return { data: {} }
    })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const avant = pages()
    const choisirSigne = async () => {
      await userEvent.click(within(ligne('Alpha')).getByText(STAGE_LABELS[PREMIERE]))
      await userEvent.selectOptions(within(ligne('Alpha')).getByRole('combobox'), CONVERSION_STAGE)
      await userEvent.tab()
      await screen.findByLabelText('Devis accepté')
    }

    await choisirSigne()
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(lus()).toEqual([1]))
    expect(pages()).toBe(avant)

    await choisirSigne()
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Confirmer|Marquer|Passer/ }))
    await waitFor(() => expect(accepter).toHaveBeenCalled())
    await waitFor(() => expect(lus()).toEqual([1, 1]))
    expect(pages()).toBe(avant)
  })

  it('saisie express : le lead créé est lu seul et entre dans la liste', async () => {
    poser(lead(1, 'Alpha'))
    crmApi.createLead.mockImplementation(async () => {
      fiches.set(9, lead(9, 'Charlie'))
      return { data: { id: 9, nom: 'Charlie' } }
    })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const avant = pages()
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Express' }))
    const saisie = await screen.findByRole('dialog')
    await userEvent.type(within(saisie).getByRole('textbox', { name: /^Nom/ }), 'Charlie')
    await userEvent.click(within(saisie).getByRole('button', { name: 'Créer le lead' }))

    await attendreLead('Charlie')
    expect(lus()).toEqual([9])
    expect(pages()).toBe(avant)
  })

  it('fusion depuis « Doublons » : la liste entière est relue une fois, l\'absorbé en sort', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    crmApi.getDoublons.mockResolvedValue({
      data: [{
        members: [lead(1, 'Alpha'), lead(2, 'Bravo')], reasons: ['telephone'], suggested_survivor_id: 1,
      }],
    })
    crmApi.mergeLeads.mockImplementation(async (survivant) => {
      servir(fiches.get(survivant))
      return { data: fiches.get(survivant) }
    })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const avant = pages()
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Doublons/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Fusionner le groupe/ }))
    await confirmer('Fusionner')

    await waitFor(() => expect(crmApi.mergeLeads).toHaveBeenCalled())
    expect(crmApi.mergeLeads.mock.calls).toEqual([[1, [2]]])
    await userEvent.click(document.querySelector('.modal-close'))
    await waitFor(() => expect(rangee('Bravo')).toBeNull())
    expect(rangee('Alpha')).not.toBeNull()
    expect(lus()).toEqual([])
    expect(pages()).toBe(avant + 1)
  })

  it('fusion sans réponse mais faite par le serveur : la liste est relue quand même', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    crmApi.getDoublons.mockResolvedValue({
      data: [{
        members: [lead(1, 'Alpha'), lead(2, 'Bravo')], reasons: ['telephone'], suggested_survivor_id: 1,
      }],
    })
    crmApi.mergeLeads.mockImplementation(async (survivant) => {
      servir(fiches.get(survivant))
      throw new Error('timeout')
    })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const avant = pages()
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Doublons/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Fusionner le groupe/ }))
    await confirmer('Fusionner')
    await waitFor(() => expect(rangee('Bravo')).toBeNull())
    expect(rangee('Alpha')).not.toBeNull()
    expect(pages()).toBe(avant + 1)
  })

  it('fusion depuis la fiche, qui se relit : la liste entière est relue une fois, l\'absorbé en sort', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    crmApi.getLeadDuplicates.mockResolvedValue({ data: [{ id: 2, nom: 'Bravo' }] })
    crmApi.mergeLeads.mockImplementation(async () => {
      servir(fiches.get(1))
      return { data: {} }
    })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const avant = pages()
    await userEvent.click(screen.getByRole('button', { name: 'Alpha' }))
    const fiche = await screen.findByRole('dialog', {}, { timeout: 10000 })
    await userEvent.click(await within(fiche).findByRole('button', { name: 'Examiner' }))
    await userEvent.click(await screen.findByRole('button', { name: /Fusionner ici/ }))
    await confirmer('Fusionner')

    await waitFor(() => expect(crmApi.mergeLeads).toHaveBeenCalledWith(1, [2]))
    // Ouverture de la fiche, puis sa relecture et celle de la ligne (la fiche
    // précharge aussi la voisine : lecture hors de ce geste).
    await waitFor(() => expect(lus().filter((id) => id === 1).length).toBeGreaterThanOrEqual(3))
    await userEvent.click(within(fiche).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(rangee('Bravo')).toBeNull())
    expect(rangee('Alpha')).not.toBeNull()
    expect(pages()).toBe(avant + 1)
  })
})

/* ── Habillage du board : colonnes et plein écran ────────────────────────── */

const colonne = (etape) => screen.getByLabelText(new RegExp(`^Étape ${STAGE_LABELS[etape]} — `))

describe('LeadsPage — habillage du board', () => {
  const PLEIN = 'taqinor.leads.boardFullscreen'
  const racine = () => document.querySelector('.lp-page')
  const bouton = () => screen.getByRole('button', { name: /plein écran$/i })

  it('la page porte la vue active dans `data-view`, que le style du board vise', async () => {
    monter()
    await attendreCarte('Alpha')
    expect(racine()).toHaveAttribute('data-view', 'kanban')
    await userEvent.click(screen.getByRole('radio', { name: 'Vue liste' }))
    expect(racine()).toHaveAttribute('data-view', 'liste')
  })

  it('une colonne par étape du pipeline, dans l\'ordre ; seule la colonne repliée change de classe', async () => {
    monter()
    await attendreCarte('Alpha')
    const colonnes = [...document.querySelectorAll('.kb-board .kb-col')]
    expect(colonnes).toHaveLength(PIPELINE_STAGES.length)
    PIPELINE_STAGES.forEach((etape, i) => expect(colonnes[i]).toBe(colonne(etape)))

    const [premiere] = colonnes
    expect(premiere).not.toHaveClass('kb-col-collapsed')
    await userEvent.click(premiere.querySelector('.kb-col-collapse-btn'))
    expect(colonne(PREMIERE)).toHaveClass('kb-col-collapsed')
    expect(document.querySelectorAll('.kb-col-collapsed')).toHaveLength(1)
  })

  it('« Plein écran » : bouton annoncé, calque posé, préférence propre aux leads, gardée au retour', async () => {
    localStorage.setItem('taqinor.sidebar.collapsed', '0')
    monter()
    await attendreCarte('Alpha')
    expect(bouton()).toHaveAccessibleName('Plein écran')
    expect(bouton()).toHaveAttribute('aria-pressed', 'false')
    expect(bouton()).toHaveClass('lp-fullscreen-btn')
    expect(racine()).not.toHaveClass('lp-page--fullscreen')

    await userEvent.click(bouton())
    expect(racine()).toHaveClass('lp-page--fullscreen')
    expect(bouton()).toHaveAccessibleName('Quitter le plein écran')
    expect(bouton()).toHaveAttribute('title', 'Quitter le plein écran (Échap)')
    expect(bouton()).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem(PLEIN)).toBe('1')
    expect(localStorage.getItem('taqinor.sidebar.collapsed')).toBe('0')

    cleanup()
    monter()
    await attendreCarte('Alpha')
    expect(racine()).toHaveClass('lp-page--fullscreen')
    await userEvent.click(bouton())
    expect(racine()).not.toHaveClass('lp-page--fullscreen')
    expect(localStorage.getItem(PLEIN)).toBe('0')
  })

  it('Échap sort du plein écran ; son écouteur n\'existe que dans ce mode', async () => {
    const actifs = new Set()
    const { addEventListener, removeEventListener } = window
    const poser = vi.spyOn(window, 'addEventListener').mockImplementation((type, fn, opts) => {
      if (type === 'keydown') actifs.add(fn)
      addEventListener.call(window, type, fn, opts)
    })
    const oter = vi.spyOn(window, 'removeEventListener').mockImplementation((type, fn, opts) => {
      if (type === 'keydown') actifs.delete(fn)
      removeEventListener.call(window, type, fn, opts)
    })
    try {
      monter()
      await attendreCarte('Alpha')
      const auRepos = actifs.size
      await userEvent.click(bouton())
      expect(actifs.size).toBe(auRepos + 1)
      fireEvent.keyDown(document.body, { key: 'Enter' })
      expect(racine()).toHaveClass('lp-page--fullscreen')

      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(racine()).not.toHaveClass('lp-page--fullscreen')
      expect(localStorage.getItem(PLEIN)).toBe('0')
      expect(actifs.size).toBe(auRepos)
    } finally {
      poser.mockRestore()
      oter.mockRestore()
    }
  })

  it('fiche ouverte en plein écran : Échap ferme la fiche, un second Échap sort du plein écran', async () => {
    localStorage.setItem(PLEIN, '1')
    crmApi.getLead.mockImplementation(async () => ({ data: { ...LEADS[0], note: '' } }))
    monter({ url: '/crm/leads?lead=1' })
    await screen.findByRole('dialog', {}, { timeout: 10000 })

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(racine()).toHaveClass('lp-page--fullscreen')
    expect(localStorage.getItem(PLEIN)).toBe('1')

    await userEvent.keyboard('{Escape}')
    expect(racine()).not.toHaveClass('lp-page--fullscreen')
    expect(localStorage.getItem(PLEIN)).toBe('0')
  }, 20000)

  it('au téléphone, pas de bouton « Plein écran »', async () => {
    mockMatchMedia(true)
    monter()
    await attendreCarte('Alpha')
    expect(screen.queryByRole('button', { name: /plein écran$/i })).toBeNull()
  })
})

/* ── WhatsApp en masse : des liens à ouvrir à la main, jamais un envoi ───── */

describe('LeadsPage — WhatsApp en masse', () => {
  const MODELES = [{ id: 3, nom: 'Relance douce' }, { id: 4, nom: 'Premier contact' }]
  const file = () => screen.getByTestId('lp-wa-queue')

  async function preparer(reponse) {
    crmApi.getMessageTemplates.mockImplementation(async () => ({ data: MODELES }))
    crmApi.bulkLeads.mockImplementation(async () => ({ data: reponse }))
    await ouvrirListeEtCocher('Alpha', 'Bravo')
    await userEvent.click(within(barreMasse()).getByRole('button', { name: "Plus d'actions en masse" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'WhatsApp en masse' }))
    const preparation = within(barreMasse()).getByRole('button', { name: 'Préparer les liens' })
    expect(preparation).toBeDisabled()
    await userEvent.click(within(barreMasse()).getByRole('combobox'))
    expect((await screen.findAllByRole('option')).map((o) => o.textContent))
      .toEqual(MODELES.map((m) => m.nom))
    await userEvent.click(screen.getByRole('option', { name: 'Premier contact' }))
    const lectures = crmApi.getLeads.mock.calls.length
    await userEvent.click(preparation)
    await screen.findByTestId('lp-wa-queue')
    expect(crmApi.bulkLeads.mock.calls).toEqual(
      [[{ ids: [1, 2], action: 'prepare_whatsapp', template_id: '4' }]])
    return lectures
  }

  it('la file se rend en liens cliquables, avec le motif des leads écartés ; rien ne s\'ouvre seul', async () => {
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    const lectures = await preparer({
      queue: [{ lead_id: 1, nom: 'Alpha', phone: '+212600000001', wa_url: 'https://wa.me/212600000001?text=a' }],
      skipped: [
        { id: 2, nom: 'Bravo', reason: 'sans numéro' },
        { id: 3, nom: 'Charlie', reason: 'palier2_ferme' },
        { id: 4, nom: 'Delta', reason: 'hors seau' },
      ],
    })

    const lien = within(file()).getByRole('link', { name: 'Alpha (+212600000001)' })
    expect(lien).toHaveAttribute('href', 'https://wa.me/212600000001?text=a')
    expect(lien).toHaveAttribute('target', '_blank')
    expect([...screen.getByTestId('lp-wa-skipped').children].map((li) => li.textContent)).toEqual([
      'Bravo : sans numéro',
      'Charlie : cette réactivation n’est pas encore ouverte',
      'Delta : hors du groupe de réactivation choisi',
    ])
    expect(ouvrir).not.toHaveBeenCalled()
    // Rien n'a changé côté serveur : ni bilan de masse, ni relecture.
    expect(screen.queryByText(/mis à jour/)).toBeNull()
    expect(crmApi.getLeads.mock.calls.length).toBe(lectures)

    await userEvent.click(within(file()).getByRole('button', { name: 'Fermer la file WhatsApp' }))
    expect(screen.queryByTestId('lp-wa-queue')).toBeNull()
    ouvrir.mockRestore()
  })

  it('file vide avec des motifs : « Aucun message préparé », pas « sans numéro »', async () => {
    await preparer({ queue: [], skipped: [{ id: 2, nom: 'Bravo', reason: 'palier2_ferme' }] })
    expect(file()).toHaveTextContent('Aucun message préparé :')
    expect(file()).toHaveTextContent('Bravo : cette réactivation n’est pas encore ouverte')
    expect(file()).not.toHaveTextContent('numéro WhatsApp')
  })

  it('file vide sans motif : aucun lead sélectionné n\'a de numéro', async () => {
    await preparer({ queue: [], skipped: [] })
    expect(file()).toHaveTextContent('Aucun lead sélectionné n\'a de numéro WhatsApp/téléphone.')
    expect(screen.queryByTestId('lp-wa-skipped')).toBeNull()
  })
})

/* ── Sélection : dire combien de leads cochés ne sont pas à l'écran ──────── */

describe('LeadsPage — sélectionnés non affichés', () => {
  const compte = () => barreMasse().querySelector('.bulk-bar-count').textContent

  it('rien de plus quand tout est visible ; un groupe replié est compté', async () => {
    localStorage.setItem('taqinor.leads.listGroup', 'stage')
    servir(lead(1, 'Alpha'), lead(2, 'Bravo', { stage: PIPELINE_STAGES[1] }),
      lead(3, 'Charlie', { stage: PIPELINE_STAGES[1] }))
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Tout sélectionner' }))
    expect(compte()).toBe('3 sélectionnés')

    const groupe = document.querySelectorAll('tr.lv-group button')[1]
    await userEvent.click(groupe)
    await waitFor(() => expect(compte()).toBe('3 sélectionnés, dont 2 non affichés'))
    await userEvent.click(groupe)
    await waitFor(() => expect(compte()).toBe('3 sélectionnés'))
  })

  it('312 sélectionnés venus de plusieurs paliers, 50 à l\'écran : 262 non affichés', () => {
    const ids = new Set(Array.from({ length: 312 }, (_, i) => i + 1))
    render(
      <>
        <ul>{[...ids].slice(0, 50).map((id) => <li key={id} data-lead-id={id} />)}</ul>
        <BulkActionBar count={ids.size} ids={ids} onAction={vi.fn()} onClear={vi.fn()} />
      </>,
    )
    expect(compte()).toBe('312 sélectionnés, dont 262 non affichés')
  })
})

/* ── Annulations : restauration, dépôt au kanban, échec sans réponse ─────── */

describe('LeadsPage — « Annuler » après un geste', () => {
  // Le faux serveur garde le lead 1 : une écriture le modifie, et toute lecture
  // (la relecture qui suit chaque écriture) rend ce qu'elle a posé.
  let fiche
  const tenir = (depart) => { fiche = depart; return depart }
  const poser = (plus) => { fiche = { ...fiche, ...plus }; return { data: { ...fiche } } }
  beforeEach(() => {
    tenir(LEADS[0])
    crmApi.getLead.mockImplementation(async () => ({ data: { ...fiche } }))
  })
  // Les annonces survivent au démontage : sans les fermer, un cas lit celle du précédent.
  afterEach(() => { crmApi.getLead.mockReset(); toast.dismiss() })
  const annulerDe = async (message) => userEvent.click(
    within((await screen.findByText(message)).closest('li')).getByRole('button', { name: 'Annuler' }))

  it('restaurer depuis une ligne : « Lead restauré. », « Annuler » archive de nouveau', async () => {
    servir(tenir(lead(1, 'Alpha', { is_archived: true })))
    crmApi.restaurerLead.mockImplementation(async () => poser({ is_archived: false }))
    crmApi.archiverLead.mockImplementation(async () => poser({ is_archived: true }))
    monter({ url: VUE_LISTE_ + '&archived=tous' })
    await attendreLead('Alpha')
    const rangee = () => screen.getByRole('button', { name: 'Alpha' }).closest('tr')

    await userEvent.click(within(rangee()).getByRole('button', { name: 'Restaurer' }))
    await waitFor(() => expect(crmApi.restaurerLead.mock.calls).toEqual([[1]]))
    expect(crmApi.archiverLead).not.toHaveBeenCalled()

    await annulerDe('Lead restauré.')
    await waitFor(() => expect(crmApi.archiverLead.mock.calls).toEqual([[1]]))
    expect(await within(rangee()).findByRole('button', { name: 'Restaurer' })).toBeInTheDocument()
  })

  it('restaurer en masse : « Leads restaurés. », « Annuler » ré-archive le même lot', async () => {
    servir(lead(1, 'Alpha', { is_archived: true }), lead(2, 'Bravo', { is_archived: true }))
    crmApi.bulkLeads.mockImplementation(async () => ({ data: { updated: 2, unchanged: 0, skipped: [] } }))
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: VUE_LISTE_ + '&archived=tous' })
    await attendreLead('Alpha')
    await userEvent.click(coche('Alpha'))
    await userEvent.click(coche('Bravo'))
    await userEvent.click(within(barreMasse()).getByRole('button', { name: "Plus d'actions en masse" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Restaurer' }))

    await annulerDe('Leads restaurés.')
    await waitFor(() => expect(crmApi.bulkLeads.mock.calls).toEqual([
      [{ ids: [1, 2], action: 'unarchive' }], [{ ids: [1, 2], action: 'archive' }],
    ]))
  })

  const [ETAPE_1, ETAPE_2, ETAPE_3] = PIPELINE_STAGES
  const ecrits = () => crmApi.updateLead.mock.calls
  const carteDans = (etape) => colonne(etape).querySelector('[data-lead-id="1"]')
  const ecrire = () => crmApi.updateLead.mockImplementation(async (id, corps) => poser({ stage: corps.stage }))

  // Le lead 1 part de `depuis` et se dépose sur `vers`.
  async function deposer(depuis, vers) {
    const dossier = tenir(lead(1, 'Alpha', { stage: depuis }))
    servir(dossier)
    monter()
    await attendreCarte('Alpha')
    await act(async () => {
      dnd.onDragEnd({ active: { data: { current: { lead: dossier } } }, over: { id: vers } })
    })
  }

  it('dépôt en avant : PATCH nu, puis « Annuler » rend l\'étape antérieure avec `undo`', async () => {
    ecrire()
    await deposer(ETAPE_1, ETAPE_2)
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_2 }]]))
    expect(carteDans(ETAPE_2)).not.toBeNull()

    await annulerDe('Étape modifiée.')
    await waitFor(() => expect(ecrits()[1]).toEqual([1, { stage: ETAPE_1, undo: true }]))
    expect(carteDans(ETAPE_1)).not.toBeNull()
  })

  it('dépôt en arrière : question d\'abord ; refusée, rien ne part ; acceptée, `confirme_recul`', async () => {
    ecrire()
    await deposer(ETAPE_3, ETAPE_2)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Annuler' }))
    expect(ecrits()).toEqual([])
    expect(carteDans(ETAPE_3)).not.toBeNull()

    await act(async () => {
      dnd.onDragEnd({
        active: { data: { current: { lead: lead(1, 'Alpha', { stage: ETAPE_3 }) } } }, over: { id: ETAPE_2 },
      })
    })
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ramener' }))
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_2, confirme_recul: true }]]))
  })

  async function deplacerParMenu(depuis, vers) {
    servir(tenir(lead(1, 'Alpha', { stage: depuis })))
    monter()
    await menuCarte('Alpha')
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Déplacer vers…' }))
    await userEvent.click(await screen.findByRole(
      'menuitem', { name: new RegExp(`^${STAGE_LABELS[vers]}`) }))
  }

  it('menu de la carte, en avant : la carte part, « Annuler » la ramène', async () => {
    ecrire()
    await deplacerParMenu(ETAPE_1, ETAPE_2)
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_2 }]]))
    expect(carteDans(ETAPE_2)).not.toBeNull()

    await annulerDe('Étape modifiée.')
    await waitFor(() => expect(ecrits()[1]).toEqual([1, { stage: ETAPE_1, undo: true }]))
    expect(carteDans(ETAPE_1)).not.toBeNull()
  })

  it('menu de la carte, en arrière confirmé : « Annuler » la ramène aussi', async () => {
    ecrire()
    await deplacerParMenu(ETAPE_3, ETAPE_2)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ramener' }))
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_2, confirme_recul: true }]]))

    await annulerDe('Étape modifiée.')
    await waitFor(() => expect(ecrits()[1]).toEqual([1, { stage: ETAPE_3, undo: true }]))
    expect(carteDans(ETAPE_3)).not.toBeNull()
  })

  it('menu de la carte, « Signé… » : la fenêtre du devis s\'ouvre, rien n\'est écrit', async () => {
    await deplacerParMenu(ETAPE_1, PIPELINE_STAGES[PIPELINE_STAGES.indexOf(COLD_STAGE) - 1])
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(ecrits()).toEqual([])
  })

  // « Annuler » : le lead est relu APRÈS l'écriture inverse, et la ligne finit sur
  // ce que cette lecture rend. Le serveur renomme le lead entre les deux : ce nom
  // n'est dans aucune réponse d'écriture.
  const RELU = 'Alpha relu'
  async function annulerPuisRelire(message, inverse) {
    const bouton = within((await screen.findByText(message)).closest('li')).getByRole('button', { name: 'Annuler' })
    const reel = inverse.getMockImplementation()
    inverse.mockImplementation(async (...args) => {
      const reponse = await reel(...args)
      poser({ nom: RELU })
      return reponse
    })
    crmApi.getLead.mockClear()
    const avant = inverse.mock.calls.length
    await userEvent.click(bouton)
    expect(await screen.findByText(RELU)).toBeInTheDocument()
    expect(inverse.mock.calls).toHaveLength(avant + 1)
    expect(crmApi.getLead.mock.calls[0][0]).toBe(1)
    expect(crmApi.getLead.mock.invocationCallOrder[0])
      .toBeGreaterThan(inverse.mock.invocationCallOrder[avant])
  }

  it.each([
    ['un dépôt', () => deposer(ETAPE_1, ETAPE_2)],
    ['un déplacement par le menu', () => deplacerParMenu(ETAPE_1, ETAPE_2)],
  ])('« Annuler » après %s : le lead est relu et la carte suit le serveur', async (_, geste) => {
    ecrire()
    await geste()
    await annulerPuisRelire('Étape modifiée.', crmApi.updateLead)
    expect(carteDans(ETAPE_1)).toHaveTextContent(RELU)
  })

  it.each([
    ['restauré', true, 'Restaurer', 'Lead restauré.', 'archiverLead'],
    ['archivé', false, 'Archiver', 'Lead archivé.', 'restaurerLead'],
  ])('« Annuler » après un lead %s depuis sa ligne : relu, la ligne suit le serveur', async (
    _, archive, geste, message, inverse,
  ) => {
    servir(tenir(lead(1, 'Alpha', { is_archived: archive })))
    crmApi.restaurerLead.mockImplementation(async () => poser({ is_archived: false }))
    crmApi.archiverLead.mockImplementation(async () => poser({ is_archived: true }))
    monter({ url: VUE_LISTE_ + '&archived=tous' })
    await attendreLead('Alpha')
    await userEvent.click(within(screen.getByRole('button', { name: 'Alpha' }).closest('tr'))
      .getByRole('button', { name: geste }))
    if (!archive) {
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: geste }))
    }
    await annulerPuisRelire(message, crmApi[inverse])
    const rangee = screen.getByRole('button', { name: RELU }).closest('tr')
    expect(await within(rangee).findByRole('button', { name: geste })).toBeInTheDocument()
  })

  // Le Froid et la sortie de « Signé » n'offrent pas « Annuler » ; l'écriture est relue de même.
  it.each([
    ['le passage au Froid', ETAPE_1, COLD_STAGE, 'Lead rangé au Froid.', async () => {
      const motif = within(await screen.findByRole('dialog'))
      await userEvent.selectOptions(motif.getByRole('combobox'), RAISONS_FROID[0][0])
      await userEvent.click(motif.getByRole('button', { name: 'Mettre au Froid' }))
    }],
    ['la sortie de « Signé »', CONVERSION_STAGE, ETAPE_2, 'Étape modifiée.', async () => {
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ramener' }))
    }],
  ])('%s : aucun « Annuler », le lead est relu et la carte suit le serveur', async (
    _, depuis, vers, message, confirmer,
  ) => {
    crmApi.updateLead.mockImplementation(async (id, corps) => {
      const reponse = poser({ stage: corps.stage })
      poser({ nom: RELU })
      return reponse
    })
    await deplacerParMenu(depuis, vers)
    await confirmer()
    const annonce = (await screen.findByText(message)).closest('li')
    expect(within(annonce).queryByRole('button', { name: 'Annuler' })).toBeNull()
    expect(await screen.findByText(RELU)).toBeInTheDocument()
    expect(carteDans(vers)).toHaveTextContent(RELU)
  })

  // Échec sans corps de réponse : la carte prend l'étape que le serveur SERT.
  const coupure = () => crmApi.updateLead.mockRejectedValue(new Error('délai dépassé'))
  const ECHEC = /n'a pas pu être enregistré/

  it('sans réponse, la relecture dit que c\'est passé : la carte reste, aucun message d\'échec', async () => {
    coupure()
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[0], stage: ETAPE_2 } })
    await deposer(ETAPE_1, ETAPE_2)
    // La question « est-ce passé ? », puis la relecture qui suit toute écriture.
    await waitFor(() => expect(crmApi.getLead.mock.calls.length).toBeGreaterThanOrEqual(2))
    expect(new Set(crmApi.getLead.mock.calls.map(([id]) => id))).toEqual(new Set([1]))
    expect(carteDans(ETAPE_2)).not.toBeNull()
    expect(screen.queryByText(ECHEC)).toBeNull()
  })

  it.each([
    ['la relecture sert une autre étape', ETAPE_3, () => Promise.resolve({ data: { ...LEADS[0], stage: ETAPE_3 } })],
    ['la relecture échoue aussi', ETAPE_1, () => Promise.reject(new Error('hors ligne'))],
  ])('sans réponse et %s : la carte suit, et l\'échec est dit', async (_, attendue, relire) => {
    coupure()
    crmApi.getLead.mockImplementation(relire)
    await deposer(ETAPE_1, ETAPE_2)
    expect(await screen.findByText(ECHEC)).toBeInTheDocument()
    expect(carteDans(attendue)).not.toBeNull()
  })
})

// Le Retour du téléphone : le routeur « data » (celui de l'application) en mémoire, avec un écran avant la liste.
// Deux écrans au départ : un Retour de trop arrive sur « Écran précédent », ce qui montre une étape en moins ou en trop.
function monterAvecHistorique(url = VUE_LISTE_) {
  const auth = { role: 'responsable', permissions: PERMISSIONS, user: { id: 5, username: 'moi', is_staff: false } }
  const store = configureStore({
    reducer: { crm: crmReducer, auth: (s = auth) => s },
    middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
  })
  const router = createMemoryRouter(
    [{ path: '/crm/leads', element: <LeadsPage /> }, { path: '/ailleurs', element: <p>Écran précédent</p> }],
    { initialEntries: ['/ailleurs', url], initialIndex: 1 },
  )
  render(
    <Provider store={store}>
      <ThemeProvider>
        <ConfirmProvider>
          <RouterProvider router={router} />
          <Toaster />
        </ConfirmProvider>
      </ThemeProvider>
    </Provider>,
  )
  return router
}
const retour = (router) => act(async () => { await router.navigate(-1) })
const chemin = (router) => router.state.location.pathname
const etapeOuverte = (router) => Boolean(router.state.location.state?.lpCouche)
const sansDialogue = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

describe('LeadsPage — le Retour du téléphone ferme d\'abord la fiche', () => {
  beforeEach(() => {
    mockMatchMedia(true) // 390 × 844
    installerShimsJsdom({ pointerCapture: true })
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[1], note: '' } })
  })

  it('Retour ferme la fiche et rend la même liste, sur la même ligne ; le suivant quitte la page', async () => {
    const router = monterAvecHistorique()
    const bouton = await attendreLead('Bravo')
    const ligne = bouton.closest('tr') ?? bouton
    await userEvent.click(bouton)
    await screen.findByRole('dialog')
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))

    await retour(router)

    await sansDialogue()
    expect(chemin(router)).toBe('/crm/leads')
    expect(ligne.isConnected).toBe(true) // la liste n'est pas remontée : la ligne est celle d'avant
    expect(etapeOuverte(router)).toBe(false)
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  })

  it('fermer par la croix ne laisse pas d\'étape fantôme', async () => {
    const router = monterAvecHistorique()
    await userEvent.click(await attendreLead('Bravo'))
    const fiche = await screen.findByRole('dialog')
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))

    await userEvent.click(within(fiche).getByRole('button', { name: 'Fermer' }))

    await sansDialogue()
    await waitFor(() => expect(etapeOuverte(router)).toBe(false))
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  })

  it('l\'adresse réécrite pendant la fiche ne perd pas son étape', async () => {
    const router = monterAvecHistorique()
    await userEvent.click(await attendreLead('Bravo'))
    await screen.findByRole('dialog')
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))
    // La page réécrit son adresse (remplacement) 300 ms après un changement ; un remplacement nu efface l'état.
    await act(async () => { await router.navigate('/crm/leads?view=liste&q=Bra', { replace: true }) })
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))

    await retour(router)

    await sansDialogue()
    expect(chemin(router)).toBe('/crm/leads')
  })
})

describe('LeadsPage — le Retour du téléphone ferme filtres, menu, saisie express et doublons', () => {
  beforeEach(() => {
    mockMatchMedia(true)
    installerShimsJsdom({ pointerCapture: true })
    crmApi.getDoublons.mockImplementation(async () => ({ data: [] }))
  })

  const duMenu = (nom) => async () => {
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: nom }))
  }
  const COUCHES = [
    {
      nom: 'les filtres',
      ouvrir: () => userEvent.click(screen.getByRole('button', { name: /Filtres/ })),
      ouverte: () => document.querySelector('.fb-panel'),
      fermer: () => userEvent.click(screen.getByRole('button', { name: /Filtres/, hidden: true })),
    },
    {
      nom: 'le menu « … »',
      ouvrir: () => userEvent.click(screen.getByRole('button', { name: "Plus d'actions" })),
      ouverte: () => screen.queryByRole('menu'),
      fermer: () => userEvent.keyboard('{Escape}'),
    },
    {
      nom: 'la saisie express',
      ouvrir: duMenu(/Express/),
      ouverte: () => screen.queryByText(/Nouveau lead express/),
      fermer: () => userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler' })),
    },
    {
      nom: 'le panneau de doublons',
      ouvrir: duMenu(/Doublons/),
      ouverte: () => document.querySelector('.dbl-overlay'),
      fermer: () => userEvent.click(document.querySelector('.dbl-overlay .modal-close')),
    },
  ]

  async function ouvrirCouche(couche) {
    const router = monterAvecHistorique()
    await attendreLead('Bravo')
    await couche.ouvrir()
    await waitFor(() => expect(couche.ouverte()).toBeTruthy())
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))
    return router
  }

  it.each(COUCHES)('Retour ferme $nom sans quitter la page', async (couche) => {
    const router = await ouvrirCouche(couche)

    await retour(router)

    await waitFor(() => expect(couche.ouverte()).toBeFalsy())
    expect(chemin(router)).toBe('/crm/leads')
    expect(etapeOuverte(router)).toBe(false)
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  })

  it.each(COUCHES)('fermer $nom à la main ne laisse pas d\'étape fantôme', async (couche) => {
    const router = await ouvrirCouche(couche)

    await couche.fermer()

    await waitFor(() => expect(couche.ouverte()).toBeFalsy())
    await waitFor(() => expect(etapeOuverte(router)).toBe(false))
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  })
})

describe('LeadsPage — le Retour du téléphone garde « Abandonner les modifications ? »', () => {
  beforeEach(() => {
    mockMatchMedia(true)
    installerShimsJsdom({ pointerCapture: true })
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[1], note: '' } })
    crmApi.updateLead.mockImplementation(() => Promise.reject(
      Object.assign(new Error('400'), { response: { status: 400, data: { nom: ['Saisie refusée.'] } } }),
    ))
  })

  it('un champ en erreur : Retour pose la question ; « Rester » laisse la fiche et l\'historique intacts', async () => {
    const router = monterAvecHistorique()
    await userEvent.click(await attendreLead('Bravo'))
    const fiche = await screen.findByRole('dialog')
    const champ = await waitFor(() => {
      const trouve = fiche.ownerDocument.getElementById('lf-tags')
      expect(trouve).not.toBeNull()
      return trouve
    })
    await userEvent.type(champ, 'toiture')

    await retour(router)

    const question = await screen.findByRole('alertdialog')
    expect(within(question).getByText('Abandonner les modifications ?')).toBeInTheDocument()
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))
    await userEvent.click(within(question).getByRole('button', { name: 'Rester' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.getByDisplayValue('toiture')).toBeInTheDocument()
    expect(chemin(router)).toBe('/crm/leads')
    expect(etapeOuverte(router)).toBe(true)

    // Redemandé, puis abandonné : la fiche se ferme, sans étape en trop.
    await retour(router)
    await userEvent.click(await screen.findByRole('button', { name: 'Abandonner' }))
    await sansDialogue()
    await waitFor(() => expect(etapeOuverte(router)).toBe(false))
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  })
})

/* Le geste vise SON lead et la liste DEMANDÉE, même si le serveur traîne :
   chaque réponse est figée au départ de la requête, puis retenue par sa porte. */
describe('LeadsPage — un geste suit son lead et la liste demandée quand le serveur traîne', () => {
  const [, SECONDE, TROISIEME] = PIPELINE_STAGES
  const porte = () => {
    let ouvrir
    const attente = new Promise((resolve) => { ouvrir = resolve })
    return { attente, ouvrir: () => act(async () => { ouvrir() }) }
  }
  let fiches
  let portes
  const ranger = (id, plus) => {
    fiches.set(id, { ...fiches.get(id), ...plus })
    return { ...fiches.get(id) }
  }
  const serveur = (...liste) => {
    installerShimsJsdom({ pointerCapture: true })
    fiches = new Map(liste.map((l) => [l.id, l]))
    portes = {}
    const repondre = async (quoi, data) => {
      await portes[quoi]?.attente
      return { data }
    }
    crmApi.getLead.mockImplementation((id) => repondre('fiche', { ...fiches.get(id) }))
    crmApi.getLeads.mockImplementation(({ archived }) => {
      const results = [...fiches.values()]
        .filter((l) => archived === 'all' || l.is_archived === (archived === 'only'))
      return repondre('liste', { ...LISTE, count: results.length, results, next: null })
    })
    // Comme le vrai serveur : la réponse du PATCH porte la touche lue AVANT l'écriture ; le Froid l'annule.
    crmApi.updateLead.mockImplementation((id, { stage }) => {
      const { prochaine_touche_at, touche_en_retard } = fiches.get(id)
      const froid = stage === COLD_STAGE ? { prochaine_touche_at: null, touche_en_retard: false } : {}
      return repondre('etape', { ...ranger(id, { stage, ...froid }), prochaine_touche_at, touche_en_retard })
    })
    crmApi.bulkLeads.mockImplementation(async ({ ids, action, stage }) => {
      ids.forEach((id) => ranger(id, action === 'set_stage' ? { stage } : { is_archived: action === 'archive' }))
      return { data: { updated: ids.length, unchanged: 0, skipped: [] } }
    })
  }
  afterEach(() => {
    for (const nom of ['getLead', 'getLeads', 'updateLead', 'bulkLeads', 'getDoublons', 'mergeLeads']) crmApi[nom].mockReset()
  })
  const bouton = (nom) => screen.queryByRole('button', { name: nom })
  // Fiche ouverte, le reste de la page est masqué aux rôles : la ligne se lit par son texte.
  const ligne = (nom) => screen.getByText(nom, { selector: 'tr button' }).closest('tr')
  const reposer = (ms = 60) => act(() => new Promise((resolve) => { setTimeout(resolve, ms) }))
  const etapeAuTableau = async (vers) => {
    await userEvent.click(within(ligne('Alpha')).getByText(STAGE_LABELS[PREMIERE]))
    await userEvent.selectOptions(within(ligne('Alpha')).getByRole('combobox'), vers)
    await userEvent.tab()
  }
  const ouvrirEtapesDeLaFiche = async () => {
    await userEvent.click(await attendreLead('Alpha'))
    const fiche = await screen.findByRole('dialog', {}, { timeout: 10000 })
    await userEvent.click(await within(fiche).findByTitle('Changer l\'étape du lead'))
  }
  const leadSuivant = async () => {
    await userEvent.click(screen.getByLabelText(/^Lead (suivant|précédent)/, { selector: 'button:not([disabled])' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('Bravo'))
    await reposer()
  }

  describe('l\'étape changée dans la fiche d\'Alpha, puis « lead suivant »', () => {
    const changerEtapeDansLaFiche = async () => {
      // Identifiants propres à ce bloc : la fiche garde en cache les leads déjà ouverts plus haut.
      serveur(lead(41, 'Alpha'), lead(42, 'Bravo'))
      monter({ url: VUE_LISTE_ })
      await ouvrirEtapesDeLaFiche()
      portes.etape = porte()
      await userEvent.click(await screen.findByTitle(`Passer à « ${STAGE_LABELS[SECONDE]} »`))
      await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(41, { stage: SECONDE }))
    }

    it('pendant l\'écriture : la ligne d\'Alpha prend la nouvelle étape', async () => {
      await changerEtapeDansLaFiche()
      await leadSuivant()
      await portes.etape.ouvrir()
      await reposer()
      expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[SECONDE])
      expect(ligne('Bravo')).toHaveTextContent(STAGE_LABELS[PREMIERE])
    })

    it('puis « Annuler » : la ligne d\'Alpha reprend l\'étape d\'origine', async () => {
      await changerEtapeDansLaFiche()
      await portes.etape.ouvrir()
      await waitFor(() => expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[SECONDE]))
      const annonce = (await screen.findAllByText(`Lead « Alpha » → ${STAGE_LABELS[SECONDE]}`))[0]
      await leadSuivant()
      await userEvent.click(within(annonce.closest('li')).getByRole('button', { name: 'Annuler' }))
      await waitFor(() => expect(fiches.get(41).stage).toBe(PREMIERE))
      await reposer()
      expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[PREMIERE])
      expect(ligne('Bravo')).toHaveTextContent(STAGE_LABELS[PREMIERE])
    })
  })

  const masse = async (geste) => {
    if (geste === 'Archiver') {
      await userEvent.click(within(barreMasse()).getByRole('button', { name: geste }))
    } else {
      await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Plus d\'actions en masse' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: geste }))
    }
  }
  const versTous = async () => {
    await userEvent.click(screen.getByRole('button', { name: /^Filtres/ }))
    await userEvent.click(within(await screen.findByRole('radiogroup', { name: 'Filtre leads archivés' }))
      .getByRole('radio', { name: 'Tous' }))
    await userEvent.keyboard('{Escape}')
  }
  const versBouton = (nom) => () => userEvent.click(bouton(nom))

  it.each([
    ['« Actifs » → « Archivés »', '', 'Archiver', versBouton('Voir les leads archivés'), 'only'],
    ['« Archivés » → « Actifs »', '&archived=seuls', 'Restaurer', versBouton('Revenir aux leads actifs'), undefined],
    ['« Actifs » → « Tous »', '', 'Archiver', versTous, 'all'],
  ])('%s pendant la relecture d\'une action de masse : le lead touché est à l\'écran', async (_, url, geste, changerDeListe, demande) => {
    const archives = geste === 'Restaurer'
    serveur(lead(1, 'Alpha', { is_archived: archives }), lead(2, 'Bravo', { is_archived: archives }))
    monter({ url: VUE_LISTE_ + url })
    await attendreLead('Alpha')
    await userEvent.click(coche('Alpha'))
    portes = { fiche: porte(), liste: porte() }
    await masse(geste)
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(1, expect.anything()))
    await changerDeListe()
    await waitFor(() => expect(crmApi.getLeads.mock.lastCall[0].archived).toBe(demande))

    await portes.fiche.ouvrir()
    await reposer()
    await portes.liste.ouvrir()
    await waitFor(() => expect(bouton('Alpha')).not.toBeNull())
    await reposer()
    expect(bouton('Alpha')).not.toBeNull()
    expect(Boolean(bouton('Bravo'))).toBe(demande === 'all')
  })

  it('relecture en échec après un changement de liste : la liste demandée, déjà à jour, n\'est pas relue', async () => {
    serveur(lead(1, 'Alpha'), lead(2, 'Bravo'))
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    await userEvent.click(coche('Alpha'))
    portes.fiche = porte()
    crmApi.getLead.mockImplementation(async () => {
      await portes.fiche.attente
      throw { response: { status: 500 } }
    })
    await masse('Archiver')
    await versBouton('Voir les leads archivés')()
    await waitFor(() => expect(bouton('Bravo')).toBeNull())
    const avant = crmApi.getLeads.mock.calls.length
    await portes.fiche.ouvrir()
    await reposer()
    expect(crmApi.getLeads.mock.calls).toHaveLength(avant)
    expect(crmApi.getLeads.mock.lastCall[0].archived).toBe('only')
    expect(bouton('Bravo')).toBeNull()
    expect(bouton('Alpha')).not.toBeNull()
  })

  it('une relecture partie avant un changement d\'étape ne l\'efface pas', async () => {
    serveur(lead(1, 'Alpha'), lead(2, 'Bravo'))
    monter({ url: VUE_LISTE_ + '&archived=tous' })
    await attendreLead('Alpha')
    await userEvent.click(coche('Alpha'))
    portes.fiche = porte()
    await masse('Archiver')
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(1, expect.anything()))

    await etapeAuTableau(SECONDE)
    await waitFor(() => expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[SECONDE]))
    await portes.fiche.ouvrir()
    await reposer()
    expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[SECONDE])
    expect(within(ligne('Alpha')).getByRole('button', { name: 'Restaurer' })).toBeInTheDocument()
  })

  /* La ligne finit toujours sur ce que dit le serveur : relu après la fin de l'écriture. */
  const compte = (etape) => colonne(etape).querySelector('.kb-col-count').textContent
  const versKanban = () => userEvent.click(screen.getByRole('radio', { name: 'Vue kanban' }))
  const fermerLaFiche = async () => {
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }
  const etapeEnMasse = async (vers) => {
    const dans = within(barreMasse())
    await userEvent.click(dans.getByRole('button', { name: 'Étape' }))
    await userEvent.click(dans.getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: STAGE_LABELS[vers] }))
    await userEvent.click(dans.getByRole('button', { name: 'Appliquer' }))
  }

  it('fiche passée au Froid, « lead suivant » avant la réponse : la touche annulée quitte la carte', async () => {
    serveur(lead(201, 'Alpha', { prochaine_touche_at: '2026-11-02T10:30:00Z', touche_en_retard: true }), lead(202, 'Bravo'))
    monter({ url: VUE_LISTE_ })
    await ouvrirEtapesDeLaFiche()
    const lente = portes.etape = porte()
    await userEvent.click(await screen.findByTitle(`Passer à « ${STAGE_LABELS[COLD_STAGE]} »`))
    const motif = await waitFor(() => {
      const fenetre = screen.getAllByRole('dialog').find((d) => d.textContent.startsWith('Mettre'))
      expect(fenetre).toBeTruthy()
      return within(fenetre)
    })
    await userEvent.selectOptions(motif.getByRole('combobox'), RAISONS_FROID[0][0])
    await userEvent.click(motif.getByRole('button', { name: 'Mettre au Froid' }))
    await waitFor(() => expect(fiches.get(201).stage).toBe(COLD_STAGE))
    await leadSuivant()
    await lente.ouvrir()
    await reposer(200)
    await fermerLaFiche()
    await versKanban()
    const carte = document.querySelector('[data-lead-id="201"]')
    expect(colonne(COLD_STAGE).contains(carte)).toBe(true)
    expect(carte.querySelector('.kb-card-touche-micro')).toBeNull()
  })

  it('fiche lente, « lead suivant », puis étape au tableau, rapide : la dernière étape reste', async () => {
    serveur(lead(211, 'Alpha'), lead(212, 'Bravo'))
    monter({ url: VUE_LISTE_ })
    await ouvrirEtapesDeLaFiche()
    const lente = portes.etape = porte()
    await userEvent.click(await screen.findByTitle(`Passer à « ${STAGE_LABELS[SECONDE]} »`))
    await waitFor(() => expect(fiches.get(211).stage).toBe(SECONDE))
    await leadSuivant()
    await fermerLaFiche()
    portes.etape = undefined
    await etapeAuTableau(TROISIEME)
    await waitFor(() => expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[TROISIEME]))
    await lente.ouvrir()
    await reposer(200)
    expect(fiches.get(211).stage).toBe(TROISIEME)
    expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[TROISIEME])
  })

  describe('étape en masse, puis un changement REFUSÉ pendant la relecture', () => {
    const enMassePuisRefus = async (changer) => {
      serveur(lead(121, 'Alpha'), lead(122, 'Bravo'))
      monter({ url: VUE_LISTE_ })
      await attendreLead('Alpha')
      await userEvent.click(coche('Alpha'))
      portes = { fiche: porte(), liste: porte() }
      await etapeEnMasse(SECONDE)
      await waitFor(() => expect(fiches.get(121).stage).toBe(SECONDE))
      await reposer()
      const refus = porte()
      crmApi.updateLead.mockImplementation(async () => {
        await refus.attente
        throw { response: { status: 400, data: { stage: ['Refusé.'] } } }
      })
      await changer()
      await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalled())
      await portes.fiche.ouvrir()
      await portes.liste.ouvrir()
      await reposer()
      await refus.ouvrir()
      await reposer(200)
    }

    it('au tableau : la ligne porte l\'étape du serveur', async () => {
      await enMassePuisRefus(() => etapeAuTableau(TROISIEME))
      expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[SECONDE])
    })

    it('au kanban : les compteurs disent un lead dans chaque étape', async () => {
      await enMassePuisRefus(async () => {
        await versKanban()
        await waitFor(() => expect(compte(PREMIERE)).toBe('2'))
        await act(async () => {
          dnd.onDragEnd({ active: { data: { current: { lead: lead(121, 'Alpha') } } }, over: { id: TROISIEME } })
        })
      })
      expect([compte(PREMIERE), compte(SECONDE), compte(TROISIEME)]).toEqual(['1', '1', '0'])
    })
  })

  describe('doublons fusionnés : les devis de l\'absorbé passent au lead gardé', () => {
    const devis = [{ id: 9, reference: 'DEV-9', statut: 'envoye', total_ttc: 90000, total_ttc_affiche: 90000, date_creation: '2026-09-01' }]
    const fusionner = async (url, afficher, ...autres) => {
      serveur(lead(221, 'Alpha'), lead(222, 'Bravo', { devis }), ...autres)
      crmApi.getDoublons.mockImplementation(async () => ({
        data: [{ members: [fiches.get(221), fiches.get(222)], reasons: ['telephone'], suggested_survivor_id: 221 }],
      }))
      crmApi.mergeLeads.mockImplementation(async (garde, absorbes) => {
        absorbes.forEach((id) => ranger(id, { is_archived: true, devis: [] }))
        return { data: ranger(garde, { devis }) }
      })
      monter({ url })
      await afficher()
      const avant = document.querySelector('.kb-col-money')?.textContent
      await userEvent.click(screen.getByRole('button', { name: 'Plus d\'actions' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: /Doublons/ }))
      await userEvent.click(await screen.findByRole('button', { name: /Fusionner le groupe/ }))
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Fusionner' }))
      await waitFor(() => expect(crmApi.mergeLeads).toHaveBeenCalled())
      await userEvent.click(document.querySelector('.modal-close'))
      await reposer(200)
      return avant
    }

    it('vue « Tous », kanban : le total de la colonne ne compte pas le devis deux fois', async () => {
      const avant = await fusionner('/crm/leads?archived=tous', () => attendreCarte('Alpha'))
      expect(avant).toMatch(/90/)
      expect(colonne(PREMIERE).querySelector('.kb-col-money')).toHaveProperty('textContent', avant)
    })

    it('vue « Archivés » : l\'absorbé y apparaît', async () => {
      await fusionner(VUE_LISTE_ + '&archived=seuls', () => attendreLead('Zoulou'), lead(223, 'Zoulou', { is_archived: true }))
      expect(bouton('Bravo')).not.toBeNull()
    })
  })
})
