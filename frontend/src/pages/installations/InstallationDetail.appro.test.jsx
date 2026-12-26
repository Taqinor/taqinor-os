import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { render } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import InstallationDetail from './InstallationDetail'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { polyfillResizeObserver } from '../../test/selectNatif'
// PACT13 — la réponse mockée est l'exemple COMMITTÉ côté serveur.
import CONTRAT from '../../../../backend/django_core/apps/installations/contract_samples/chantier_approvisionnement.json'

/* Revue chantier 26/10/2026 — la fiche lit UNE réponse « approvisionnement » :
   carte « Prêt à poser ? » + bannière « Commander le matériel » (Aperçu), onglet
   Matériel & BC, et le bouton
   « Créer les interventions standard » de l'onglet Interventions. */

beforeAll(polyfillResizeObserver)

const mocks = vi.hoisted(() => ({
  getApprovisionnement: vi.fn(),
  creerInterventionsStandard: vi.fn(),
  updateIntervention: vi.fn(),
  updateInstallation: vi.fn(),
  noter: vi.fn(),
}))

vi.mock('../../api/savApi', async () => (await import('../../test/selectNatif')).savApiMock)
vi.mock('../../api/crmApi', async () => (await import('../../test/selectNatif')).crmApiMock)
vi.mock('../../api/ventesApi', async () => (await import('../../test/selectNatif')).ventesApiMock)
vi.mock('./ChantierGateTimeline', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('../../api/installationsApi', async () => ({
  default: {
    ...(await import('../../test/selectNatif')).installationsLecturesVides,
    getApprovisionnement: (...a) => mocks.getApprovisionnement(...a),
    creerInterventionsStandard: (...a) => mocks.creerInterventionsStandard(...a),
    updateIntervention: (...a) => mocks.updateIntervention(...a),
    updateInstallation: (...a) => mocks.updateInstallation(...a),
    noter: (...a) => mocks.noter(...a),
  },
}))
vi.mock('./ChantierChecklist', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('../../features/installations/offline/OfflineSyncIndicator', async () => (await import('../../test/selectNatif')).composantNul)

// L'onglet Matériel monte le picker d'équipements (permissions) : le harnais
// partagé n'a pas de tranche `auth`, on la fournit ici.
const DROITS = ['installation_voir', 'installation_gerer', 'intervention_gerer', 'achats_commander'] // ADRG21
let droits = [...DROITS]
const nouveauStore = () => configureStore({
  reducer: {
    stock: (state = { produits: [{ id: 1, nom: 'Panneau' }] }) => state,
    auth: (state = { permissions: droits, role_nom: 'admin' }) => state,
  },
})
const arbre = (installation, store) => (
  <Provider store={store}>
    <MemoryRouter initialEntries={['/chantiers']}>
      <ThemeProvider>
        <InstallationDetail installation={installation} onClose={() => {}} onSaved={() => {}} />
      </ThemeProvider>
    </MemoryRouter>
  </Provider>
)
const rendre = (installation) => render(arbre(installation, nouveauStore()))

const SERIES = {
  nb_attendus: 12,
  nb_releves: 7,
  lignes: [
    { produit_id: 34, designation: 'Panneau Canadian Solar 710W', attendu: 10, releve: 7 },
    { produit_id: 35, designation: 'Onduleur 10 kW', attendu: 2, releve: 0 },
  ],
}

const CHANTIER = {
  id: 43,
  reference: 'CHT-202610-0043',
  statut: 'signe',
  annule: false,
  client: 12,
  client_nom: 'Client Appro',
  interventions: [],
  bom: [
    { produit_id: 34, designation: 'Panneau Canadian Solar 710W', quantite: 10 },
    { produit_id: 12, designation: 'Câble solaire 6 mm² (au mètre)', quantite: 60 },
  ],
}

beforeEach(() => {
  droits = [...DROITS]
  mocks.getApprovisionnement.mockResolvedValue({ data: CONTRAT.exemple })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('InstallationDetail — approvisionnement', () => {
  it('Aperçu : carte « Prêt à poser ? » et bannière « Commander le matériel » quand il y a des manques', async () => {
    rendre(CHANTIER)
    expect(await screen.findByText('Prêt à poser ?')).toBeTruthy()
    expect(screen.getAllByText('Matériel incomplet').length).toBeGreaterThan(0)
    expect(screen.getByText('Commander le matériel')).toBeTruthy()
    expect(mocks.getApprovisionnement).toHaveBeenCalledWith(43)
  })

  it('sans manque, la bannière ne réclame plus de commander le matériel', async () => {
    mocks.getApprovisionnement.mockResolvedValue({
      data: { ...CONTRAT.exemple, resume: { ...CONTRAT.exemple.resume, nb_manques: 0 } },
    })
    rendre(CHANTIER)
    expect(await screen.findByText('Prêt à poser ?')).toBeTruthy()
    expect(screen.queryByText('Commander le matériel')).toBeNull()
    expect(screen.getByText('Matériel couvert : planifier la pose')).toBeTruthy()
  })

  it('Matériel & BC : charge sans bouton « Calculer » et montre le manque', async () => {
    const user = userEvent.setup()
    rendre(CHANTIER)
    await user.click(await screen.findByRole('tab', { name: /Matériel/ }))
    expect(await screen.findByRole('button', { name: /Commander les manques \(1\)/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Calculer le besoin' })).toBeNull()
  })

  it('Séries : les lignes et le total sont ceux du serveur, pas un compte de l\'écran', async () => {
    const user = userEvent.setup()
    rendre({ ...CHANTIER, series_chantier: SERIES })
    await user.click(await screen.findByRole('tab', { name: /Matériel/ }))
    const bloc = await screen.findByRole('region', { name: 'Nomenclature vs séries capturées' })
    const lignes = within(bloc).getAllByRole('row').slice(1).map((r) => r.textContent)
    expect(lignes).toEqual(['Panneau Canadian Solar 710W107/10', 'Onduleur 10 kW20/2', 'Total127/12'])
    expect(bloc.textContent).not.toContain('Câble solaire')
  })
})

describe('InstallationDetail — rejeu N2 technicien affecté', () => {
  it('peut_modifier faux + route matériel fermée : ni « Mettre à jour », ni « Matériel & BC », jamais l\'anglais brut', async () => {
    mocks.getApprovisionnement.mockRejectedValue({
      response: { status: 404, data: { detail: 'No Installation matches the given query.' } },
    })
    const user = userEvent.setup()
    rendre({ ...CHANTIER, peut_modifier: false })
    const onglet = await screen.findByRole('tab', { name: /Matériel/ })
    await waitFor(() => expect(onglet.textContent).not.toContain('Matériel & BC'))
    expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
    await user.click(onglet)
    expect(screen.queryByRole('button', { name: /Commander les manques/ })).toBeNull()
    expect(document.body.textContent).not.toMatch(/matches the given query/)
  })

  it('peut_modifier faux : les mêmes séries, jamais les crochets ni la prestation', async () => {
    const user = userEvent.setup()
    rendre({
      ...CHANTIER, peut_modifier: false, series_chantier: SERIES,
      bom: [...CHANTIER.bom, { produit_id: 40, designation: 'Crochets de toit', quantite: 24 },
        { produit_id: 41, designation: 'Installation et mise en service', quantite: 1 }],
    })
    await user.click(await screen.findByRole('tab', { name: /Matériel/ }))
    const bloc = await screen.findByRole('region', { name: 'Nomenclature vs séries capturées' })
    expect(bloc.textContent).toContain('7/12')
    expect(bloc.textContent).not.toMatch(/Crochets|mise en service|Câble/)
  })

  it('séries fermées à ce compte : c\'est dit, jamais un zéro', async () => {
    const user = userEvent.setup()
    rendre({ ...CHANTIER, series_chantier: null })
    await user.click(await screen.findByRole('tab', { name: /Matériel/ }))
    expect(await screen.findByText('Les numéros de série ne sont pas ouverts à votre compte.')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Nomenclature vs séries capturées' })).toBeNull()
  })

  it('parc vide : la phrase parle du parc, pas des relevés', async () => {
    const user = userEvent.setup()
    droits.push('equipement_voir')
    rendre({ ...CHANTIER, series_chantier: SERIES })
    await user.click(await screen.findByRole('tab', { name: /Matériel/ }))
    expect(await screen.findByText(/^Parc SAV : aucun équipement pour l’instant\./)).toBeTruthy()
    expect(screen.queryByText(/Aucun équipement enregistré/)).toBeNull()
  })

  it('parc fermé à ce compte : c\'est dit, jamais « aucun »', async () => {
    const user = userEvent.setup()
    rendre({ ...CHANTIER, series_chantier: SERIES })
    await user.click(await screen.findByRole('tab', { name: /Matériel/ }))
    expect(await screen.findByText('Le parc SAV n’est pas ouvert à votre compte.')).toBeTruthy()
    expect(screen.queryByText(/aucun équipement/i)).toBeNull()
  })

  it('peut_modifier vrai : « Mettre à jour » reste proposé', async () => {
    rendre({ ...CHANTIER, peut_modifier: true })
    expect(await screen.findByRole('button', { name: 'Mettre à jour' })).toBeTruthy()
    expect((await screen.findByRole('tab', { name: /Matériel/ })).textContent).toContain('Matériel & BC')
  })
})

describe('InstallationDetail — rejeu C1 date de pose', () => {
  it('« Pose prévue le » montre la date de l\'intervention de pose, en lecture, quand elles divergent', async () => {
    rendre({ ...CHANTIER, date_pose_prevue: '2026-12-26', equipe_pose: { equipe_nom: null, date_debut: '2026-12-19', date_fin: null, par_intervention: true } })
    const champ = await screen.findByLabelText('Pose prévue le')
    expect(champ).toHaveValue('2026-12-19')
    expect(champ).toHaveAttribute('readonly')
    expect(screen.getByText(/Date de l'intervention de pose : elle fait foi/)).toBeTruthy()
  })

  it('une date de pose portée par le seul chantier se modifie sur la fiche', async () => {
    rendre({ ...CHANTIER, date_pose_prevue: '2026-12-26', equipe_pose: { equipe_nom: null, date_debut: '2026-12-26', date_fin: null, par_intervention: false } })
    const champ = await screen.findByLabelText('Pose prévue le')
    expect(champ).toHaveValue('2026-12-26')
    expect(champ).not.toHaveAttribute('readonly')
    expect(screen.queryByText(/onglet Interventions/)).toBeNull()
  })

  it('sans intervention de pose, le champ reste saisissable', async () => {
    rendre({ ...CHANTIER, date_pose_prevue: '2026-12-26', equipe_pose: null })
    const champ = await screen.findByLabelText('Pose prévue le')
    expect(champ).toHaveValue('2026-12-26')
    expect(champ).not.toHaveAttribute('readonly')
  })
})

describe('InstallationDetail — interventions standard', () => {
  it('« Créer les interventions standard » appelle le serveur puis recharge la fiche', async () => {
    mocks.creerInterventionsStandard.mockResolvedValue({ data: { created: [{ id: 1 }, { id: 2 }] } })
    const user = userEvent.setup()
    rendre(CHANTIER)
    await user.click(await screen.findByRole('tab', { name: /Interventions/ }))
    await user.click(await screen.findByRole('button', { name: 'Créer les interventions standard' }))
    await waitFor(() => expect(mocks.creerInterventionsStandard).toHaveBeenCalledWith(43))
    expect(screen.getByRole('button', { name: 'Ouvrir la planification' })).toBeTruthy()
    expect(screen.getByLabelText('Technicien')).toBeTruthy()
  })

  it('« Éditer » envoie la date prévue', async () => {
    mocks.updateIntervention.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    rendre({ ...CHANTIER, interventions: [{ id: 5, type_intervention: 'pose', date_prevue: null }] })
    await user.click(await screen.findByRole('tab', { name: /Interventions/ }))
    await user.click(await screen.findByRole('button', { name: 'Éditer' }))
    fireEvent.change(screen.getByLabelText('Prévue'), { target: { value: '2026-11-15' } })
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(mocks.updateIntervention).toHaveBeenCalledWith(
      5, expect.objectContaining({ date_prevue: '2026-11-15' })))
  })

  it('le bouton est désactivé quand des interventions existent déjà', async () => {
    const user = userEvent.setup()
    rendre({ ...CHANTIER, interventions: [{ id: 5, type_intervention: 'pose', date_prevue: '2026-11-02' }] })
    await user.click(await screen.findByRole('tab', { name: /Interventions/ }))
    const bouton = await screen.findByRole('button', { name: 'Créer les interventions standard' })
    expect(bouton.disabled).toBe(true)
    expect(bouton.getAttribute('title')).toMatch(/déjà des interventions/)
  })
})

// AERR91 — la fiche modale suit le chantier reçu (re-rendu sans `key` par les listes).
describe('InstallationDetail — AERR91 changement de chantier', () => {
  it('re-rendu avec un autre chantier : la fiche suit et « Mettre à jour » écrit sur lui seul', async () => {
    const A = { ...CHANTIER, id: 1, reference: 'CH-001', site_ville: 'Casablanca' }
    const B = { ...CHANTIER, id: 2, reference: 'CH-002', site_ville: 'Rabat' }
    mocks.updateInstallation.mockImplementation((id, data) => Promise.resolve({ data: { ...B, ...data } }))
    const store = nouveauStore()
    const { rerender } = render(arbre(A, store))
    expect(await screen.findByDisplayValue('Casablanca')).toBeTruthy()
    rerender(arbre(B, store))
    expect(await screen.findByDisplayValue('Rabat')).toBeTruthy()
    expect(screen.queryByDisplayValue('Casablanca')).toBeNull()
    expect(screen.getAllByText(/CH-002/).length).toBeGreaterThan(0)
    fireEvent.change(screen.getByDisplayValue('Rabat'), { target: { value: 'Salé' } })
    fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(mocks.updateInstallation).toHaveBeenCalledTimes(1))
    expect(mocks.updateInstallation).toHaveBeenCalledWith(2, { site_ville: 'Salé' }, { suppressErrorToast: true })
  })

  it('AERR171 — date de mise en service de CH-001 absente sur CH-002', async () => {
    const A = { ...CHANTIER, id: 1, reference: 'CH-001' }
    const B = { ...CHANTIER, id: 2, reference: 'CH-002' }
    const store = nouveauStore()
    const { rerender } = render(arbre(A, store))
    await userEvent.setup().click(await screen.findByRole('tab', { name: /Jalons/ }))
    fireEvent.change(await screen.findByLabelText('Date de mise en service'), { target: { value: '2026-11-01' } })
    expect(document.getElementById('mes-date')).toHaveValue('2026-11-01')
    rerender(arbre(B, store))
    await waitFor(() => expect(document.getElementById('mes-date')).toHaveValue(''))
  })

  it('note tapée sur A : champ vide sur B, aucun noter', async () => {
    const A = { ...CHANTIER, id: 1, reference: 'CH-001' }
    const B = { ...CHANTIER, id: 2, reference: 'CH-002' }
    const user = userEvent.setup()
    const store = nouveauStore()
    const { rerender } = render(arbre(A, store))
    await user.click(await screen.findByRole('tab', { name: /Documents & historique/ }))
    fireEvent.change(await screen.findByPlaceholderText('Écrire une note…'),
      { target: { value: 'Câble posé côté nord' } })
    expect(screen.getByDisplayValue('Câble posé côté nord')).toBeTruthy()
    rerender(arbre(B, store))
    await waitFor(() => expect(screen.getByPlaceholderText('Écrire une note…')).toHaveValue(''))
    fireEvent.click(screen.getByRole('button', { name: /Noter/ }))
    expect(mocks.noter).not.toHaveBeenCalled()
  })

  const rendreAvecConfirm = (onClose) => render(
    <Provider store={nouveauStore()}><MemoryRouter><ThemeProvider><ConfirmProvider>
      <InstallationDetail installation={CHANTIER} onClose={onClose} onSaved={() => {}} />
    </ConfirmProvider></ThemeProvider></MemoryRouter></Provider>,
  )
  const fermer = () => screen.getAllByRole('button', { name: 'Fermer' }).find((b) => b.textContent === 'Fermer')
  const saisir = async () => fireEvent.change(await screen.findByLabelText("Horaires d'accès"), { target: { value: '8h-17h' } })

  it('AERR181 — Fermer sans saisie ferme sans demande', async () => {
    const onClose = vi.fn()
    rendreAvecConfirm(onClose)
    await screen.findByLabelText("Horaires d'accès")
    fireEvent.click(fermer())
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('AERR181 — Fermer demande avant de perdre la saisie : Rester garde la valeur', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    rendreAvecConfirm(onClose)
    await saisir()
    await user.click(fermer())
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Rester' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Horaires d'accès")).toHaveValue('8h-17h')
  })

  it('AERR181 — Quitter ferme une seule fois', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    rendreAvecConfirm(onClose)
    await saisir()
    await user.click(fermer())
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Quitter' }))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })
})
