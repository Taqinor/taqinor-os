import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* PACT146 — Générateur de rapports croisés (NTEXT10).

   Les charges utiles reprennent les formes RÉELLES du serveur :
   `RapportDefinitionSerializer` (id/titre/dataset/spec/pivot_spec/partage/
   partage_label/owner_username/created_at/updated_at), le catalogue de
   `core.data_explorer.list_datasets()` ({name,label,fields}) et la réponse de
   l'action `executer` — `{rows}` à plat, `{rows, pivot}` quand la définition
   porte un `pivot_spec`, le pivot ayant exactement la forme rendue par
   `core.pivot.build_pivot` (row_keys/col_keys/cells/row_totals/col_totals/
   grand_total/agg/measure). */

vi.mock('../../api/reportingApi', () => ({
  default: {
    listRapportDefinitions: vi.fn(),
    createRapportDefinition: vi.fn(),
    updateRapportDefinition: vi.fn(),
    deleteRapportDefinition: vi.fn(),
    executerRapportDefinition: vi.fn(),
    exportRapportDefinition: vi.fn(),
  },
}))
vi.mock('../../api/coreApi', () => ({
  default: { datasetsExplorateur: { list: vi.fn() } },
}))
// WIR253 — l'export télécharge un blob réel (URL.createObjectURL/anchor
// click) : on isole le geste DOM comme les autres écrans qui exportent
// (ex. AdministrationPage.test.jsx) plutôt que de l'exercer sous jsdom.
const downloadBlob = vi.fn()
vi.mock('../../api/importApi', () => ({
  downloadBlob: (...a) => downloadBlob(...a),
  filenameFromResponse: (_res, fallback) => fallback,
}))
const toastError = vi.fn()
vi.mock('../../ui', async (orig) => ({
  ...(await orig()),
  toast: { error: (...a) => toastError(...a), success: vi.fn() },
}))

import reportingApi from '../../api/reportingApi'
import coreApi from '../../api/coreApi'
import RapportBuilderPage from './RapportBuilderPage'

const DATASETS = [
  {
    name: 'sav_tickets',
    label: 'Tickets SAV',
    fields: ['statut', 'technicien__username', 'cout_interne', 'date_creation'],
  },
]

const DEFINITIONS = [
  {
    id: 3, titre: 'Tickets par technicien', dataset: 'sav_tickets',
    spec: { select: ['statut', 'technicien__username'] },
    pivot_spec: {
      rows: ['technicien__username'], columns: ['statut'],
      measure: 'cout_interne', agg: 'sum',
    },
    partage: 'societe', partage_label: 'Société', owner_username: 'reda',
    created_at: '2026-08-01T09:00:00Z', updated_at: '2026-08-01T09:00:00Z',
  },
  {
    id: 4, titre: 'Journal des tickets', dataset: 'sav_tickets',
    spec: { select: ['statut', 'date_creation'] }, pivot_spec: {},
    partage: 'prive', partage_label: 'Privé', owner_username: 'reda',
    created_at: '2026-08-02T09:00:00Z', updated_at: '2026-08-02T09:00:00Z',
  },
]

const RESULTAT_PLAT = {
  rows: [
    { statut: 'ouvert', date_creation: '2026-07-02' },
    { statut: 'clos', date_creation: '2026-07-05' },
  ],
}

const RESULTAT_CROISE = {
  rows: [
    { technicien__username: 'sami', statut: 'ouvert', cout_interne: 300 },
    { technicien__username: 'sami', statut: 'clos', cout_interne: 200 },
    { technicien__username: 'youssef', statut: 'ouvert', cout_interne: 150 },
  ],
  pivot: {
    row_keys: [['sami'], ['youssef']],
    col_keys: [['clos'], ['ouvert']],
    cells: {
      sami: { clos: 200, ouvert: 300 },
      youssef: { clos: 0, ouvert: 150 },
    },
    row_totals: { sami: 500, youssef: 150 },
    col_totals: { clos: 200, ouvert: 450 },
    grand_total: 650,
    agg: 'sum',
    measure: 'cout_interne',
  },
}

/** La ligne du tableau qui porte la définition `id`. */
const ligneDe = async (id) => (
  await screen.findByTestId(`rapport-definition-${id}`)).closest('tr')

beforeEach(() => {
  vi.clearAllMocks()
  reportingApi.listRapportDefinitions.mockResolvedValue({ data: DEFINITIONS })
  reportingApi.createRapportDefinition.mockResolvedValue({ data: { id: 5 } })
  reportingApi.updateRapportDefinition.mockResolvedValue({ data: { id: 4 } })
  reportingApi.deleteRapportDefinition.mockResolvedValue({ data: {} })
  reportingApi.exportRapportDefinition.mockResolvedValue({
    data: new Blob(['x']), headers: {},
  })
  coreApi.datasetsExplorateur.list.mockResolvedValue({ data: DATASETS })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('RapportBuilderPage (PACT146)', () => {
  it('crée une définition depuis les champs RÉELLEMENT exposés par le dataset', async () => {
    const user = userEvent.setup()
    render(<RapportBuilderPage />)
    await screen.findByTestId('rapport-builder-creation')

    await user.type(screen.getByLabelText('Titre'), 'Coût par technicien')
    await user.selectOptions(screen.getByLabelText('Jeu de données'), 'sav_tickets')
    // Les champs proposés viennent de la liste blanche du dataset.
    await user.click(screen.getByLabelText('technicien__username'))
    await user.click(screen.getByLabelText('cout_interne'))
    await user.selectOptions(screen.getByLabelText('Lignes'), 'technicien__username')
    await user.selectOptions(screen.getByLabelText('Colonnes'), 'statut')
    await user.selectOptions(screen.getByLabelText('Mesure'), 'cout_interne')
    await user.click(screen.getByRole('button', { name: 'Enregistrer la définition' }))

    expect(reportingApi.createRapportDefinition).toHaveBeenCalledWith({
      titre: 'Coût par technicien',
      dataset: 'sav_tickets',
      spec: { select: ['technicien__username', 'cout_interne'] },
      pivot_spec: {
        rows: ['technicien__username'], columns: ['statut'],
        measure: 'cout_interne', agg: 'sum',
      },
      partage: 'prive',
    })
  })

  it('exécute une définition PLATE et affiche ses lignes', async () => {
    const user = userEvent.setup()
    reportingApi.executerRapportDefinition.mockResolvedValue({ data: RESULTAT_PLAT })
    render(<RapportBuilderPage />)

    const ligne = await ligneDe(4)
    expect(within(ligne).getByText('À plat')).toBeInTheDocument()
    await user.click(within(ligne).getByRole('button', { name: 'Exécuter' }))

    const resultat = await screen.findByTestId('rapport-builder-resultat')
    expect(reportingApi.executerRapportDefinition).toHaveBeenCalledWith(4)
    expect(within(resultat).getByTestId('rapport-builder-plat')).toBeInTheDocument()
    expect(within(resultat).getByText('ouvert')).toBeInTheDocument()
    expect(within(resultat).getByText('2026-07-05')).toBeInTheDocument()
    expect(within(resultat).getByText('2 ligne(s) servie(s) par le serveur.'))
      .toBeInTheDocument()
  })

  it('exécute une définition CROISÉE et affiche le tableau croisé du serveur (totaux compris)', async () => {
    const user = userEvent.setup()
    reportingApi.executerRapportDefinition.mockResolvedValue({ data: RESULTAT_CROISE })
    render(<RapportBuilderPage />)

    const ligne = await ligneDe(3)
    expect(within(ligne).getByText('Croisé')).toBeInTheDocument()
    await user.click(within(ligne).getByRole('button', { name: 'Exécuter' }))

    const croise = await screen.findByTestId('rapport-builder-croise')
    expect(reportingApi.executerRapportDefinition).toHaveBeenCalledWith(3)
    // En-têtes de colonnes = axes servis par le serveur.
    const entetes = within(croise).getAllByRole('columnheader').map((th) => th.textContent)
    expect(entetes).toEqual(['technicien__username', 'clos', 'ouvert', 'Total'])
    // Cellules et totaux affichés TELS QUE calculés par le serveur.
    const rangeeSami = within(croise).getByText('sami').closest('tr')
    expect(within(rangeeSami).getAllByRole('cell').map((td) => td.textContent))
      .toEqual(['sami', '200', '300', '500'])
    expect(within(croise).getByText('650')).toBeInTheDocument()
  })

  it('ne supprime rien si la confirmation est refusée', async () => {
    const user = userEvent.setup()
    const confirmation = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<RapportBuilderPage />)

    const ligne = await ligneDe(4)
    await user.click(within(ligne).getByRole('button', { name: 'Supprimer' }))
    expect(confirmation).toHaveBeenCalledTimes(1)
    expect(reportingApi.deleteRapportDefinition).not.toHaveBeenCalled()
    confirmation.mockRestore()
  })

  it('affiche les libellés français servis par le catalogue, jamais les codes', async () => {
    const user = userEvent.setup()
    coreApi.datasetsExplorateur.list.mockResolvedValue({
      data: [{
        ...DATASETS[0],
        champs: [
          { name: 'statut', label: 'Statut' },
          { name: 'technicien__username', label: 'Technicien' },
          { name: 'cout_interne', label: 'Coût interne' },
          { name: 'date_creation', label: 'Date de création' },
        ],
      }],
    })
    reportingApi.executerRapportDefinition.mockResolvedValue({ data: RESULTAT_PLAT })
    render(<RapportBuilderPage />)

    const ligne = await ligneDe(4)
    expect(within(ligne).getByText('Tickets SAV')).toBeInTheDocument()
    expect(within(ligne).queryByText('sav_tickets')).toBeNull()

    await user.selectOptions(screen.getByLabelText('Jeu de données'), 'sav_tickets')
    expect(screen.getByLabelText('Technicien')).toBeInTheDocument()
    expect(screen.getAllByRole('option', { name: 'Coût interne' })[0]).toHaveValue('cout_interne')
    expect(screen.queryByText('cout_interne')).toBeNull()

    await user.click(within(ligne).getByRole('button', { name: 'Exécuter' }))
    const plat = await screen.findByTestId('rapport-builder-plat')
    expect(within(plat).getAllByRole('columnheader').map((th) => th.textContent))
      .toEqual(['Statut', 'Date de création'])
  })

  it('supprime une définition après confirmation', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<RapportBuilderPage />)

    const ligne = await ligneDe(4)
    await user.click(within(ligne).getByRole('button', { name: 'Supprimer' }))
    expect(reportingApi.deleteRapportDefinition).toHaveBeenCalledWith(4)
  })
})

/* WIR253 — export CSV/XLSX (NTEXT11) et édition d'une définition jamais
   câblés jusqu'ici (`exportRapportDefinition`/`updateRapportDefinition`
   sans appelant). */
describe('RapportBuilderPage — export CSV/XLSX (WIR253)', () => {
  it('télécharge le CSV exporté par le serveur', async () => {
    const user = userEvent.setup()
    render(<RapportBuilderPage />)

    const ligne = await ligneDe(4)
    await user.click(within(ligne).getByRole('button', { name: 'Export CSV' }))

    await vi.waitFor(() => expect(reportingApi.exportRapportDefinition)
      .toHaveBeenCalledWith(4, 'csv'))
    expect(downloadBlob).toHaveBeenCalledWith(
      expect.any(Blob), 'Journaldestickets.csv',
    )
  })

  it('télécharge le XLSX exporté par le serveur', async () => {
    const user = userEvent.setup()
    render(<RapportBuilderPage />)

    const ligne = await ligneDe(3)
    await user.click(within(ligne).getByRole('button', { name: /Exporter Excel/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Données/ }))

    await vi.waitFor(() => expect(reportingApi.exportRapportDefinition)
      .toHaveBeenCalledWith(3, 'xlsx', 'donnees'))
    expect(downloadBlob).toHaveBeenCalledWith(
      expect.any(Blob), 'Ticketspartechnicien.xlsx',
    )
  })

  it('affiche le détail 503 xlsx en toast plutôt que de planter', async () => {
    const user = userEvent.setup()
    reportingApi.exportRapportDefinition.mockRejectedValue({
      response: {
        status: 503,
        data: new Blob([JSON.stringify({
          detail: 'Export xlsx indisponible sur ce serveur : réessayez au format csv.',
        })], { type: 'application/json' }),
      },
    })
    render(<RapportBuilderPage />)

    const ligne = await ligneDe(3)
    await user.click(within(ligne).getByRole('button', { name: /Exporter Excel/ }))
    await user.click(await screen.findByRole('menuitem', { name: /À lire/ }))

    await vi.waitFor(() => expect(toastError).toHaveBeenCalledWith(
      'Export xlsx indisponible sur ce serveur : réessayez au format csv.',
    ))
    expect(downloadBlob).not.toHaveBeenCalled()
  })
})

describe('RapportBuilderPage — édition d’une définition (WIR253)', () => {
  it('pré-remplit le formulaire et soumet un PATCH (jamais un second POST)', async () => {
    const user = userEvent.setup()
    render(<RapportBuilderPage />)

    const ligne = await ligneDe(4)
    await user.click(within(ligne).getByRole('button', { name: 'Modifier' }))

    expect(await screen.findByRole('heading', { name: 'Modifier la définition' }))
      .toBeInTheDocument()
    expect(screen.getByLabelText('Titre')).toHaveValue('Journal des tickets')
    expect(screen.getByLabelText('Jeu de données')).toHaveValue('sav_tickets')

    await user.click(screen.getByRole('button', { name: 'Modifier la définition' }))

    expect(reportingApi.updateRapportDefinition).toHaveBeenCalledWith(4, {
      titre: 'Journal des tickets',
      dataset: 'sav_tickets',
      spec: { select: ['statut', 'date_creation'] },
      pivot_spec: {},
      partage: 'prive',
    })
    expect(reportingApi.createRapportDefinition).not.toHaveBeenCalled()
  })

  it('Annuler quitte le mode édition sans appeler l’API', async () => {
    const user = userEvent.setup()
    render(<RapportBuilderPage />)

    const ligne = await ligneDe(4)
    await user.click(within(ligne).getByRole('button', { name: 'Modifier' }))
    await screen.findByRole('heading', { name: 'Modifier la définition' })

    await user.click(screen.getByRole('button', { name: 'Annuler' }))

    expect(await screen.findByRole('heading', { name: 'Nouvelle définition' }))
      .toBeInTheDocument()
    expect(screen.getByLabelText('Titre')).toHaveValue('')
    expect(reportingApi.updateRapportDefinition).not.toHaveBeenCalled()
  })
})

/* FE-XPLT11 — mesure FORMULE du croisement (`core.pivot` : `formula` évaluée
   PAR CELLULE sur les alias d'`extra_measures`, XPLT11). Le serveur la portait
   déjà ; l'écran ne savait pas l'exprimer. */
describe('RapportBuilderPage — mesure formule (FE-XPLT11)', () => {
  it('enregistre une mesure calculée : formula + extra_measures dans pivot_spec', async () => {
    const user = userEvent.setup()
    render(<RapportBuilderPage />)
    await screen.findByTestId('rapport-builder-creation')

    await user.type(screen.getByLabelText('Titre'), 'Coût moyen par ticket')
    await user.selectOptions(screen.getByLabelText('Jeu de données'), 'sav_tickets')
    await user.selectOptions(screen.getByLabelText('Lignes'), 'technicien__username')
    await user.click(screen.getByRole('button', { name: 'Ajouter un agrégat nommé' }))
    await user.type(screen.getByLabelText("Nom de l'agrégat 1"), 'cout')
    await user.selectOptions(screen.getByLabelText("Champ de l'agrégat 1"), 'cout_interne')
    await user.click(screen.getByRole('button', { name: 'Ajouter un agrégat nommé' }))
    await user.type(screen.getByLabelText("Nom de l'agrégat 2"), 'nb')
    await user.selectOptions(screen.getByLabelText("Champ de l'agrégat 2"), 'statut')
    await user.selectOptions(screen.getByLabelText("Calcul de l'agrégat 2"), 'count')
    await user.type(screen.getByLabelText('Formule (mesure calculée)'), 'cout / nb')
    await user.click(screen.getByRole('button', { name: 'Enregistrer la définition' }))

    expect(reportingApi.createRapportDefinition).toHaveBeenCalledWith({
      titre: 'Coût moyen par ticket',
      dataset: 'sav_tickets',
      spec: { select: [] },
      pivot_spec: {
        rows: ['technicien__username'], columns: [],
        measure: null, agg: 'sum',
        formula: 'cout / nb',
        extra_measures: [
          { alias: 'cout', field: 'cout_interne', agg: 'sum' },
          { alias: 'nb', field: 'statut', agg: 'count' },
        ],
      },
      partage: 'prive',
    })
  })

  it('retire un agrégat nommé avant l’enregistrement', async () => {
    const user = userEvent.setup()
    render(<RapportBuilderPage />)
    await screen.findByTestId('rapport-builder-creation')
    await user.click(screen.getByRole('button', { name: 'Ajouter un agrégat nommé' }))
    expect(screen.getByLabelText("Nom de l'agrégat 1")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Retirer l'agrégat 1" }))
    expect(screen.queryByLabelText("Nom de l'agrégat 1")).not.toBeInTheDocument()
  })

  it('pré-remplit la formule et ses agrégats en modification', async () => {
    const user = userEvent.setup()
    reportingApi.listRapportDefinitions.mockResolvedValue({
      data: [{
        ...DEFINITIONS[0], id: 9,
        pivot_spec: {
          rows: ['technicien__username'], columns: [], measure: null,
          agg: 'sum', formula: 'cout / nb',
          extra_measures: [
            { alias: 'cout', field: 'cout_interne', agg: 'sum' },
            { alias: 'nb', field: 'statut', agg: 'count' },
          ],
        },
      }],
    })
    render(<RapportBuilderPage />)
    const ligne = await ligneDe(9)
    await user.click(within(ligne).getByRole('button', { name: 'Modifier' }))

    expect(screen.getByLabelText('Formule (mesure calculée)')).toHaveValue('cout / nb')
    expect(screen.getByLabelText("Nom de l'agrégat 2")).toHaveValue('nb')
    expect(screen.getByLabelText("Calcul de l'agrégat 2")).toHaveValue('count')
  })
})

describe('RapportBuilderPage — chargement et lecture ratée (S3)', () => {
  it('dit le chargement, puis l’erreur avec « Réessayer », jamais une liste vide', async () => {
    const user = userEvent.setup()
    reportingApi.listRapportDefinitions.mockRejectedValueOnce(new Error('500'))
    render(<RapportBuilderPage />)
    expect(screen.getByRole('status')).toHaveTextContent('Chargement…')

    const reessayer = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.queryByText('Aucune définition enregistrée.')).toBeNull()
    await user.click(reessayer)
    expect(await ligneDe(3)).toHaveTextContent('Tickets par technicien')
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })
})
