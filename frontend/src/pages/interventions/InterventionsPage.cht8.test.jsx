// CHT8 — Page interventions : deep-link ?id= ouvre directement la fiche de
// l'intervention ciblée (même patron ?id= que InstallationsPage.jsx —
// prérequis des liens de notification CHT9, règle WIR176 : jamais un
// paramètre qu'aucune page ne lit).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import authReducer from '../../features/auth/store/authSlice'
import InterventionsPage from './InterventionsPage'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

const { toastWithUndoSpy, erreur, dnd } = vi.hoisted(() => ({
  toastWithUndoSpy: vi.fn(), erreur: vi.fn(), dnd: { fin: null, cartes: {} },
}))
vi.mock('../../lib/toast', async (importOriginal) => ({
  ...(await importOriginal()),
  toastWithUndo: (...a) => toastWithUndoSpy(...a),
}))

vi.mock('../../api/installationsApi', () => ({
  default: {
    getInterventions: vi.fn(),
    getIntervention: vi.fn(),
    updateIntervention: vi.fn(),
    getInterventionHistorique: vi.fn(),
    noterIntervention: vi.fn(),
  },
}))
// ADRG134 — les rendus sans store gardent la lecture (droit accordé) ; `droits.reel`
// branche le vrai crochet, lu dans le store `auth` du test.
const droits = vi.hoisted(() => ({ reel: false }))
vi.mock('../../hooks/useHasPermission', async (importOriginal) => {
  const orig = await importOriginal()
  return { ...orig, useCanListAssignableUsers: () => (droits.reel ? orig.useCanListAssignableUsers() : true) }
})
vi.mock('../../api/crmApi', () => ({
  default: {
    getAssignableUsers: vi.fn(),
  },
}))

// AERR172 — Radix Select ne s'ouvre pas sous jsdom : <select> natif, à la source (fiche ET items partagés).
vi.mock('../../ui/Select', async (importActual) => (
  (await import('../../test/selectNatif')).avecSelectNatif(await importActual())
))
vi.mock('../../ui', async (importActual) => ({
  ...(await importActual()), toast: Object.assign(vi.fn(), { success: vi.fn(), error: erreur }),
}))
// Le glisser réel ne se joue pas sous jsdom : on garde la fin de geste et l'état de chaque carte.
vi.mock('@dnd-kit/core', async (importOriginal) => {
  const orig = await importOriginal()
  return {
    ...orig,
    DndContext: (props) => { dnd.fin = props.onDragEnd; return <orig.DndContext {...props} /> },
    useDraggable: (o) => { dnd.cartes[o.id] = o; return orig.useDraggable(o) },
  }
})

import installationsApi from '../../api/installationsApi'
import crmApi from '../../api/crmApi'

const ITEMS = [
  {
    id: 101,
    installation_reference: 'CH-101',
    client_nom: 'Client Cent Un',
    type_intervention: 'pose',
    statut: 'a_preparer',
  },
  {
    id: 202,
    installation_reference: 'CH-202',
    client_nom: 'Client Deux Cent Deux',
    type_intervention: 'controle',
    statut: 'prete',
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  droits.reel = false
  // Vue liste (déterministe) plutôt que le kanban @dnd-kit par défaut — sans
  // incidence sur le comportement du lien profond testé ici.
  try { localStorage.setItem('taqinor.interventions.view', 'liste') } catch { /* indisponible */ }
  installationsApi.getInterventions.mockResolvedValue({ data: ITEMS })
  installationsApi.getInterventionHistorique.mockResolvedValue({ data: [] })
  crmApi.getAssignableUsers.mockResolvedValue({ data: [] })
})

describe('InterventionsPage — CHT8 deep-link ?id=', () => {
  it('?id=<pk> ouvre automatiquement la fiche de la bonne intervention', async () => {
    render(
      <MemoryRouter initialEntries={['/interventions?id=202']}>
        <InterventionsPage />
      </MemoryRouter>,
    )

    // La liste charge d'abord (deux interventions).
    // Le nom du client apparaît sur la carte kanban ET dans la fiche ouverte
  // par le deep-link : getAllByText, jamais getByText (strict-mode RTL).
  await waitFor(() => expect(
    screen.getAllByText('Client Deux Cent Deux').length).toBeGreaterThanOrEqual(1))

    // La fiche (Sheet) s'ouvre SANS clic, sur l'intervention #202 désignée par
    // ?id= — jamais sur #101 (première de la liste).
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/CH-202/)).toBeInTheDocument()
    expect(installationsApi.getInterventionHistorique).toHaveBeenCalledWith(202)
  })

  // Rejeu du lot 4 — journée finie, intervention ouverte : plus jamais dite « Sur site ».
  it('une équipe rentrée se lit « Rentrée au dépôt », en liste comme dans la fiche', async () => {
    installationsApi.getInterventions.mockResolvedValue({ data: [
      { ...ITEMS[1], statut: 'sur_site', rentree_au_depot: true }] })
    render(
      <MemoryRouter initialEntries={['/interventions?id=202']}>
        <InterventionsPage />
      </MemoryRouter>,
    )
    const fiche = await screen.findByRole('dialog')
    expect(within(fiche).getByText(/la journée est finie, l'intervention reste ouverte/)).toBeInTheDocument()
    expect(screen.getAllByText('Rentrée au dépôt').length).toBeGreaterThanOrEqual(1)
  })

  it('le tableau ne compte plus une équipe rentrée parmi celles sur site', async () => {
    localStorage.setItem('taqinor.interventions.view', 'kanban')
    installationsApi.getInterventions.mockResolvedValue({ data: [
      { ...ITEMS[1], statut: 'sur_site', rentree_au_depot: true }] })
    render(<MemoryRouter initialEntries={['/interventions']}><InterventionsPage /></MemoryRouter>)
    expect(await screen.findByText('0 · 1 rentrée')).toBeInTheDocument()
    expect(screen.getByText('Rentrée au dépôt')).toBeInTheDocument()
  })

  it("sans ?id=, aucune fiche ne s'ouvre automatiquement", async () => {
    render(
      <MemoryRouter initialEntries={['/interventions']}>
        <InterventionsPage />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByText('Client Cent Un')).toBeInTheDocument())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(installationsApi.getInterventionHistorique).not.toHaveBeenCalled()
  })

  it('?id= introuvable affiche un EmptyState inline (jamais une page blanche)', async () => {
    render(
      <MemoryRouter initialEntries={['/interventions?id=999']}>
        <InterventionsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Intervention introuvable')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(installationsApi.getInterventionHistorique).not.toHaveBeenCalled()
  })
})

// ACHT62 + ACHT65 — faux serveur DRF PAGINÉ (50), lien profond hors liste, filtre ?installation=.
const PAGE_SIZE = 50
const TOUTES_ACHT62 = Array.from({ length: 56 }, (_, i) => ({
  id: i + 1,
  installation_reference: `CH-${String(i + 1).padStart(3, '0')}`,
  client_nom: `Client ${i + 1}`,
  type_intervention: 'pose',
  statut: 'a_preparer',
}))


function serveurPagine() {
  installationsApi.getInterventions.mockImplementation(({ page = 1 } = {}) => {
    const debut = (page - 1) * PAGE_SIZE
    return Promise.resolve({
      data: {
        count: TOUTES_ACHT62.length,
        next: debut + PAGE_SIZE < TOUTES_ACHT62.length ? `?page=${page + 1}` : null,
        results: TOUTES_ACHT62.slice(debut, debut + PAGE_SIZE),
      },
    })
  })
}

describe('InterventionsPage — ACHT62', () => {
  it('affiche les 56 interventions, pas seulement la page 1', async () => {
    serveurPagine()
    render(<MemoryRouter initialEntries={['/interventions']}><InterventionsPage /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText('Client 56')).toBeInTheDocument())
    expect(screen.getByText('Client 1')).toBeInTheDocument()
  })

  it('un lien profond absent de la liste est résolu par getIntervention(id)', async () => {
    installationsApi.getIntervention.mockResolvedValue({
      data: { id: 999, installation_reference: 'CH-999', client_nom: 'Client Hors Liste', type_intervention: 'pose', statut: 'a_preparer' },
    })
    render(<MemoryRouter initialEntries={['/interventions?id=999']}><InterventionsPage /></MemoryRouter>)
    await waitFor(() => expect(installationsApi.getIntervention).toHaveBeenCalledWith('999'))
    await waitFor(() => expect(screen.getAllByText(/Client Hors Liste/).length).toBeGreaterThan(0))
    expect(screen.queryByText('Intervention introuvable')).not.toBeInTheDocument()
  })

  it('getIntervention en 404 : « introuvable »', async () => {
    installationsApi.getIntervention.mockRejectedValue({ response: { status: 404 } })
    render(<MemoryRouter initialEntries={['/interventions?id=999']}><InterventionsPage /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText('Intervention introuvable')).toBeInTheDocument())
  })
})

// ACHT65 — `?installation=<id>` : filtre serveur existant `installation` (faux serveur filtrant).
describe('InterventionsPage — ACHT65 ?installation=', () => {
  it('ne liste que les interventions du chantier demandé', async () => {
    const parChantier = [
      { id: 1, installation: 10, installation_reference: 'CH-010', client_nom: 'Client Dix', type_intervention: 'pose', statut: 'a_preparer' },
      { id: 2, installation: 20, installation_reference: 'CH-020', client_nom: 'Client Vingt', type_intervention: 'pose', statut: 'a_preparer' },
    ]
    installationsApi.getInterventions.mockImplementation(({ installation } = {}) => {
      const rows = parChantier.filter((x) => !installation || String(x.installation) === String(installation))
      return Promise.resolve({ data: { count: rows.length, next: null, results: rows } })
    })
    render(<MemoryRouter initialEntries={['/interventions?installation=10']}><InterventionsPage /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText('Client Dix')).toBeInTheDocument())
    expect(screen.queryByText('Client Vingt')).toBeNull()
    expect(installationsApi.getInterventions).toHaveBeenCalledWith(expect.objectContaining({ installation: '10' }))
  })
})

// AERR29 — kanban : Validée / Terminée exigent une confirmation nommée (le ticket
// SAV lié est résolu, sans retour) ; les autres statuts : appliqué + « Annuler ».
describe('InterventionsPage — AERR29 statut depuis le kanban', () => {
  const INT = { id: 42, reference: 'INT-0042', installation_reference: 'CH-042',
    client_nom: 'Client Quarante', type_intervention: 'pose', statut: 'sur_site', peut_valider: true }
  const rendre = () => render(
    <MemoryRouter initialEntries={['/interventions']}>
      <ConfirmProvider><InterventionsPage /></ConfirmProvider>
    </MemoryRouter>,
  )

  it('dépôt vers Validée : confirmation nommée, Annuler ⇒ aucun PATCH', async () => {
    localStorage.setItem('taqinor.interventions.view', 'kanban')
    installationsApi.getInterventions.mockResolvedValue({ data: [INT] })
    installationsApi.updateIntervention.mockResolvedValue({ data: { ...INT, statut: 'validee' } })
    rendre()
    const select = (await screen.findAllByLabelText('Changer le statut de Client Quarante'))[0]
    fireEvent.change(select, { target: { value: 'validee' } })
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('INT-0042')
    expect(dialog).toHaveTextContent('Validée')
    expect(dialog).toHaveTextContent('le ticket SAV lié sera résolu')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(installationsApi.updateIntervention).not.toHaveBeenCalled()

    fireEvent.change(select, { target: { value: 'validee' } })
    const dialog2 = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(installationsApi.updateIntervention).toHaveBeenCalledWith(
      42, { statut: 'validee' }, { suppressErrorToast: true }))
    expect(toastWithUndoSpy).not.toHaveBeenCalled()
  })

  it('Prête → En route : PATCH immédiat puis « Annuler » qui repasse Prête', async () => {
    localStorage.setItem('taqinor.interventions.view', 'kanban')
    installationsApi.getInterventions.mockResolvedValue({ data: [{ ...INT, statut: 'prete' }] })
    installationsApi.updateIntervention.mockResolvedValue({ data: {} })
    rendre()
    const select = (await screen.findAllByLabelText('Changer le statut de Client Quarante'))[0]
    fireEvent.change(select, { target: { value: 'en_route' } })
    await waitFor(() => expect(installationsApi.updateIntervention).toHaveBeenCalledWith(
      42, { statut: 'en_route' }, { suppressErrorToast: true }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(toastWithUndoSpy).toHaveBeenCalled())
    const opts = toastWithUndoSpy.mock.calls[0][0]
    expect(opts.message).toContain('INT-0042')
    expect(opts.onCommit).toBeUndefined()
    await opts.onUndo()
    expect(installationsApi.updateIntervention).toHaveBeenLastCalledWith(42, { statut: 'prete' })
  })
})

// AERR172 — jumeau d'AERR29 : le sélecteur de statut de la FICHE demande aussi.
describe('InterventionsPage — AERR172 statut depuis la fiche', () => {
  it("AERR172 — fiche : Terminée demande, Annuler n'envoie rien", async () => {
    const INT = { id: 7, reference: 'INT-0007', installation_reference: 'CH-007', client_nom: 'Client Sept',
      titre: 'Dépannage onduleur', type_intervention: 'depannage', statut: 'sur_site' }
    installationsApi.getInterventions.mockResolvedValue({ data: [INT] })
    installationsApi.updateIntervention.mockResolvedValue({ data: { ...INT, statut: 'terminee' } })
    render(<MemoryRouter initialEntries={['/interventions?id=7']}>
      <ConfirmProvider><InterventionsPage /></ConfirmProvider>
    </MemoryRouter>)
    const fiche = await screen.findByRole('dialog')
    fireEvent.change(within(fiche).getByLabelText('Statut'), { target: { value: 'terminee' } })
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('Passer INT-0007 à « Terminée » ?')
    fireEvent.click(within(boite).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(installationsApi.updateIntervention).not.toHaveBeenCalled()
    expect(within(fiche).getByLabelText('Statut')).toHaveValue('sur_site')
  })
})

// AERR34 — une relecture de fond rejetée garde la liste, avec un avis + « Réessayer ».
describe('InterventionsPage — AERR34 relecture rejetée', () => {
  it('liste chargée puis relecture rejetée : lignes visibles + Réessayer', async () => {
    localStorage.setItem('taqinor.interventions.view', 'kanban')
    const trois = ITEMS.concat({ id: 303, installation_reference: 'CH-303', client_nom: 'Client Trois',
      type_intervention: 'pose', statut: 'a_preparer' })
    installationsApi.getInterventions.mockResolvedValueOnce({ data: trois })
      .mockRejectedValue(new Error('réseau'))
    installationsApi.updateIntervention.mockResolvedValue({ data: {} })
    render(<MemoryRouter initialEntries={['/interventions']}><ConfirmProvider><InterventionsPage /></ConfirmProvider></MemoryRouter>)
    const select = (await screen.findAllByLabelText('Changer le statut de Client Trois'))[0]
    fireEvent.change(select, { target: { value: 'prete' } })
    const avis = (await screen.findByText(/Liste pas à jour/)).closest('[role="alert"]')
    expect(avis).not.toBeNull()
    expect(within(avis).getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(screen.getAllByText('Client Trois').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Client Cent Un').length).toBeGreaterThan(0)
    expect(screen.queryByText('Impossible de charger les interventions')).toBeNull()
  })
})

// ADRG134 — `crm/assignable-users/` : responsable ET module crm (useCanListAssignableUsers, ADRG113).
describe('InterventionsPage — ADRG134 utilisateurs assignables', () => {
  const rendreAvec = (auth) => {
    droits.reel = true
    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: { auth: { user: { id: 1 }, isAuthenticated: true, loading: false, ...auth } },
    })
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/interventions']}><InterventionsPage /></MemoryRouter>
      </Provider>,
    )
  }
  it('Technicien : aucune lecture des utilisateurs assignables', async () => {
    rendreAvec({ role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir', 'sav_gerer'] })
    expect((await screen.findAllByText('Client Cent Un')).length).toBeGreaterThan(0)
    expect(crmApi.getAssignableUsers).not.toHaveBeenCalled()
  })
  // Tour 4 (T4-J3) — le menu vide « — Technicien — » disait un champ à remplir ; le nom se lit.
  it('Technicien : son nom en texte, sans menu, sur la carte et dans la fiche', async () => {
    localStorage.setItem('taqinor.interventions.view', 'kanban')
    installationsApi.getInterventions.mockResolvedValue({ data: [{ ...ITEMS[0], technicien: 5, technicien_nom: 'Karim Alaoui' }, ITEMS[1]] })
    rendreAvec({ role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir', 'sav_gerer'] })
    expect(await screen.findByText('Technicien : Karim Alaoui')).toBeInTheDocument()
    expect(screen.getByText('Technicien : à renseigner')).toBeInTheDocument()
    expect(screen.queryByLabelText('Technicien')).toBeNull()
    fireEvent.click(screen.getByText('Client Cent Un'))
    const fiche = await screen.findByRole('dialog')
    expect(within(fiche).getByText('Karim Alaoui')).toBeInTheDocument()
    expect(within(fiche).queryByLabelText('Technicien')).toBeNull()
  })
  it('Commercial responsable : une lecture', async () => {
    rendreAvec({ role: 'responsable', role_nom: 'Commercial responsable', permissions: ['crm_voir', 'crm_modifier', 'installation_voir'] })
    expect((await screen.findAllByText('Client Cent Un')).length).toBeGreaterThan(0)
    expect(crmApi.getAssignableUsers).toHaveBeenCalledTimes(1)
  })
})

// ADRG139 — `installations/interventions/` exige la lecture du module : un Commercial responsable ne l'appelle pas.
describe('InterventionsPage — ADRG139 lecture du module', () => {
  const rendreAvec = (auth) => {
    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: { auth: { user: { id: 1 }, isAuthenticated: true, loading: false, ...auth } },
    })
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/interventions']}><InterventionsPage /></MemoryRouter>
      </Provider>,
    )
  }
  it('Commercial responsable : aucun GET interventions', async () => {
    rendreAvec({ role: 'responsable', role_nom: 'Commercial responsable', permissions: ['crm_voir', 'crm_modifier'] })
    await new Promise((r) => setTimeout(r, 30))
    expect(installationsApi.getInterventions).not.toHaveBeenCalled()
    expect(screen.queryByText(/Impossible de charger les interventions/)).toBeNull()
  })
  it('Technicien responsable : la liste est lue', async () => {
    rendreAvec({ role: 'responsable', role_nom: 'Technicien responsable', permissions: ['installation_voir', 'installation_gerer'] })
    expect((await screen.findAllByText('Client Cent Un')).length).toBeGreaterThan(0)
    expect(installationsApi.getInterventions).toHaveBeenCalled()
  })
})

// ACHT1529 — valider une intervention est réservé au bureau : l'écran n'offre « Validée »
// que si le serveur sert `peut_valider` vrai, et affiche en clair un refus reçu quand même.
describe('InterventionsPage — ACHT1529', () => {
  const REFUS = 'Refus du serveur, dit en clair.'
  const interv = (plus) => ({
    id: 42, installation_reference: 'CH-042', client_nom: 'Client Quarante',
    type_intervention: 'pose', statut: 'sur_site', ...plus,
  })
  // Les droits tels que le serveur les sert : le Technicien n'en a aucun, le bureau les a tous.
  const TECHNICIEN = { peut_valider: false, peut_annuler: false, peut_redater: false, peut_partager_rapport: false }
  const BUREAU = { peut_valider: true, peut_annuler: true, peut_redater: true, peut_partager_rapport: true }

  const rendre = (item, vue = 'kanban') => {
    localStorage.setItem('taqinor.interventions.view', vue)
    installationsApi.getInterventions.mockResolvedValue({ data: [item] })
    render(
      <MemoryRouter initialEntries={[vue === 'liste' ? `/interventions?id=${item.id}` : '/interventions']}>
        <ConfirmProvider><InterventionsPage /></ConfirmProvider>
      </MemoryRouter>,
    )
  }
  const NOM_CARTE = 'Changer le statut de Client Quarante'
  const valeurs = (select) => within(select).getAllByRole('option').map((o) => o.value).filter(Boolean)
  const TERRAIN = ['a_preparer', 'prete', 'en_route', 'sur_site', 'terminee']

  beforeEach(() => {
    dnd.fin = null
    dnd.cartes = {}
    installationsApi.updateIntervention.mockResolvedValue({ data: {} })
    crmApi.getAssignableUsers.mockResolvedValue({ data: [{ id: 5, username: 'karim' }] })
  })

  describe('« Validée » réservée au bureau', () => {
    it.each([
      ['Technicien', TECHNICIEN, TERRAIN],
      ['clé non servie', {}, TERRAIN],
      ['bureau (responsable, Directeur)', BUREAU, [...TERRAIN, 'validee']],
      ['bureau, écriture acceptée', { ...BUREAU, ecritures: { valider: true } }, [...TERRAIN, 'validee']],
      ['bureau, écriture refusée', { ...BUREAU, ecritures: { valider: false } }, TERRAIN],
      ['écriture acceptée sans le droit de valider', { ...TECHNICIEN, ecritures: { valider: true } }, TERRAIN],
    ])('%s : statuts offerts sur la carte et dans la fiche', async (_nom, droits, attendus) => {
      rendre(interv(droits))
      expect(valeurs(await screen.findByLabelText(NOM_CARTE))).toEqual(attendus)
      fireEvent.click(screen.getByText('Client Quarante'))
      const fiche = await screen.findByRole('dialog')
      expect(valeurs(within(fiche).getByLabelText('Statut'))).toEqual(attendus)
      expect(within(fiche).queryByRole('button', { name: /Annuler l.intervention/ })).toBeNull()
    })

    it.each([
      ['Technicien', TECHNICIEN],
      ['bureau, écriture refusée', { ...BUREAU, ecritures: { valider: false } }],
    ])('%s : déposer la carte sur « Validée » est refusé en clair, rien ne part', async (_nom, droits) => {
      const it42 = interv(droits)
      rendre(it42)
      await screen.findByLabelText(NOM_CARTE)
      dnd.fin({ active: { data: { current: { it: it42 } } }, over: { id: 'validee' } })
      await waitFor(() => expect(erreur).toHaveBeenCalledWith('Seul le bureau valide une intervention.'))
      expect(screen.queryByRole('alertdialog')).toBeNull()
      expect(installationsApi.updateIntervention).not.toHaveBeenCalled()
    })

    it('Technicien : son geste de terrain part toujours', async () => {
      rendre(interv({ ...TECHNICIEN, statut: 'prete' }))
      fireEvent.change(await screen.findByLabelText(NOM_CARTE), { target: { value: 'en_route' } })
      await waitFor(() => expect(installationsApi.updateIntervention).toHaveBeenCalledWith(
        42, { statut: 'en_route' }, { suppressErrorToast: true }))
    })

    it('Technicien : une intervention validée se lit, sans sélecteur ni glisser', async () => {
      rendre(interv({ ...TECHNICIEN, statut: 'validee' }))
      fireEvent.click(await screen.findByText('Client Quarante'))
      const fiche = await screen.findByRole('dialog')
      expect(within(fiche).queryByLabelText('Statut')).toBeNull()
      expect(within(fiche).getByText('Validée')).toBeInTheDocument()
      expect(screen.queryByLabelText(NOM_CARTE)).toBeNull()
      expect(dnd.cartes[42].disabled).toBe(true)
    })

    it('bureau : une intervention validée garde son sélecteur', async () => {
      rendre(interv({ ...BUREAU, statut: 'validee' }), 'liste')
      const fiche = await screen.findByRole('dialog')
      expect(within(fiche).getByLabelText('Statut')).toHaveValue('validee')
    })
  })

  describe('gestes que le serveur refusera à ce compte', () => {
    it.each([
      ['refusé', { ecritures: { statut: false } }, false],
      ['accepté', { ecritures: { statut: true } }, true],
      ['clé non servie', {}, true],
    ])('changer le statut, %s : carte, menu et fiche', async (_nom, servi, ouvert) => {
      rendre(interv({ ...BUREAU, ...servi }))
      fireEvent.click(await screen.findByText('Client Quarante'))
      const fiche = await screen.findByRole('dialog')
      expect(dnd.cartes[42].disabled).toBe(!ouvert)
      expect(screen.queryAllByLabelText(NOM_CARTE)).toHaveLength(ouvert ? 1 : 0)
      expect(within(fiche).queryAllByLabelText('Statut')).toHaveLength(ouvert ? 1 : 0)
      expect(within(fiche).getAllByText('Sur site').length).toBeGreaterThan(0)
    })

    it.each([
      ['refusée', { ecritures: { noter: false } }, 0],
      ['acceptée', { ecritures: { noter: true } }, 1],
      ['clé non servie', {}, 1],
    ])('ajouter une note, %s : champ et bouton', async (_nom, servi, nombre) => {
      installationsApi.getInterventionHistorique.mockResolvedValue({ data: [{ id: 1, body: 'Portail bleu' }] })
      rendre(interv({ ...BUREAU, ...servi }), 'liste')
      const fiche = await screen.findByRole('dialog')
      expect(await within(fiche).findByText('Portail bleu')).toBeInTheDocument()
      expect(within(fiche).queryAllByPlaceholderText('Ajouter une note…')).toHaveLength(nombre)
      expect(within(fiche).queryAllByRole('button', { name: 'Ajouter la note' })).toHaveLength(nombre)
    })

    it('note acceptée : elle part, le champ se vide', async () => {
      installationsApi.noterIntervention.mockResolvedValue({ data: {} })
      rendre(interv({ ...BUREAU, ecritures: { noter: true } }), 'liste')
      const fiche = await screen.findByRole('dialog')
      fireEvent.change(within(fiche).getByPlaceholderText('Ajouter une note…'), { target: { value: ' Chien ' } })
      fireEvent.click(within(fiche).getByRole('button', { name: 'Ajouter la note' }))
      await waitFor(() => expect(within(fiche).getByPlaceholderText('Ajouter une note…')).toHaveValue(''))
      expect(installationsApi.noterIntervention).toHaveBeenCalledWith(42, 'Chien')
    })

    it('note commencée : elle reste quand on change d’onglet puis revient', async () => {
      rendre(interv(BUREAU), 'liste')
      const fiche = await screen.findByRole('dialog')
      fireEvent.change(within(fiche).getByPlaceholderText('Ajouter une note…'), { target: { value: 'Chien' } })
      fireEvent.mouseDown(within(fiche).getByRole('tab', { name: 'Signature' }), { button: 0 })
      await waitFor(() => expect(within(fiche).queryByPlaceholderText('Ajouter une note…')).toBeNull())
      fireEvent.mouseDown(within(fiche).getByRole('tab', { name: 'Détail' }), { button: 0 })
      expect(await within(fiche).findByPlaceholderText('Ajouter une note…')).toHaveValue('Chien')
    })

    // La réponse d'une écriture ne porte pas `ecritures` : les droits déjà lus restent.
    it('après un changement de statut, les droits déjà lus sont gardés', async () => {
      rendre(interv({ ...BUREAU, ecritures: { statut: false } }), 'liste')
      const fiche = await screen.findByRole('dialog')
      installationsApi.getInterventions.mockReturnValue(new Promise(() => {}))
      installationsApi.updateIntervention.mockResolvedValue({ data: { id: 42, statut: 'sur_site', technicien: 5 } })
      fireEvent.change(within(fiche).getByLabelText('Technicien'), { target: { value: '5' } })
      await waitFor(() => expect(installationsApi.getInterventions).toHaveBeenCalledTimes(2))
      expect(within(fiche).queryByLabelText('Statut')).toBeNull()
      expect(within(fiche).getByText('Sur site')).toBeInTheDocument()
    })
  })

  describe('refus du serveur affiché en clair', () => {
    beforeEach(() => {
      installationsApi.updateIntervention.mockRejectedValue({ response: { status: 403, data: { detail: REFUS } } })
    })

    it('fiche : la phrase du serveur paraît sous le statut', async () => {
      rendre(interv(TECHNICIEN), 'liste')
      const fiche = await screen.findByRole('dialog')
      fireEvent.change(within(fiche).getByLabelText('Statut'), { target: { value: 'prete' } })
      expect(await within(fiche).findByRole('alert')).toHaveTextContent(REFUS)
    })

    it('carte : la phrase du serveur, pas « Changement de statut impossible »', async () => {
      rendre(interv(TECHNICIEN))
      fireEvent.change(await screen.findByLabelText(NOM_CARTE), { target: { value: 'prete' } })
      await waitFor(() => expect(erreur).toHaveBeenCalledWith(REFUS))
      expect(erreur).toHaveBeenCalledTimes(1)
    })

    it('réaffectation refusée : la phrase du serveur, une seule fois', async () => {
      rendre(interv(TECHNICIEN), 'liste')
      const fiche = await screen.findByRole('dialog')
      fireEvent.change(within(fiche).getByLabelText('Technicien'), { target: { value: '5' } })
      await waitFor(() => expect(erreur).toHaveBeenCalledWith(REFUS))
      expect(erreur).toHaveBeenCalledTimes(1)
    })
  })

  it('historique : le nom du créneau de photo, jamais sa clé ; les noms ne se lisent que s’il en faut', async () => {
    const lignes = ['Photo ajoutée — chantier_nettoye.', 'Photo supprimée — zone_onduleur_avant — motif : floue — par Hamza Chef',
      'Photo supprimée — vieux_creneau — par Hamza Chef', 'Photo ajoutée.', 'Photo ajoutée — Toiture après pose.']
    installationsApi.getPhotos = vi.fn().mockResolvedValue({ data: { groupes: { avant: [
      { cle: 'zone_onduleur_avant', libelle: 'Emplacement onduleur (avant)', photos: [] }] }, autres: [] } })
    installationsApi.getInterventionHistorique.mockResolvedValue({ data: lignes.map((body, id) => ({ id, body, kind: 'note' })) })
    rendre(interv(TECHNICIEN), 'liste')
    expect(await screen.findByText('Photo supprimée — Emplacement onduleur (avant) — motif : floue — par Hamza Chef')).toBeInTheDocument()
    expect(screen.getByText('Photo ajoutée — Chantier nettoyé.')).toBeInTheDocument()
    expect(screen.getByText('Photo supprimée — Vieux creneau — par Hamza Chef')).toBeInTheDocument()
    expect(screen.getByText('Photo ajoutée — Toiture après pose.')).toBeInTheDocument()
    expect(screen.queryByText(/[a-z]+_[a-z]+/)).toBeNull()
    expect(installationsApi.getPhotos).toHaveBeenCalledTimes(1)
  })
})
