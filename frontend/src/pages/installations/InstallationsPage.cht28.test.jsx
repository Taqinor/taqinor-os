import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, within, act } from '@testing-library/react'
import { polyfillResizeObserver } from '../../test/selectNatif'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { toast } from '../../ui'
import RaisonsBlocageGate from '../../ui/RaisonsBlocageGate'
import crmApi from '../../api/crmApi'
import installationsReducer from '../../features/installations/store/installationsSlice'
import { STATUS_COLORS } from '../../features/installations/statuses'
import { ContexteCoque } from '../../features/installations/coque/contexteCoque'
import VUE_ETAT from '../../../../backend/django_core/apps/installations/contract_samples/chantier_vue_etat.json'

/* ============================================================================
   CHT28 — InstallationsPage.jsx n'avait AUCUN test unitaire : (1) rendu liste
   (les chantiers chargés apparaissent, le compte du titre reflète le total
   filtré) et (2) deep-link `?id=` ouvre la fiche du chantier ciblé en Sheet
   (VX79, déjà exercé par notification/lien copié — jamais testé côté écran).
   ----------------------------------------------------------------------------
   Piège RTL connu (mémoire, "4 pièges RTL") : DataTable rend en DOUBLE sous
   jsdom (le responsive mobile/desktop ne s'applique pas sans vrai viewport,
   les deux mises en page restent dans le DOM) — `getAllByText`/
   `toBeGreaterThan(0)` partout où une cellule de ligne est lue, JAMAIS
   `getByText` qui échouerait en mode strict. Le second piège (heading
   ambigu : le SheetTitle de la fiche ouverte contient AUSSI « Chantier ») est
   évité en scopant chaque assertion (dialog / texte précis), jamais un
   `getByRole('heading', /chantier/i)` générique.
   ========================================================================== */

beforeAll(polyfillResizeObserver)

const mocks = vi.hoisted(() => ({
  getInstallations: vi.fn(),
  updateInstallation: vi.fn(),
  toastWithUndo: vi.fn(),
  getChantiersSynthese: vi.fn(),
  getInstallation: vi.fn(),
  getChantierArgent: vi.fn(),
  demandes: [],
  getDemandesAchat: vi.fn((params) => Promise.resolve({ data: { count: mocks.demandes.length, results: params.statut === 'soumise' ? mocks.demandes : [] } })),
  dnd: null,
  plan: null,
}))

// Fin de lot L5 — le glisser n'est pas jouable sous jsdom (aucune géométrie) :
// le vrai DndContext est rendu, ses props sont gardées pour appeler `onDragEnd`
// comme le ferait dnd-kit au dépôt (refus SERVEUR simulé, voir plus bas).
vi.mock('@dnd-kit/core', async (importOriginal) => {
  const vrai = await importOriginal()
  const { createElement } = await import('react')
  return { ...vrai, DndContext: (props) => { mocks.dnd = props; return createElement(vrai.DndContext, props) } }
})

vi.mock('../../lib/toast', async (importOriginal) => ({
  ...(await importOriginal()),
  toastWithUndo: (...a) => mocks.toastWithUndo(...a),
}))

vi.mock('../../api/installationsApi', async () => ({
  default: {
    ...(await import('../../test/selectNatif')).installationsLecturesVides,
    getInstallations: (...args) => mocks.getInstallations(...args),
    updateInstallation: (...args) => mocks.updateInstallation(...args),
    deplacerChantier: (id, statut) => mocks.updateInstallation(id, { statut }),
    getChantiersSynthese: (...args) => mocks.getChantiersSynthese(...args),
    getInstallation: (...args) => mocks.getInstallation(...args),
    getChantierArgent: (...args) => mocks.getChantierArgent(...args),
    getDemandesAchat: (...args) => mocks.getDemandesAchat(...args),
    // Appelés au montage de InstallationDetail (deep-link) — voir
    // InstallationDetail.cht20/21/22.test.jsx pour le même patron.
  },
}))

// RC7-4 — les trois blocs de l'onglet Jalons ont leurs propres lectures et leurs propres tests.
vi.mock('./ChantierGateTimeline', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('./ChantierChecklist', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('../../features/installations/offline/OfflineSyncIndicator', async () => (await import('../../test/selectNatif')).composantNul)

vi.mock('../../api/crmApi', async () => (await import('../../test/selectNatif')).crmApiMock)

vi.mock('../../api/savApi', async () => (await import('../../test/selectNatif')).savApiMock)

vi.mock('../../api/ventesApi', async () => (await import('../../test/selectNatif')).ventesApiMock)

// ACHT1400 — Leaflet n'est pas jouable sous jsdom : un faux `MapView` expose ses
// marqueurs (l'échappement `escapeHtml` reste le vrai).
vi.mock('../../components/MapView', async (importOriginal) => {
  const { createElement: h } = await import('react')
  return {
    ...(await importOriginal()),
    default: ({ markers, onMarkerClick, fitToMarkers }) => (mocks.plan = { markers, onMarkerClick }, h('ul', { 'data-testid': 'faux-plan', 'data-cadre': String(!!fitToMarkers) },
      markers.map((m) => h('li', { key: m.id, 'data-position': `${m.lat},${m.lng}`, 'data-couleur': m.color, 'data-popup': m.popupHtml },
        h('button', { type: 'button', onClick: () => onMarkerClick(m) }, m.label))))),
  }
})

import InstallationsPage from './InstallationsPage'
import { documentContrat, exempleContrat, registrePermissions } from '../../test/fixtures/contractSamples'

function makeStore(auth = { user: { id: 1 }, role: 'admin' }) {
  return configureStore({
    reducer: {
      installations: installationsReducer,
      auth: (state = auth) => state,
      stock: (state = { produits: [{ id: 1, nom: 'Panneau' }] }) => state,
    },
  })
}

// C3 — sonde du routeur : lit l'URL et rejoue « Précédent » du navigateur.
function Sonde({ vers }) {
  const loc = useLocation()
  const nav = useNavigate()
  vers(loc, nav)
  return null
}

function nouvelleSonde() {
  const sonde = {}
  sonde.ecrire = (loc, nav) => { sonde.loc = loc; sonde.nav = nav }
  return sonde
}

function renderPage(route = '/chantiers', auth, coque = null, sonde = null) {
  return render(
    <Provider store={makeStore(auth)}>
      <MemoryRouter initialEntries={[route]}>
        {sonde ? <Sonde vers={sonde.ecrire} /> : null}
        <ContexteCoque.Provider value={coque}>
          <ThemeProvider>
            <ConfirmProvider>
              <InstallationsPage />
            </ConfirmProvider>
          </ThemeProvider>
        </ContexteCoque.Provider>
      </MemoryRouter>
    </Provider>,
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.useRealTimers()
  try { localStorage.clear() } catch { /* indisponible */ }
})

describe('InstallationsPage (CHT28)', () => {
  it('NEUF-D — la pastille « poses à venir » se lit avec ses espaces, en un seul nœud de texte', async () => {
    const dans3j = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
    mocks.getInstallations.mockResolvedValue({
      data: {
        count: 1,
        results: [{ id: 21, reference: 'CH-NEUFD-021', client_nom: 'Client D', statut: 'planifie', date_pose_prevue: dans3j }],
      },
    })
    renderPage()
    const puce = await screen.findByRole('button', { name: '1 pose(s) à venir (≤ 7 j)' })
    expect(puce.childNodes).toHaveLength(1)
    expect(puce.childNodes[0].nodeType).toBe(Node.TEXT_NODE)
    expect(puce).toHaveClass('tracking-normal')
  })

  it('rendu liste : les chantiers chargés apparaissent, le titre reflète le total', async () => {
    mocks.getInstallations.mockResolvedValue({
      data: {
        count: 2,
        results: [
          { id: 11, reference: 'CH-CHT28-011', client_nom: 'Client A', statut: 'signe' },
          { id: 12, reference: 'CH-CHT28-012', client_nom: 'Client B', statut: 'planifie' },
        ],
      },
    })
    renderPage()

    await waitFor(() => expect(
      screen.getAllByText('CH-CHT28-011').length,
    ).toBeGreaterThan(0))
    expect(screen.getAllByText('CH-CHT28-012').length).toBeGreaterThan(0)

    // Une seule fiche h2 à ce stade (aucun Sheet ouvert) : sans ambiguïté.
    const titre = screen.getByRole('heading', { level: 2 })
    expect(titre).toHaveTextContent('Chantiers')
    expect(titre).toHaveTextContent('2')
  })

  it("deep-link ?id= ouvre la fiche du chantier ciblé en Sheet (VX79)", async () => {
    mocks.getInstallations.mockResolvedValue({
      data: {
        count: 1,
        results: [
          { id: 21, reference: 'CH-CHT28-021', client_nom: 'Client Deep', statut: 'signe' },
        ],
      },
    })
    renderPage('/chantiers?id=21')

    await waitFor(() => expect(screen.getByRole('dialog')).toBeVisible())
    expect(screen.getAllByText(/CH-CHT28-021/).length).toBeGreaterThan(0)
  })

  // RC7-4 — « Ouvrir la fiche du chantier » de la Réception mène à `/chantiers?id=…&onglet=jalons`.
  it.each([
    ['?id=61&onglet=jalons', 'Jalons', true],
    ['?id=61', 'Aperçu', false],
    ['?id=61&onglet=inconnu', 'Aperçu', false],
  ])('RC7-4 — %s ouvre la fiche sur l’onglet « %s »', async (recherche, actif, deplie) => {
    mocks.getInstallations.mockResolvedValue({
      data: { count: 1, results: [{ id: 61, reference: 'CH-RC74-061', client_nom: 'Client R', statut: 'installe' }] },
    })
    renderPage(`/chantiers${recherche}`)
    const dialogue = await screen.findByRole('dialog')
    expect(within(dialogue).getByRole('button', { name: deplie ? 'Replier le détail' : 'Ouvrir tout le détail' })).toBeInTheDocument()
    const onglets = within(dialogue).getAllByRole('tab', { hidden: true })
    expect(onglets.filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.textContent.trim())).toEqual([actif])
  })

  it('RC7-4 — arrivé sur Jalons, on change d’onglet librement ; fermer puis rouvrir repart sur Aperçu', async () => {
    mocks.getInstallations.mockResolvedValue({
      data: { count: 1, results: [{ id: 62, reference: 'CH-RC74-062', client_nom: 'Client S', statut: 'installe' }] },
    })
    const sonde = nouvelleSonde()
    renderPage('/chantiers?id=62&onglet=jalons', undefined, null, sonde)
    const dialogue = await screen.findByRole('dialog')
    const onglet = (name) => within(screen.getByRole('dialog')).getByRole('tab', { name, hidden: true })
    // On ARRIVE sur l'onglet demandé (il a le focus), pas seulement en haut de la fiche.
    await waitFor(() => expect(onglet(/^Jalons/)).toHaveFocus())
    fireEvent.mouseDown(onglet('Photos'), { button: 0 })
    await waitFor(() => expect(onglet('Photos')).toHaveAttribute('aria-selected', 'true'))
    expect(onglet(/^Jalons/)).toHaveAttribute('aria-selected', 'false')
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Fermer', exact: true }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sonde.loc.search).toBe('')
    fireEvent.click(screen.getAllByText('CH-RC74-062')[0])
    await screen.findByRole('dialog')
    expect(sonde.loc.search).toBe('?id=62')
    expect(onglet('Aperçu')).toHaveAttribute('aria-selected', 'true')
  })

  it('C3 — ouvrir une fiche met ?id= dans l’URL ; « Précédent » la ferme ; Fermer retire le paramètre', async () => {
    mocks.getInstallations.mockResolvedValue({
      data: { count: 1, results: [{ id: 31, reference: 'CH-C3-031', client_nom: 'Client C3', statut: 'signe' }] },
    })
    const sonde = nouvelleSonde()
    renderPage('/chantiers', undefined, null, sonde)
    await waitFor(() => expect(screen.getAllByText('CH-C3-031').length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByText('CH-C3-031')[0])
    await waitFor(() => expect(screen.getByRole('dialog')).toBeVisible())
    expect(sonde.loc.search).toBe('?id=31')
    act(() => { sonde.nav(-1) })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sonde.loc.search).toBe('')
    fireEvent.click(screen.getAllByText('CH-C3-031')[0])
    const dialogue = await screen.findByRole('dialog')
    expect(sonde.loc.search).toBe('?id=31')
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Ouvrir tout le détail' }))
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Fermer', exact: true }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sonde.loc.search).toBe('')
  })

  it('C4 — « Mettre à jour » dans « Tout le détail » : « Enregistré », la fiche reste ouverte', async () => {
    const ligne = { id: 41, reference: 'CH-C4-041', client_nom: 'Client C4', statut: 'signe', notes: '' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [ligne] } })
    mocks.updateInstallation.mockImplementation((id, data) => Promise.resolve({ data: { ...ligne, ...data } }))
    const sonde = nouvelleSonde()
    renderPage('/chantiers?id=41', { user: { id: 1 }, role: 'admin', permissions: ['installation_gerer'] }, null, sonde)
    const dialogue = await screen.findByRole('dialog')
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Ouvrir tout le détail' }))
    fireEvent.change(within(dialogue).getByLabelText('Notes'), { target: { value: 'RAS' } })
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(mocks.updateInstallation).toHaveBeenCalledWith(41, { notes: 'RAS' }, { suppressErrorToast: true }))
    expect(await within(screen.getByRole('dialog')).findByText('Enregistré.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeVisible()
    expect(sonde.loc.search).toBe('?id=41')
  })

  // Client 9, D2 — le serveur remet en forme (« 7 » → « 7.00 ») : la fiche enregistrée se croyait encore modifiée.
  it('après « Mettre à jour » réussi, « Fermer » ferme sans question ; une saisie non enregistrée la pose', async () => {
    const ligne = { id: 42, reference: 'CH-D2-042', client_nom: 'Client D2', statut: 'signe', notes: '', puissance_installee_kwc: '6.00' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [ligne] } })
    mocks.updateInstallation.mockImplementation((id, data) => Promise.resolve({ data: {
      ...ligne, ...data, notes: data.notes?.trim() ?? ligne.notes, puissance_installee_kwc: '7.00' } }))
    const sonde = nouvelleSonde()
    renderPage('/chantiers?id=42', { user: { id: 1 }, role: 'admin', permissions: ['installation_gerer'] }, null, sonde)
    const dialogue = await screen.findByRole('dialog')
    const saisir = (champ, value) => fireEvent.change(within(dialogue).getByLabelText(champ), { target: { value } })
    const fermer = () => fireEvent.click(within(dialogue).getByRole('button', { name: 'Fermer', exact: true }))
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Ouvrir tout le détail' }))
    saisir('Notes', 'RAS ')
    saisir(/^Puissance installée/, '7')
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Mettre à jour' }))
    expect(await within(dialogue).findByText('Enregistré.')).toBeInTheDocument()
    expect(within(dialogue).getByLabelText('Notes')).toHaveValue('RAS')
    saisir('Notes', 'Autre note')
    fermer()
    fireEvent.click(await screen.findByRole('button', { name: 'Rester' }))
    saisir('Notes', 'RAS')
    fermer()
    await waitFor(() => expect(sonde.loc.search).toBe(''))
    expect(screen.queryByText('Quitter sans enregistrer ?')).toBeNull()
  })

  it('assignable-users : aucun appel (403) pour un Technicien, appel pour un admin', async () => {
    const appel = vi.spyOn(crmApi, 'getAssignableUsers')
    mocks.getInstallations.mockResolvedValue({ data: { count: 0, results: [] } })
    renderPage('/chantiers', { user: { id: 2 }, role: 'technicien', role_nom: 'Technicien', permissions: ['chantiers_voir'] })
    await waitFor(() => expect(mocks.getInstallations).toHaveBeenCalled())
    expect(appel).not.toHaveBeenCalled()
    cleanup()
    renderPage()
    await waitFor(() => expect(appel).toHaveBeenCalled())
    appel.mockRestore()
  })

  it('passe 3 — la carte dit ce que le chantier a demandé ; sans le code du module, rien n’est demandé au serveur', async () => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [
      { id: 71, reference: 'CH-P3-071', client_nom: 'Atlas Plast', statut: 'en_cours', materiel_resume: { etat: 'complet', manques: 0, libelle: '48 / 48' } }] } })
    mocks.demandes = [{ id: 9, chantier: 71, lignes: [{ designation: 'Crochet de toit', quantite: '3.00' }] }]
    try {
      localStorage.setItem('taqinor.chantiers.view', 'etape')
      renderPage('/chantiers', { user: { id: 1 }, role: 'admin', permissions: ['installation_voir'] })
      expect((await screen.findByText('3 demandés')).parentElement.textContent).toBe('Crochets 3 demandés')
      cleanup(); mocks.getDemandesAchat.mockClear()
      localStorage.setItem('taqinor.chantiers.view', 'etape')
      renderPage('/chantiers', { user: { id: 1 }, role: 'admin', permissions: ['chantiers_voir'] })
      await waitFor(() => expect(screen.getAllByText('Atlas Plast').length).toBeGreaterThan(0))
      expect(mocks.getDemandesAchat).not.toHaveBeenCalled()
      expect(screen.queryByText('3 demandés')).toBeNull()
    } finally { mocks.demandes = [] }
  })

  // ADRG21 — « Exporter Excel » suit le code de la route d'export.
  it('sans installation_export : pas d’Exporter Excel ; avec : présent', async () => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 0, results: [] } })
    renderPage('/chantiers', { user: { id: 3 }, role: 'normal', role_nom: 'Commercial', permissions: ['ventes_voir'] })
    await waitFor(() => expect(mocks.getInstallations).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /Exporter Excel/ })).toBeNull()
    cleanup()
    renderPage('/chantiers', { user: { id: 1 }, role: 'admin', permissions: ['installation_export'] })
    expect(await screen.findByRole('button', { name: /Exporter Excel/ })).toBeInTheDocument()
  })

  // ADRG99 — (ré)affecter l'installateur exige `technicien_assign` (route PATCH).
  it('Technicien sans technicien_assign : aucun sélecteur « Installateur » ; avec : présent', async () => {
    localStorage.setItem('taqinor.chantiers.view', 'kanban')
    mocks.getInstallations.mockResolvedValue({
      data: { count: 1, results: [{ id: 31, reference: 'CH-ADRG99', client_nom: 'Client K', statut: 'signe' }] },
    })
    renderPage('/chantiers', { user: { id: 4 }, role: 'normal', role_nom: 'Technicien',
      permissions: ['chantiers_voir', 'installation_gerer', 'intervention_gerer'] })
    await waitFor(() => expect(screen.getAllByText('CH-ADRG99').length).toBeGreaterThan(0))
    expect(screen.queryByLabelText('Installateur')).toBeNull()
    cleanup()
    localStorage.setItem('taqinor.chantiers.view', 'kanban')
    renderPage('/chantiers', { user: { id: 5 }, role: 'normal', role_nom: 'Technicien responsable',
      permissions: ['chantiers_voir', 'installation_gerer', 'technicien_assign'] })
    await waitFor(() => expect(screen.getAllByLabelText('Installateur').length).toBeGreaterThan(0))
  })

  // AERR28 — Installé a des effets durables (stock sorti) : confirmation nommée.
  it('vue kanban, sélecteur En cours → Installé : confirmation nommée, Annuler ⇒ aucun PATCH', async () => {
    localStorage.setItem('taqinor.chantiers.view', 'kanban')
    const inst = { id: 41, reference: 'CH-2026-0123', client_nom: 'Client E', statut: 'en_cours' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.updateInstallation.mockResolvedValue({ data: { ...inst, statut: 'installe' } })
    renderPage()
    const select = (await screen.findAllByLabelText(/Changer le statut du chantier CH-2026-0123/))[0]
    fireEvent.change(select, { target: { value: 'installe' } })
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('CH-2026-0123')
    expect(dialog).toHaveTextContent('Installé')
    expect(dialog).toHaveTextContent('le matériel réservé sortira du stock')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(mocks.updateInstallation).not.toHaveBeenCalled()

    fireEvent.change(select, { target: { value: 'installe' } })
    const dialog2 = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(mocks.updateInstallation).toHaveBeenCalledWith(41, { statut: 'installe' }))
    expect(mocks.toastWithUndo).not.toHaveBeenCalled()
  })

  it('vue kanban, Planifié → En cours : PATCH immédiat puis « Annuler » qui repasse Planifié', async () => {
    localStorage.setItem('taqinor.chantiers.view', 'kanban')
    const inst = { id: 42, reference: 'CH-2026-0124', client_nom: 'Client F', statut: 'planifie' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.updateInstallation.mockImplementation((id, data) => Promise.resolve({ data: { ...inst, ...data } }))
    renderPage()
    const select = (await screen.findAllByLabelText(/Changer le statut du chantier CH-2026-0124/))[0]
    fireEvent.change(select, { target: { value: 'en_cours' } })
    await waitFor(() => expect(mocks.updateInstallation).toHaveBeenCalledWith(42, { statut: 'en_cours' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(mocks.toastWithUndo).toHaveBeenCalled())
    expect(mocks.toastWithUndo.mock.calls[0][0].message).toContain('CH-2026-0124')
    expect(mocks.toastWithUndo.mock.calls[0][0].onCommit).toBeUndefined()
    await mocks.toastWithUndo.mock.calls[0][0].onUndo()
    expect(mocks.updateInstallation).toHaveBeenLastCalledWith(42, { statut: 'planifie' })
  })

  // AERR30 — dépôt calendrier : toast nommé, « Annuler » remet l'ancienne date.
  it('dépôt calendrier : toast nommé, Annuler ⇒ PATCH de l’ancienne date', async () => {
    localStorage.setItem('taqinor.chantiers.view', 'calendrier')
    const now = new Date()
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const inst = { id: 51, reference: 'CH-2026-0123', client_nom: 'Client G', statut: 'planifie',
      date_pose_prevue: `${ym}-12`, date_pose_fin_prevue: `${ym}-14` }
    let enBase = inst
    mocks.getInstallations.mockImplementation(() => Promise.resolve({ data: { count: 1, results: [enBase] } }))
    mocks.updateInstallation.mockImplementation((id, data) => { enBase = { ...enBase, ...data }; return Promise.resolve({ data: enBase }) })
    const { container } = renderPage()
    const puce = await waitFor(() => {
      const el = container.querySelector('.cal-chip')
      expect(el).not.toBeNull()
      return el
    })
    const cible = [...container.querySelectorAll('.cal-cell:not(.cal-cell-out)')]
      .find((c) => c.querySelector('.cal-day-number')?.textContent === '19')
    fireEvent.dragStart(puce, { dataTransfer: { setData: vi.fn(), effectAllowed: '' } })
    fireEvent.drop(cible)
    await waitFor(() => expect(mocks.updateInstallation).toHaveBeenCalledWith(51, { date_pose_prevue: `${ym}-19` }))
    await waitFor(() => expect(mocks.toastWithUndo).toHaveBeenCalled())
    const opts = mocks.toastWithUndo.mock.calls[0][0]
    expect(opts.message).toBe(`Pose de CH-2026-0123 déplacée au 19/${ym.slice(5)}`)
    expect(opts.onCommit).toBeUndefined()
    await opts.onUndo()
    expect(mocks.updateInstallation).toHaveBeenLastCalledWith(51, { date_pose_prevue: `${ym}-12`, date_pose_fin_prevue: `${ym}-14` })
  })

  // L5 coque-cadre (S2) — « Par étape » est le défaut dans le cadre plein ; la
  // Liste reste le défaut hors cadre ; seul un choix explicite est mémorisé.
  it('cadre plein : « Par étape » par défaut, jamais mémorisé ; un choix explicite l’est', async () => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 0, results: [] } })
    const { container } = renderPage('/chantiers', undefined, { plein: true })
    await waitFor(() => expect(container.querySelector('.cte-ecran')).not.toBeNull())
    expect(localStorage.getItem('taqinor.chantiers.view')).toBeNull()
    fireEvent.click(within(screen.getByRole('group', { name: 'Choisir la vue' })).getByRole('button', { name: 'Liste' }))
    await waitFor(() => expect(container.querySelector('.cte-liste')).not.toBeNull())
    expect(localStorage.getItem('taqinor.chantiers.view')).toBe('liste')
    cleanup()
    localStorage.clear() // ACHT1400 — navigateur neuf hors cadre : « Tableau »
    const hors = renderPage('/chantiers')
    await waitFor(() => expect(mocks.getInstallations).toHaveBeenCalled())
    expect(hors.container.querySelector('.cte-ecran')).toBeNull()
  })

  // lot 2 — téléphone (< 768 px), navigateur neuf : « Par étape » d'abord, pas l'ancienne Liste.
  it('téléphone : « Par étape » par défaut hors cadre plein, jamais mémorisé', async () => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 0, results: [] } })
    const avant = window.matchMedia
    window.matchMedia = (q) => ({ matches: q === '(max-width: 767px)', media: q, addEventListener: () => {}, removeEventListener: () => {} })
    try {
      const { container } = renderPage('/chantiers')
      await waitFor(() => expect(container.querySelector('.cte-ecran')).not.toBeNull())
      expect(localStorage.getItem('taqinor.chantiers.view')).toBeNull()
    } finally { window.matchMedia = avant }
  })

  // ACHT1400 — en-tête du module (maquette Chantiers) : phrase de recherche honnête
  // (le numéro de série n'est pas cherché), « Tout est à jour » à l'heure réelle, onglet.
  it('Par étape : en-tête « Tout est à jour · HH:MM », recherche de la maquette, onglet « Chantiers »', async () => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 0, results: [] } })
    const emplacement = document.createElement('div')
    document.body.appendChild(emplacement)
    try {
      renderPage('/chantiers', undefined, { plein: true, emplacementRecherche: emplacement })
      expect(await within(emplacement).findByText(/^Tout est à jour · \d{2}:\d{2}$/)).toBeInTheDocument()
      expect(within(emplacement).getByRole('searchbox')).toHaveAttribute('placeholder', 'Client, ville, référence ou numéro de série')
      expect(document.title).toBe('Chantiers — Tous les chantiers')
    } finally { emplacement.remove() }
  })

  // L5 coque-cadre — la Liste lit la synthèse SERVIE (même chiffre que Par étape) :
  // la page chargée n'a aucun clôturé, le serveur en compte 23 → la Liste dit 23.
  it('Liste : compteurs par étape et retard lus dans la synthèse servie, pas recomptés', async () => {
    mocks.getInstallations.mockResolvedValue({
      data: { count: 1, results: [{ id: 61, reference: 'CH-L5-061', client_nom: 'Client L', statut: 'signe' }] },
    })
    mocks.getChantiersSynthese.mockResolvedValue({ data: {
      en_cours: 3, en_retard: 1,
      par_etape: [
        { cle: 'signe', libelle: 'Signé', nombre: 2, a_encaisser_ttc: null },
        { cle: 'cloture', libelle: 'Clôturé', nombre: 23, a_encaisser_ttc: null },
      ],
    } })
    renderPage()
    const rangee = await screen.findByTestId('chantiers-synthese-liste')
    expect(within(rangee).getByRole('button', { name: /Clôturé/ })).toHaveTextContent('23')
    expect(within(rangee).getByRole('button', { name: /Signé/ })).toHaveTextContent('2')
    expect(rangee).toHaveTextContent('1 pose(s) en retard')
  })

  it('Liste : synthèse non servie → rangée de compteurs omise (aucun chiffre recompté)', async () => {
    mocks.getInstallations.mockResolvedValue({
      data: { count: 1, results: [{ id: 62, reference: 'CH-L5-062', client_nom: 'Client M', statut: 'cloture' }] },
    })
    mocks.getChantiersSynthese.mockRejectedValue(new Error('indisponible'))
    renderPage()
    await waitFor(() => expect(screen.getAllByText('CH-L5-062').length).toBeGreaterThan(0))
    await waitFor(() => expect(mocks.getChantiersSynthese).toHaveBeenCalled())
    expect(screen.queryByTestId('chantiers-synthese-liste')).toBeNull()
  })

  // Fin de lot L5 — « Clôturé 23 » déplié sans carte chargée : une phrase et un
  // lien qui ouvre la Liste filtrée sur Clôturé (jamais une colonne muette).
  it('Par étape : Clôturé déplié vide ⇒ phrase + « Ouvrir la liste des chantiers clôturés »', async () => {
    mocks.getInstallations.mockResolvedValue({
      data: { count: 1, results: [{ id: 71, reference: 'CH-L5-071', client_nom: 'Villa Test', statut: 'signe' }] },
    })
    mocks.getChantiersSynthese.mockResolvedValue({ data: {
      en_cours: 1, par_etape: [{ cle: 'cloture', libelle: 'Clôturé', nombre: 23, a_encaisser_ttc: null }],
    } })
    const { container } = renderPage('/chantiers', undefined, { plein: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Déplier la colonne Clôturé' }))
    const colonne = screen.getByRole('region', { name: /^Clôturé/ })
    expect(colonne).toHaveTextContent('Aucun chantier clôturé chargé dans ce tableau.')
    fireEvent.click(within(colonne).getByRole('button', { name: 'Ouvrir la liste des chantiers clôturés' }))
    await waitFor(() => expect(container.querySelector('.cte-ecran')).toBeNull())
    expect(localStorage.getItem('taqinor.chantiers.view')).toBeNull() // verdict 1 (G5)
    // La Liste est filtrée sur Clôturé : le chantier « Signé » n'y figure pas.
    expect(screen.queryAllByText('CH-L5-071')).toHaveLength(0)
  })

  it('rejeu final P3 — Clôturé repliée garde son montant : le total est la somme des colonnes visibles', async () => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 0, results: [] } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: {
      en_cours: 1, a_encaisser: { montant_ttc: '45500.00', nb_etapes: 2, tranches: [] },
      par_etape: [{ cle: 'signe', libelle: 'Signé', nombre: 1, a_encaisser_ttc: '14000.00' },
        { cle: 'cloture', libelle: 'Clôturé', nombre: 23, a_encaisser_ttc: '31500.00' }],
    } })
    renderPage('/chantiers', undefined, { plein: true })
    await screen.findByRole('button', { name: 'Déplier la colonne Clôturé' })
    expect(screen.getByRole('region', { name: /^Clôturé/ }).textContent.replace(/\s/g, ' ')).toContain('31 500 DH à encaisser')
  })

  // Fin de lot L5 — glisser Signé → Matériel commandé REFUSÉ par le serveur :
  // la raison en clair au-dessus du tableau, la carte reste dans Signé, on relit.
  it('Par étape : glisser refusé par le serveur ⇒ refus dit en clair, carte remise dans sa colonne', async () => {
    const inst = { id: 72, reference: 'CH-L5-072', client_nom: 'Villa Refus', statut: 'signe' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: null })
    mocks.updateInstallation.mockRejectedValue({ response: { status: 400, data: {
      statut: ['L’acompte n’est pas encaissé : le matériel ne peut pas encore être commandé.'],
    } } })
    renderPage('/chantiers', undefined, { plein: true })
    await screen.findByText('Villa Refus')
    const appels = mocks.getInstallations.mock.calls.length
    await act(async () => {
      mocks.dnd.onDragEnd({ active: { data: { current: { inst } } }, over: { id: 'materiel_commande' } })
    })
    await waitFor(() => expect(mocks.updateInstallation).toHaveBeenCalledWith(72, { statut: 'materiel_commande' }))
    const refus = await screen.findByText(/Villa Refus reste à l’étape « Signé »/)
    expect(refus).toHaveAttribute('role', 'status')
    expect(refus).toHaveTextContent('L’acompte n’est pas encaissé : le matériel ne peut pas encore être commandé.')
    expect(refus.textContent).not.toMatch(/400|materiel_commande|Error/)
    expect(within(screen.getByRole('region', { name: /^Signé/ })).getByText('Villa Refus')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: /^Matériel commandé/ })).queryByText('Villa Refus')).toBeNull()
    await waitFor(() => expect(mocks.getInstallations.mock.calls.length).toBeGreaterThan(appels))
  })

  // Verdict 3 — A3 : ce que le bandeau dit selon l'issue du dépôt.
  it.each([
    ['« Passer outre » annulé par le Directeur', { response: { status: 409, data: { detail: 'Refusé.', passe_outre: 'directeur' } } }, null],
    ['réponse jamais arrivée', { code: 'ECONNABORTED', config: { method: 'patch' } }, /a peut-être abouti\. Vérifiez avant de recommencer/],
    ['panne du serveur', { response: { status: 500, data: '<html>500</html>' } }, /reste à l’étape « Signé » : le changement n’a pas été accepté/],
  ])('Par étape, dépôt : %s', async (_, erreur, attendu) => {
    const inst = { id: 74, reference: 'CH-74', client_nom: 'Villa Issue', statut: 'signe' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: null })
    mocks.updateInstallation.mockRejectedValue(erreur)
    const { container } = renderPage('/chantiers', undefined, { plein: true })
    await screen.findByText('Villa Issue')
    await act(async () => {
      mocks.dnd.onDragEnd({ active: { data: { current: { inst } } }, over: { id: 'materiel_commande' } })
    })
    if (attendu) expect(await screen.findByText(attendu)).toBeInTheDocument()
    else {
      expect(await screen.findByText('Villa Issue reste à « Signé ».')).toHaveClass('sr-only')
      expect(container.querySelector('.kb-recul-msg')).toBeNull()
    }
    expect(within(screen.getByRole('region', { name: /^Signé/ })).getByText('Villa Issue')).toBeInTheDocument()
  })

  it('déposer sur Clôturé : la fenêtre dit ce qu’il reste à encaisser ; confirmer clôture quand même', async () => {
    const inst = { id: 82, reference: 'CH-82', client_nom: 'Villa Soldes', statut: 'receptionne' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: null })
    mocks.getChantierArgent.mockResolvedValue({ data: exempleContrat('installations', 'chantier_argent', 'exemple') })
    mocks.updateInstallation.mockClear()
    mocks.updateInstallation.mockResolvedValue({ data: { ...inst, statut: 'cloture' } })
    renderPage('/chantiers', undefined, { plein: true })
    await screen.findByText('Villa Soldes')
    await act(async () => { mocks.dnd.onDragEnd({ active: { data: { current: { inst } } }, over: { id: 'cloture' } }) })
    const boite = await screen.findByRole('alertdialog')
    expect(boite.textContent.replaceAll('\u00a0', ' ')).toContain('Il reste 43 400 DH à encaisser sur ce chantier.')
    expect(boite).toHaveTextContent('le chantier sera verrouillé')
    expect(mocks.updateInstallation).not.toHaveBeenCalled()
    fireEvent.click(within(boite).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(mocks.updateInstallation).toHaveBeenCalledWith(82, { statut: 'cloture' }))
  })

  it.each(['kenitra', 'KÉNITRA', 'ecole al', 'CH-75'])('A5 — la recherche « %s » trouve École Al Manar à Kénitra, et elle seule', async (q) => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 2, results: [
      { id: 75, reference: 'CH-75', client_nom: 'École Al Manar', site_ville: 'Kénitra', statut: 'signe' },
      { id: 76, reference: 'CH-76', client_nom: 'Villa Tazi', site_ville: 'Rabat', statut: 'signe' },
    ] } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: null })
    const emplacement = document.createElement('div')
    document.body.append(emplacement)
    try {
      renderPage('/chantiers', undefined, { plein: true, emplacementRecherche: emplacement })
      expect(await screen.findByText('Villa Tazi')).toBeInTheDocument()
      fireEvent.change(within(emplacement).getByRole('searchbox', { name: 'Rechercher un chantier' }), { target: { value: q } })
      await waitFor(() => expect(screen.queryByText('Villa Tazi')).toBeNull())
      expect(screen.getByText('École Al Manar')).toBeInTheDocument()
    } finally { emplacement.remove() }
  })

  // ACHT1427 — Décision fondateur 19/12/2026 : lecture ouverte au commercial,
  // restreinte à l'état. L'écran lit la `vue` SERVIE (contrat chantier_vue_etat).
  it('vue servie « etat » : cartes sans action, aucune route 403 appelée', async () => {
    const { frise: _frise, ...ligne } = VUE_ETAT.exemple
    mocks.getInstallations.mockResolvedValue({
      data: { count: 1, vue: 'etat', results: [{ ...ligne, frise: null, etape_rang: null, etape_total: null }] },
    })
    mocks.getInstallation.mockResolvedValue({ data: VUE_ETAT.exemple })
    mocks.dnd = null // gardé d'un test précédent sinon
    const sonde = nouvelleSonde()
    renderPage('/chantiers', undefined, undefined, sonde)

    const carte = await screen.findByRole('button', { name: `Voir l'état de ${VUE_ETAT.exemple.reference}` })
    expect(within(carte).getByText(VUE_ETAT.exemple.client_nom)).toBeInTheDocument()
    expect(within(carte).getByText(VUE_ETAT.exemple.statut_display)).toBeInTheDocument()
    expect(within(carte).getByText('Pose le 23/12/2026')).toBeInTheDocument()
    // Aucune autre vue, aucun export, aucun glisser ; aucune route 403 appelée.
    expect(screen.queryByText(/Exporter Excel/i)).toBeNull()
    expect(mocks.dnd).toBeNull()
    expect(mocks.getChantiersSynthese).not.toHaveBeenCalled()

    fireEvent.click(carte)
    await waitFor(() => expect(sonde.loc.search).toBe(`?id=${VUE_ETAT.exemple.id}`))
    expect(await screen.findByText("Vous voyez l'état du chantier. Le détail est suivi par le bureau.")).toBeInTheDocument()
    const frise = await screen.findByRole('region', { name: 'Où en est ce chantier' })
    expect(within(frise).getAllByRole('listitem')).toHaveLength(VUE_ETAT.exemple.etape_total)
    expect(mocks.getInstallation).toHaveBeenCalledWith(String(VUE_ETAT.exemple.id))
    expect(mocks.getChantiersSynthese).not.toHaveBeenCalled()
    expect(mocks.updateInstallation).not.toHaveBeenCalled()
  })

  it('vue servie « etat » et liste vide : phrase et état vide, synthèse jamais appelée', async () => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 0, vue: 'etat', results: [] } })
    renderPage()
    expect(await screen.findByText('Aucun chantier')).toBeInTheDocument()
    expect(mocks.getChantiersSynthese).not.toHaveBeenCalled()
  })

  // ACHT1522 — le calendrier lit LA date de pose servie (`date_pose`), la même
  // que la liste et la fiche, jamais la seule date saisie (`date_pose_prevue`).
  it('calendrier : le chantier paraît au jour de `date_pose`, pas de `date_pose_prevue`', async () => {
    localStorage.setItem('taqinor.chantiers.view', 'calendrier')
    const now = new Date()
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [
      { id: 52, reference: 'CH-ACHT1522', client_nom: 'Client P', statut: 'planifie',
        date_pose: `${ym}-24`, date_pose_prevue: `${ym}-10` },
    ] } })
    const { container } = renderPage()
    await waitFor(() => expect(container.querySelector('.cal-chip')).not.toBeNull())
    const jour = container.querySelector('.cal-chip').closest('.cal-cell').querySelector('.cal-day-number')
    expect(jour.textContent).toBe('24')
  })

  // ACHT1522 — une intervention de pose datée fait foi : glisser la puce ne la
  // déplace pas ; l'écran le dit et ne laisse aucune date écrite pour rien.
  it.each([
    ['date saisie différente : aucune requête', '10', []],
    ['date saisie égale : la date saisie est remise', '24', ['19', '24']],
  ])('dépôt calendrier, pose tenue par une intervention — %s', async (_, saisie, ecritures) => {
    localStorage.setItem('taqinor.chantiers.view', 'calendrier')
    const now = new Date()
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const erreur = vi.spyOn(toast, 'error')
    let enBase = { id: 53, reference: 'CH-TENUE', client_nom: 'Client T', statut: 'planifie',
      date_pose: `${ym}-24`, date_pose_prevue: `${ym}-${saisie}` }
    mocks.getInstallations.mockImplementation(() => Promise.resolve({ data: { count: 1, results: [enBase] } }))
    mocks.updateInstallation.mockImplementation((id, data) => {
      enBase = { ...enBase, ...data }
      return Promise.resolve({ data: { ...enBase, date_pose: undefined } }) // la réponse d'écriture ne la sert pas
    })
    const { container } = renderPage()
    await waitFor(() => expect(container.querySelector('.cal-chip')).not.toBeNull())
    const cible = [...container.querySelectorAll('.cal-cell:not(.cal-cell-out)')]
      .find((c) => c.querySelector('.cal-day-number')?.textContent === '19')
    fireEvent.dragStart(container.querySelector('.cal-chip'), { dataTransfer: { setData: vi.fn(), effectAllowed: '' } })
    fireEvent.drop(cible)
    const phrase = `La pose de CH-TENUE reste au 24/${ym.slice(5)} : une intervention de pose est planifiée ce jour-là. Déplacez-la dans le Planning.`
    await waitFor(() => expect(erreur).toHaveBeenCalledWith(phrase))
    expect(mocks.updateInstallation.mock.calls.map(([, d]) => d.date_pose_prevue)).toEqual(ecritures.map((j) => `${ym}-${j}`))
    expect(mocks.toastWithUndo).not.toHaveBeenCalled()
    erreur.mockRestore()
  })

  // ACHT1400 écart 1 — la phrase d'état est celle du serveur (ACHT1512), mot pour
  // mot ; elle revient après un glisser (la réponse d'écriture ne la sert pas).
  it('Par étape : la phrase servie est affichée, et relue après un glisser', async () => {
    let enBase = { id: 54, reference: 'CH-ETAT', client_nom: 'Client E', statut: 'signe',
      etat_carte: { niveau: 'a_regler', libelle: 'Acompte reçu, matériel à commander' } }
    mocks.getInstallations.mockImplementation(() => Promise.resolve({ data: { count: 1, results: [enBase] } }))
    mocks.updateInstallation.mockImplementation((id, data) => {
      enBase = { ...enBase, ...data, etat_carte: { niveau: 'a_surveiller', libelle: 'Acompte reçu, date de pose à fixer' } }
      return Promise.resolve({ data: { ...enBase, etat_carte: undefined } })
    })
    const { container } = renderPage('/chantiers', undefined, { plein: true })
    await waitFor(() => expect(container.querySelector('.cte-etat')?.textContent).toBe('à régler : Acompte reçu, matériel à commander'))
    await act(async () => {
      mocks.dnd.onDragEnd({ active: { id: 54, data: { current: { inst: enBase } } }, over: { id: 'materiel_commande' } })
    })
    await waitFor(() => expect(container.querySelector('.cte-etat')?.textContent).toBe('à surveiller : Acompte reçu, date de pose à fixer'))
  })

  // ACHT1400 — « Liste » ouvre la liste de la maquette ; l'ancien écran est « Tableau ».
  it('« Liste » : une ligne par chantier en ordre d’étape, sans Exporter Excel ; « Tableau » garde tout l’ancien écran', async () => {
    // Horloge figée à la date que les données supposent : l'écran écrit l'année
    // (ou le mois) dès que la date n'est plus dans l'année (le mois) en cours.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-15T10:00:00Z') })
    mocks.getInstallations.mockResolvedValue({ data: { count: 2, results: [
      { id: 61, reference: 'CH-L-061', client_nom: 'Posé Bis', statut: 'installe', date_pose: null, equipe_nom: null },
      { id: 62, reference: 'CH-L-062', client_nom: 'Signé Un', statut: 'signe', ville: 'Ville Essai', type_libelle: 'Commerce',
        puissance_kwc: 37, date_pose: '2027-03-12', equipe_nom: 'Équipe Essai', materiel_resume: { libelle: 'complet', etat: 'complet', manques: 0 },
        etat_carte: { niveau: 'a_surveiller', libelle: 'Acompte attendu' } },
    ] } })
    const poserGeste = vi.fn()
    const { container } = renderPage('/chantiers', { user: { id: 1 }, role: 'admin', permissions: ['installation_export'] }, { plein: true, poserGeste })
    await screen.findByText('Signé Un')
    fireEvent.click(within(screen.getByRole('group', { name: 'Choisir la vue' })).getByRole('button', { name: 'Liste' }))
    const lignes = await waitFor(() => {
      const l = container.querySelectorAll('.cte-ligne')
      expect(l).toHaveLength(2)
      return l
    })
    for (const texte of ['Signé Un', 'Ville Essai', 'Commerce · 37', 'Signé', 'Acompte attendu', 'Pose ven. 12 mars 2027', 'Matériel en stock', 'Équipe Essai']) {
      expect(lignes[0]).toHaveTextContent(texte)
    }
    for (const texte of ['Posé Bis', 'Ville à renseigner', 'Pose à fixer', 'Matériel à renseigner', 'Équipe non renseignée']) {
      expect(lignes[1]).toHaveTextContent(texte)
    }
    const vues = screen.getByRole('group', { name: 'Choisir la vue' })
    expect(within(vues).getByRole('button', { name: 'Liste' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: /Exporter Excel/ })).toBeNull()
    expect(screen.queryByText(/Entonnoir/)).toBeNull()
    // ACHT1950 — plus de lien au pied : l'écran le range dans « Plus », et l'en retire une fois le tableau ouvert.
    expect(screen.queryByRole('button', { name: 'Tableau complet' })).toBeNull()
    expect(poserGeste.mock.lastCall[0]).toMatchObject({ label: 'Tableau complet' })
    act(() => poserGeste.mock.lastCall[0].onClick())
    expect(poserGeste).toHaveBeenLastCalledWith(null)
    expect(await screen.findByRole('button', { name: /Exporter Excel/ })).toBeInTheDocument()
    expect(container.querySelector('.cte-ecran')).toBeNull()
    for (const vue of ['Par étape', 'Liste', 'Tableau', 'Kanban', 'Calendrier']) {
      expect(screen.getByRole('radio', { name: vue })).toBeInTheDocument()
    }
    // Verdict 1 (G5) — l'ancien écran n'est pas retenu : la prochaine visite rouvre la Liste.
    expect(localStorage.getItem('taqinor.chantiers.view')).toBe('liste')
  })

  it.each([['d’abord', [0, 1]], ['en dernier', [1, 0]]])('« Mes chantiers » puis « Tous », vite, réponse périmée arrivée %s : elle ne vide pas l’écran (tour 5, C5-6)', async (_, ordre) => {
    const inst = { id: 90, reference: 'CH-90', client_nom: 'Villa Course', statut: 'signe' }
    const page = (results) => ({ data: { count: results.length, results } })
    mocks.getInstallations.mockResolvedValue(page([inst]))
    renderPage('/chantiers', undefined, { plein: true })
    await screen.findByText('Villa Course')
    const reponses = []
    mocks.getInstallations.mockImplementation((p) => new Promise((ok) => { reponses.push([p, ok]) }))
    const mes = screen.getByRole('button', { name: 'Mes chantiers' })
    fireEvent.click(mes)
    await waitFor(() => expect(reponses).toHaveLength(1))
    fireEvent.click(mes)
    await waitFor(() => expect(reponses).toHaveLength(2))
    for (const i of ordre) {
      await act(async () => { reponses[i][1](page(i ? [inst] : [])) })
      expect(screen.queryByText(/Aucun chantier/)).toBeNull()
      expect(mes.hasAttribute('aria-busy')).toBe(ordre[0] === 0 && i === 0)
    }
    expect(await screen.findByText('Villa Course')).toBeInTheDocument()
    expect(mes).not.toHaveAttribute('aria-busy')
  })

  it('« Mes chantiers » vide puis « Tous » : le cadre reste, en squelette, jusqu’à la réponse (tour 6, C5-6)', async () => {
    const inst = { id: 91, reference: 'CH-91', client_nom: 'Villa Cadre', statut: 'signe' }
    const page = (results) => ({ data: { count: results.length, results } })
    mocks.getInstallations.mockResolvedValue(page([inst]))
    const { container } = renderPage('/chantiers', undefined, { plein: true })
    await screen.findByText('Villa Cadre')
    mocks.getInstallations.mockResolvedValue(page([]))
    fireEvent.click(screen.getByRole('button', { name: 'Mes chantiers' }))
    await screen.findByText(/^Aucun chantier ne vous est confié/)
    let repondre
    mocks.getInstallations.mockReturnValue(new Promise((r) => { repondre = r }))
    fireEvent.click(screen.getByRole('button', { name: /^Tous/ }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Chargement…$/))
    expect(container.querySelectorAll('.cte-squelette')).toHaveLength(6)
    expect(screen.queryByText(/Aucun chantier/)).toBeNull()
    await act(async () => { repondre(page([inst])) })
    expect(await screen.findByText('Villa Cadre')).toBeInTheDocument()
    expect(container.querySelector('.cte-squelette')).toBeNull()
  })

  it.each([
    ['kasbah marrakech', ['Hôtel Al Kasbah']], ['  MARRAKECH   hotel ', ['Hôtel Al Kasbah']], ['kasbah fes', []], ['al', ['Hôtel Al Kasbah', 'Al Manar']],
  ])('recherche « %s » : chaque mot compte, dans n’importe quel champ (tour 7)', async (q, noms) => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 2, results: [
      { id: 92, reference: 'CH-92', client_nom: 'Hôtel Al Kasbah', site_ville: 'Marrakech', statut: 'signe' },
      { id: 93, reference: 'CH-93', client_nom: 'Al Manar', site_ville: 'Fès', statut: 'signe' },
    ] } })
    const entete = document.createElement('div')
    document.body.append(entete)
    try {
      renderPage('/chantiers', undefined, { plein: true, emplacementRecherche: entete })
      await screen.findByText('Hôtel Al Kasbah')
      fireEvent.change(within(entete).getByRole('searchbox'), { target: { value: q } })
      await waitFor(() => expect(['Hôtel Al Kasbah', 'Al Manar'].filter((n) => screen.queryByText(n))).toEqual(noms))
    } finally { entete.remove() }
  })

  it('technicien : tous les chantiers servis s’affichent, même ceux d’un autre responsable ; « Mes chantiers » aussi (tour 8, C7-1)', async () => {
    const noms = ['Usine Atlas', 'Omar Tazi', 'Riad Fassi', 'Villa Quatre']
    mocks.getInstallations.mockResolvedValue({ data: { count: 4, results: noms.map((client_nom, i) => (
      { id: 100 + i, reference: `CH-${i}`, client_nom, statut: 'planifie', technicien_responsable: i ? 99 : 7 })) } })
    renderPage('/chantiers', { user: { id: 7 }, role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }, { plein: true })
    for (const n of noms) expect(await screen.findByText(n)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mes chantiers' }))
    await waitFor(() => expect(mocks.getInstallations).toHaveBeenLastCalledWith(expect.objectContaining({ mine: 'only' })))
    for (const n of noms) expect(await screen.findByText(n)).toBeInTheDocument()
  })

  it('« Mes chantiers » : l’attente se dit jusqu’à la réponse, jamais « aucun chantier » entre-temps (verdict 1, G4)', async () => {
    const inst = { id: 64, reference: 'CH-L-064', client_nom: 'Villa Attente', statut: 'signe' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: { en_cours: 1 } })
    renderPage('/chantiers', undefined, { plein: true })
    await screen.findByText('Villa Attente')
    let repondre
    mocks.getInstallations.mockReturnValue(new Promise((r) => { repondre = r }))
    fireEvent.click(screen.getByRole('button', { name: 'Mes chantiers' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Chargement…$/)
    expect(screen.getByRole('button', { name: 'Mes chantiers' })).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByText(/Aucun chantier/)).toBeNull()
    await act(async () => { repondre({ data: { count: 0, results: [] } }) })
    expect(await screen.findByText(/^Aucun chantier ne vous est confié pour le moment\./)).toBeInTheDocument()
    expect(screen.queryByText(/ne correspond/)).toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^0 affiché sur 1$/)
    expect(screen.getByRole('button', { name: 'Mes chantiers' })).not.toHaveAttribute('aria-busy')
  })

  it('« Liste » : une ligne ouvre la fiche ; les pastilles filtrent ; rien à montrer ⇒ une phrase', async () => {
    localStorage.setItem('taqinor.chantiers.view', 'liste')
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [
      { id: 63, reference: 'CH-L-063', client_nom: 'Sans Retard', statut: 'signe' },
    ] } })
    const { container } = renderPage()
    await screen.findByText('Sans Retard')
    fireEvent.click(screen.getByRole('button', { name: /^En retard/ }))
    expect(container.querySelectorAll('.cte-ligne')).toHaveLength(0)
    expect(screen.getByText(/Aucun chantier en cours ne correspond/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Tous/ }))
    fireEvent.click(container.querySelector('.cte-ligne'))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  // ACHT1500 — le Directeur peut sauter des étapes au glisser : la requête part,
  // le serveur répond et le dialogue commun « Passer outre » fait le reste.
  it.each([
    ['cadre plein, « Par étape »', 'etape', { plein: true }],
    ['« Kanban »', 'kanban', null],
  ])('%s : saut de deux étapes — Directeur : la requête part ; autre profil : refus dit, aucune requête', async (_, vue, coque) => {
    localStorage.setItem('taqinor.chantiers.view', vue)
    const inst = { id: 73, reference: 'CH-L5-073', client_nom: 'Villa Saut', statut: 'signe' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.updateInstallation.mockResolvedValue({ data: { ...inst, statut: 'planifie' } })
    const glisser = { active: { id: 73, data: { current: { inst } } }, over: { id: 'planifie' } }
    const annonce = () => mocks.dnd.accessibility.announcements.onDragEnd(glisser)

    renderPage('/chantiers', { user: { id: 3 }, role: 'admin', role_nom: 'Commercial', permissions: [] }, coque)
    await screen.findByText('Villa Saut')
    expect(annonce()).toMatch(/reste à «/)
    await act(async () => { mocks.dnd.onDragEnd(glisser) })
    expect(screen.getByText(/d'une étape à la fois\.$/, { selector: '.kb-recul-msg [role="status"]' })).toBeInTheDocument()
    expect(mocks.updateInstallation).not.toHaveBeenCalled()
    cleanup()

    renderPage('/chantiers', { user: { id: 1 }, role: 'normal', role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'journal_activite_voir', 'installation_gerer'] }, coque)
    await screen.findByText('Villa Saut')
    expect(annonce()).not.toMatch(/reste à «/)
    await act(async () => { mocks.dnd.onDragEnd(glisser) })
    await waitFor(() => expect(mocks.updateInstallation).toHaveBeenCalledWith(73, { statut: 'planifie' }))
    expect(screen.queryByText(/Mouvement impossible/)).toBeNull()
  })

  it.each([
    ['cadre plein, « Par étape »', 'etape', { plein: true }],
    ['« Kanban »', 'kanban', null],
  ])('%s : recul de deux étapes — Directeur : la requête part ; autre profil : refus dit, aucune requête', async (_, vue, coque) => {
    localStorage.setItem('taqinor.chantiers.view', vue)
    const inst = { id: 74, reference: 'CH-L5-074', client_nom: 'Villa Recul', statut: 'en_cours' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.updateInstallation.mockResolvedValue({ data: { ...inst, statut: 'materiel_commande' } })
    const glisser = { active: { id: 74, data: { current: { inst } } }, over: { id: 'materiel_commande' } }

    renderPage('/chantiers', { user: { id: 3 }, role: 'responsable', role_nom: 'Commercial responsable', permissions: [] }, coque)
    await screen.findByText('Villa Recul')
    expect(mocks.dnd.accessibility.announcements.onDragEnd(glisser)).toMatch(/reste à «/)
    await act(async () => { mocks.dnd.onDragEnd(glisser) })
    expect(screen.getByText(/d'une étape à la fois\.$/, { selector: '.kb-recul-msg [role="status"]' })).toBeInTheDocument()
    expect(mocks.updateInstallation).not.toHaveBeenCalled()
    cleanup()

    renderPage('/chantiers', { user: { id: 1 }, role: 'normal', role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'journal_activite_voir', 'installation_gerer'] }, coque)
    await screen.findByText('Villa Recul')
    await act(async () => { mocks.dnd.onDragEnd(glisser) })
    await waitFor(() => expect(mocks.updateInstallation).toHaveBeenCalledWith(74, { statut: 'materiel_commande' }))
    expect(screen.queryByText(/Mouvement impossible/)).toBeNull()
  })

  // Rejeu P43-03 — les vrais droits de l'Admin Ventes (registre figé) : il lit, il ne déplace rien.
  it.each([
    ['Admin Ventes', false, 'etape'], ['Admin Ventes', false, 'kanban'],
    ['Responsable', true, 'etape'], ['Directeur', true, 'kanban'],
  ])('%s : carte déplaçable = %s (vue %s)', async (nom, deplacable, vue) => {
    localStorage.setItem('taqinor.chantiers.view', vue)
    const permissions = Object.fromEntries(registrePermissions().registres_roles.CANONICAL_SYSTEM_ROLES)[nom]
    const inst = { id: 79, reference: 'CH-79', client_nom: 'Villa Droits', statut: 'signe', peut_modifier: true }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: null })
    renderPage('/chantiers', { user: { id: 1 }, role: 'normal', role_nom: nom, permissions }, vue === 'etape' ? { plein: true } : null)
    const carte = (await screen.findByText('Villa Droits')).closest('button')
    expect(carte.hasAttribute('aria-roledescription')).toBe(deplacable)
    expect(screen.queryByLabelText(/Changer le statut du chantier/) != null).toBe(deplacable && vue === 'kanban')
    if (vue === 'etape') expect(screen.queryByText(/Glisser une carte/) != null).toBe(deplacable)
    fireEvent.click(carte)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  // Un Technicien responsable lit les chantiers de son équipe : seuls les siens se déplacent.
  it.each(['etape', 'kanban', 'calendrier'])('`peut_modifier` servi par chantier : faux ne se glisse pas, vrai et absent oui (vue %s)', async (vue) => {
    localStorage.setItem('taqinor.chantiers.view', vue)
    const nom = 'Technicien responsable'
    const permissions = Object.fromEntries(registrePermissions().registres_roles.CANONICAL_SYSTEM_ROLES)[nom]
    const jour = new Date()
    const datePose = `${jour.getFullYear()}-${String(jour.getMonth() + 1).padStart(2, '0')}-15`
    const inst = (id, plus) => ({ id, reference: `CH-${id}`, client_nom: `Villa ${id}`, statut: 'signe', date_pose: datePose, date_pose_prevue: datePose, ...plus })
    mocks.getInstallations.mockResolvedValue({ data: { count: 3, results: [inst(81, { peut_modifier: false }), inst(82, { peut_modifier: true }), inst(83)] } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: null })
    renderPage('/chantiers', { user: { id: 1 }, role: 'normal', role_nom: nom, permissions }, vue === 'etape' ? { plein: true } : null)
    const texte = (id) => (vue === 'calendrier' ? `CH-${id}` : `Villa ${id}`)
    const glissable = (id) => {
      const carte = screen.getByText(texte(id)).closest('button')
      return vue === 'calendrier' ? carte.getAttribute('draggable') === 'true' : carte.hasAttribute('aria-roledescription')
    }
    await screen.findByText(texte(81))
    expect([81, 82, 83].map(glissable)).toEqual([false, true, true])
    if (vue === 'kanban') expect(screen.getAllByLabelText(/Changer le statut du chantier/)).toHaveLength(2)
  })

  // Tour 4 (C4-2) — « Passer outre » confirmé, puis refus d'une étape traversée (contrat) : jamais muet.
  it('second refus après « Passer outre » : la raison du serveur s’affiche et reste', async () => {
    const inst = { id: 77, reference: 'CH-77', client_nom: 'Villa Motif', statut: 'signe' }
    const refus = documentContrat('installations', 'chantier_changer_statut').exemple_409_saut_arrete_par_une_condition
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.updateInstallation.mockRejectedValue({ config: { method: 'patch', _passeOutre: true }, response: { status: 409, data: refus } })
    const { container } = renderPage('/chantiers', { user: { id: 1 }, role: 'normal', role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'journal_activite_voir', 'installation_gerer'] }, { plein: true })
    await screen.findByText('Villa Motif')
    await act(async () => { mocks.dnd.onDragEnd({ active: { data: { current: { inst } } }, over: { id: 'planifie' } }) })
    await waitFor(() => expect(container.querySelector('.kb-recul-msg')).toHaveTextContent(`Villa Motif reste à l’étape « Signé » : ${refus.detail}`))
  })

  // Même règle au sélecteur de la vue Kanban : « Annuler » du passe-outre ne redit rien, un refus non franchissable se dit.
  it.each([['exemple', false], ['exemple_409_saut_arrete_par_une_condition', true]])('sélecteur du Kanban, Directeur : refus %s', async (cle, dit) => {
    localStorage.setItem('taqinor.chantiers.view', 'kanban')
    const refus = documentContrat('installations', 'chantier_changer_statut')[cle]
    const erreur = vi.spyOn(toast, 'error')
    const inst = { id: 79, reference: 'CH-79', client_nom: 'Villa Saut', statut: 'signe' }
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.updateInstallation.mockRejectedValue({ response: { status: 409, data: refus } })
    renderPage('/chantiers', { user: { id: 1 }, role: 'normal', role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'journal_activite_voir', 'installation_gerer'] })
    const select = (await screen.findAllByLabelText(/Changer le statut du chantier CH-79/))[0]
    await act(async () => { fireEvent.change(select, { target: { value: 'en_cours' } }) })
    expect(mocks.updateInstallation).toHaveBeenCalledWith(79, { statut: 'en_cours' })
    if (dit) expect(erreur).toHaveBeenCalledWith(refus.detail)
    else expect(erreur).not.toHaveBeenCalled()
    erreur.mockRestore()
  })

  // Tour 4 (C4-10) — entre l'écriture et la relecture : la carte dit qu'elle se met à jour, garde
  // ses autres clés, et les totaux suivent la première synthèse reçue.
  it.each([['relue', true], ['relecture en panne', false]])('après un glisser réussi (%s) : jamais de carte sans état', async (_, reussie) => {
    const inst = { id: 78, reference: 'CH-78', client_nom: 'Villa État', ville: 'Fès', equipe_initiale: 'H', statut: 'signe', etat_carte: { niveau: 'a_regler', libelle: 'Acompte attendu' } }
    const apres = { ...inst, statut: 'materiel_commande', etat_carte: { niveau: 'tout_va_bien', libelle: 'Matériel en route' } }
    const synthese = (signe) => ({ data: { en_cours: 1, par_etape: [{ cle: 'signe', nombre: signe, a_encaisser_ttc: null }, { cle: 'materiel_commande', nombre: 1 - signe, a_encaisser_ttc: null }] } })
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [inst] } })
    mocks.getChantiersSynthese.mockResolvedValue(synthese(1))
    mocks.updateInstallation.mockResolvedValue({ data: { id: 78, reference: 'CH-78', client_nom: 'Villa État', statut: 'materiel_commande' } })
    renderPage('/chantiers', undefined, { plein: true })
    await screen.findByText('Acompte attendu')
    let relire
    mocks.getInstallations.mockReturnValue(new Promise((ok, ko) => { relire = reussie ? () => ok({ data: { count: 1, results: [apres] } }) : () => ko(new Error('panne')) }))
    mocks.getChantiersSynthese.mockResolvedValue(synthese(0))
    await act(async () => { mocks.dnd.onDragEnd({ active: { data: { current: { inst } } }, over: { id: 'materiel_commande' } }) })
    const colonne = screen.getByRole('region', { name: /^Matériel commandé/ })
    expect(await within(colonne).findByText('Mise à jour…')).toBeInTheDocument()
    expect(within(colonne).getByText('Fès')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('region', { name: /^Matériel commandé/ })).toHaveAccessibleName(/1/))
    await act(async () => { relire() })
    expect(await within(colonne).findByText(reussie ? 'Matériel en route' : 'État à relire')).toBeInTheDocument()
    expect(screen.queryByText('Mise à jour…')).toBeNull()
  })

  it('C10-3 — une référence tapée n’est jamais appelée « numéro de série », et ne lance pas cette recherche', async () => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 1, results: [{ id: 5, reference: 'CHT-202612-0005', client_nom: 'Villa Cinq', statut: 'installe' }] } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: null })
    const emplacement = document.createElement('div')
    document.body.append(emplacement)
    try {
      renderPage('/chantiers', { user: { id: 1 }, role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }, { plein: true, emplacementRecherche: emplacement })
      await screen.findByText('Villa Cinq')
      const champ = within(emplacement).getByRole('searchbox')
      fireEvent.change(champ, { target: { value: 'CHT-202612-0010' } })
      expect(await screen.findByText(/ne correspond à ces filtres/)).toBeInTheDocument()
      await act(async () => { await new Promise((ok) => { setTimeout(ok, 400) }) })
      expect(screen.queryByText(/numéro de série/)).toBeNull()
      expect(mocks.getInstallations).not.toHaveBeenCalledWith(expect.objectContaining({ serie: expect.anything() }))
      fireEvent.change(champ, { target: { value: 'cht-202612-0005' } })
      expect(await screen.findByText('Villa Cinq')).toBeInTheDocument()
    } finally { emplacement.remove() }
  })

  it.each([
    ['droit accordé', ['installation_voir'], false], ['numéro ignoré par le serveur', ['installation_voir'], true], ['sans droit du module', ['equipement_voir'], true],
  ])('C5-1 (tour 8) — recherche par numéro de série au serveur : %s', async (_, permissions, ignoree) => {
    const [autre, toit] = [[76, 'Villa Autre'], [77, 'Usine Toit']].map(([id, client_nom]) => ({ id, reference: `CH-${id}`, client_nom, statut: 'installe' }))
    let repondre = null
    mocks.getInstallations.mockImplementation((p) => {
      if (!p?.serie) return Promise.resolve({ data: { count: 2, results: [autre, toit] } })
      if (p.serie === 'PANNE-01') return Promise.reject(new Error('panne'))
      if (ignoree) return Promise.resolve({ data: { count: 2, results: [autre, toit], serie_ignoree: true } })
      const results = p.serie === 'SN-ATLAS-0001' ? [toit] : []
      return new Promise((ok) => { repondre = () => ok({ data: { count: results.length, results } }) })
    })
    mocks.getChantiersSynthese.mockResolvedValue({ data: null })
    const emplacement = document.createElement('div')
    document.body.append(emplacement)
    const [court, long] = ['Client, ville ou référence', 'Client, ville, référence ou numéro de série']
    try {
      renderPage('/chantiers', { user: { id: 1 }, role: 'normal', role_nom: 'Rôle', permissions }, { plein: true, emplacementRecherche: emplacement })
      await screen.findByText('Usine Toit')
      const champ = within(emplacement).getByRole('searchbox')
      const taper = (value) => fireEvent.change(champ, { target: { value } })
      expect(champ).toHaveAttribute('placeholder', permissions.includes('installation_voir') ? long : court)
      taper('SN-ATLAS-0001')
      if (ignoree) {
        await waitFor(() => expect(mocks.getInstallations).toHaveBeenCalledWith(expect.objectContaining({ serie: 'SN-ATLAS-0001' })))
        await waitFor(() => expect(champ).toHaveAttribute('placeholder', court))
        expect(await screen.findByText(/ne correspond à ces filtres/)).toBeInTheDocument()
        expect(screen.queryByText(/numéro de série/)).toBeNull()
        expect(screen.queryByText('Usine Toit')).toBeNull()
        return
      }
      await waitFor(() => expect(repondre).toBeTruthy())
      expect(screen.queryByText(/0 chantier pour|ne correspond/)).toBeNull() // le serveur cherche encore
      expect(screen.getAllByText('Chargement…').length).toBeGreaterThan(0)
      await act(async () => { repondre() })
      expect(await screen.findByText('Usine Toit')).toBeInTheDocument()
      expect(screen.queryByText('Villa Autre')).toBeNull()
      repondre = null
      taper('SN-RIEN-9')
      await waitFor(() => expect(repondre).toBeTruthy())
      await act(async () => { repondre() })
      expect(await screen.findByText(/^0 chantier pour ce numéro de série : « SN-RIEN-9 »/)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Liste' }))
      expect(await screen.findByText(/^0 chantier pour ce numéro de série : « SN-RIEN-9 »/)).toBeInTheDocument()
      taper('PANNE-01')
      expect(await screen.findByText(/^La recherche par numéro de série n’a pas répondu/)).toBeInTheDocument()
      expect(screen.queryByText(/0 chantier pour/)).toBeNull()
    } finally { emplacement.remove() }
  })
})

// ACHT1400 écart 2 — vue « Carte » : seulement quand des positions sont servies.
describe('InstallationsPage · ACHT1400 : vue « Carte »', () => {
  const chantiers = [
    { id: 103, reference: 'CHT-103', client_nom: 'Riad Fassi', statut: 'planifie', retard: { en_retard: true, jours: 2 } },
    { id: 108, reference: 'CHT-108', client_nom: 'Villa Idrissi', statut: 'signe' },
  ]
  const position = (installation_id, client, latitude, longitude, extra) => (
    { installation_id, client, ville: 'Fès', statut: 'planifie', latitude, longitude, ...extra })
  const positions = [
    position(103, 'Riad Fassi', 34.0331, -5.0003, { ville: 'Fès <b>' }),
    position(108, 'Villa Idrissi', 33.6, -7.6, { statut: 'signe' }),
    position(999, 'Hors page', 33.1, -7.1),
    position(107, 'Ferme Aït Lahcen', null, null),
  ]
  const ouvrir = async (servies) => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 2, results: chantiers } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: { positions: servies } })
    renderPage('/chantiers', undefined, { plein: true })
    await screen.findByText('Riad Fassi')
    await act(async () => {})
  }
  const boutonCarte = () => screen.queryByRole('button', { name: 'Carte' })
  const marqueurs = (plan) => within(plan).getAllByRole('button').map((b) => b.textContent)

  it.each([['clé absente', undefined], ['liste vide', []], ['aucune position renseignée', [position(107, 'X', null, null)]]])(
    '%s : pas de bouton « Carte », vue mémorisée repliée sur « Par étape » sans la réécrire', async (_, servies) => {
      localStorage.setItem('taqinor.chantiers.view', 'carte')
      await ouvrir(servies)
      expect(boutonCarte()).toBeNull()
      expect(screen.getByRole('button', { name: 'Par étape' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByTestId('faux-plan')).toBeNull()
      expect(localStorage.getItem('taqinor.chantiers.view')).toBe('carte')
    })

  it('positions servies : un marqueur par position non nulle, la phrase des absents, clic = fiche', async () => {
    await ouvrir(positions)
    fireEvent.click(boutonCarte())
    const plan = await screen.findByTestId('faux-plan')
    expect(boutonCarte()).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem('taqinor.chantiers.view')).toBe('carte')
    expect(plan).toHaveAttribute('data-cadre', 'true')
    expect(marqueurs(plan)).toEqual(['Riad Fassi · à régler', 'Villa Idrissi', 'Hors page'])
    const riad = within(plan).getByText('Riad Fassi · à régler').closest('li')
    expect(riad).toHaveAttribute('data-position', '34.0331,-5.0003')
    expect(riad.getAttribute('data-popup')).toContain('Fès &lt;b&gt;')
    expect(riad.getAttribute('data-popup')).toContain('Planifié')
    expect(riad.getAttribute('data-couleur')).toBe('var(--ch-refus)') // verdict 1 (E13) : retard ⇒ à régler
    expect(within(plan).getByText('Villa Idrissi').closest('li').getAttribute('data-couleur')).toBe(STATUS_COLORS.signe)
    expect(screen.getByText('1 chantier sans position : renseignez la position du site dans la fiche.')).toBeInTheDocument()

    fireEvent.click(within(plan).getByRole('button', { name: 'Hors page' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    const avant = mocks.plan
    fireEvent.click(within(plan).getByRole('button', { name: 'Riad Fassi · à régler' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    // Ouvrir la fiche ne redessine pas la carte (MapView recadre sur toute prop neuve).
    expect(mocks.plan.markers).toBe(avant.markers)
    expect(mocks.plan.onMarkerClick).toBe(avant.onMarkerClick)
  })

  it('un filtre actif restreint les marqueurs aux chantiers affichés ; rien à nommer quand tout est situé', async () => {
    await ouvrir(positions)
    fireEvent.click(boutonCarte())
    await screen.findByTestId('faux-plan')
    fireEvent.click(screen.getByRole('button', { name: 'En retard' }))
    expect(marqueurs(screen.getByTestId('faux-plan'))).toEqual(['Riad Fassi · à régler'])
    expect(screen.queryByText(/sans position/)).toBeNull()
  })
})

// ACHT1400 — retouches : le filtre à pastilles et le badge « Nouveau » suivent les vues.
describe('InstallationsPage · ACHT1400 : filtre et badge partagés par les vues', () => {
  const chantiers = [
    { id: 61, reference: 'CHT-061', client_nom: 'Villa Tard', statut: 'planifie', retard: { en_retard: true, jours: 2 } },
    { id: 62, reference: 'CHT-062', client_nom: 'Villa Neuve', statut: 'signe', technicien_responsable: 1, date_creation: '2026-12-01T09:00:00Z' },
  ]
  const ouvrir = async () => {
    mocks.getInstallations.mockResolvedValue({ data: { count: 2, results: chantiers } })
    mocks.getChantiersSynthese.mockResolvedValue({ data: {
      positions: [61, 62].map((id) => ({ installation_id: id, client: `P${id}`, ville: 'Fès', statut: 'signe', latitude: 34, longitude: -5 })),
    } })
    renderPage('/chantiers', undefined, { plein: true })
    await screen.findByText('Villa Tard')
    await act(async () => {})
  }
  const bouton = (name) => screen.getByRole('button', { name })

  it('« En retard » survit à Par étape → Liste → Carte → Par étape ; « Tous » le retire', async () => {
    await ouvrir()
    fireEvent.click(bouton('En retard'))
    for (const vue of ['Liste', 'Carte', 'Par étape']) {
      fireEvent.click(bouton(vue))
      if (vue === 'Carte') await screen.findByTestId('faux-plan')
      expect(bouton('En retard')).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByText('Villa Neuve')).toBeNull()
    }
    fireEvent.click(bouton('Tous'))
    fireEvent.click(bouton('Liste'))
    expect(bouton('Tous')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Villa Neuve')).toBeInTheDocument()
  })

  it('la liste marque « Nouveau » le chantier qui m\'est assigné depuis ma dernière visite', async () => {
    await ouvrir()
    fireEvent.click(bouton('Liste'))
    expect(within(screen.getByText('Villa Neuve').closest('button')).getByText('Nouveau')).toBeInTheDocument()
    expect(within(screen.getByText('Villa Tard').closest('button')).queryByText('Nouveau')).toBeNull()
  })
})

it('étape refusée : le bandeau dit « Cette étape est bloquée » et les raisons, sans mot de code', () => {
  render(<RaisonsBlocageGate raisons={['Acompte non reçu']} />)
  expect(screen.getByRole('alert')).toHaveTextContent(/^Cette étape est bloquée\s:• Acompte non reçu$/)
  expect(screen.getByRole('alert')).not.toHaveTextContent(/gate/i)
})
