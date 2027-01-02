/* Nouveau fichier car : LeadsPage.parcours.test.jsx dépasse 2 000 lignes et aucun
   LeadsPage*.test.jsx voisin (états, panne, droits, serveur lent) ne porte les
   gestes sur les leads : barre en masse, sélection, « Annuler », relecture. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { Provider } from 'react-redux'
import {
  MemoryRouter, NavLink, Outlet, RouterProvider,
} from 'react-router-dom'
import {
  PIPELINE_STAGES, STAGE_LABELS, COLD_STAGE, CONVERSION_STAGE, EMPTY_FILTERS, CANAL_LABELS,
  REFUS_FROID_SIGNE,
} from '../../../features/crm/stages'
import { RAISONS_FROID, RAISONS_PROPOSEES } from '../../../features/crm/raisonsFroid'
import { DUREE_ANNULER_MS } from '../../../features/crm/signesListe/annulerEtape'
import {
  LISTE, lead, LEADS, PERMISSIONS, monter, attendreLead, attendreCarte,
  VUE_LISTE_, barreMasse, coche, colonne, installerCadreLeadsPage,
  menuCarte, servir, ouvrirListeEtCocher, suivreEcouteursClavier,
} from '../../../test/leadsPageHarness'
import { dnd } from '../../../test/dndCapte'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/crmApiVide')).crmApiVide())

import crmApi from '../../../api/crmApi'
import ventesApi from '../../../api/ventesApi'
import BulkActionBar from './BulkActionBar'
import LeadsPage from './LeadsPage'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { ThemeProvider } from '../../../design/ThemeProvider'
import { Toaster } from '../../../ui/Toaster'
import { documentContrat } from '../../../test/fixtures/contractSamples'
import { mockMatchMedia } from '../../../test/matchMedia'
import { installerShimsJsdom } from '../../../test/shimsEcran'
import LeadWorkspace from '../../../features/crm/workspace/LeadWorkspace'

vi.mock('@dnd-kit/core', async (charger) => (await import('../../../test/dndCapte')).dndKitCapte(charger))

installerCadreLeadsPage()

const [PREMIERE] = PIPELINE_STAGES
const recherche = () => screen.getByPlaceholderText('Nom, téléphone, ville…')

// L5F-169 — « Actions » et « Priorité » sont des colonnes au choix : tout montré ici.
beforeEach(() => {
  localStorage.setItem('taqinor.leads.columns.v2.columnPrefs', JSON.stringify({
    order: [], pinned: {}, widths: {}, hidden: {},
  }))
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
    expect(proposees).toEqual(RAISONS_PROPOSEES.map(([, libelle]) => libelle))
    for (const interne of ['Fiche de test', 'Contact Odoo froid archivé', 'Liste froide : deux appels sans réponse']) {
      expect(proposees).not.toContain(interne)
    }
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

  // L5F-308 — le refus du serveur se lit sous la raison, le panneau reste ouvert.
  const REFUS_MASSE = 'Ce lead n\'a encore jamais été contacté : notez d\'abord un premier contact.'
  it.each([
    ['toute la demande refusée (409)', () => crmApi.bulkLeads.mockRejectedValue({
      response: { status: 409, data: { parc_raison: [REFUS_MASSE], detail: REFUS_MASSE } },
    })],
    ['toutes les fiches écartées (200)', () => crmApi.bulkLeads.mockResolvedValue({
      data: { updated: 0, unchanged: 0, skipped: [{ id: 1, nom: 'Alpha', reason: REFUS_MASSE }] },
    })],
    ['toutes les fiches écartées, phrase par champ servie (200)', () => crmApi.bulkLeads.mockResolvedValue({
      data: {
        updated: 0, unchanged: 0, erreurs: { parc_raison: [REFUS_MASSE] },
        skipped: [{ id: 1, nom: 'Alpha', reason: 'autre texte, par fiche', champ: 'parc_raison' }],
      },
    })],
  ])('mise au Froid en masse, %s : le texte du serveur sous la raison, sans bandeau', async (_, refuser) => {
    refuser()
    await ouvrirListeEtCocher('Alpha')
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Étape' }))
    await userEvent.click(within(barreMasse()).getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: STAGE_LABELS[COLD_STAGE] }))
    const raison = () => within(barreMasse()).getByRole('combobox', { name: 'Raison de mise au Froid' })
    await userEvent.click(raison())
    await userEvent.click(await screen.findByRole('option', { name: RAISONS_FROID[0][1] }))
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Appliquer' }))

    await waitFor(() => expect(raison()).toHaveAttribute('aria-invalid', 'true'))
    expect(raison()).toHaveAccessibleDescription(REFUS_MASSE)
    expect(screen.queryAllByText(REFUS_MASSE, { exact: false })).toHaveLength(1)
    // Une autre raison efface le refus.
    await userEvent.click(raison())
    await userEvent.click(await screen.findByRole('option', { name: RAISONS_FROID[1][1] }))
    expect(raison()).not.toHaveAttribute('aria-invalid')
    expect(screen.queryByText(REFUS_MASSE)).toBeNull()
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

  it('la barre de sélection prend la place des filtres, exporte, et « Annuler » les rend', async () => {
    crmApi.exportLeadsXlsx.mockRejectedValue(new Error('hors ligne'))
    const vues = () => screen.queryByRole('radiogroup', { name: 'Changer de vue' })
    await ouvrirListeEtCocher('Alpha', 'Bravo')
    expect(vues()).toBeNull()
    expect(screen.queryByRole('button', { name: /^Autres listes/ })).toBeNull()
    expect(barreMasse()).toHaveTextContent('2 sélectionnés')

    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Exporter Excel' }))
    await waitFor(() => expect(crmApi.exportLeadsXlsx.mock.calls).toEqual([[[1, 2]]]))

    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Annuler' }))
    expect(barreMasse()).toBeNull()
    expect(vues()).not.toBeNull()
    expect(coche('Alpha')).not.toBeChecked()

    await userEvent.click(coche('Alpha'))
    expect(vues()).toBeNull()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(vues()).not.toBeNull()
  })

  it('Échap ferme la barre, et ses écouteurs clavier sont tous retirés', async () => {
    const { actifs, rendre } = suivreEcouteursClavier()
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
      rendre()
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
    expect(radios).toHaveLength(2)
    expect(radios.map((r) => r.textContent.trim())).toEqual(['Liste', 'Par étape'])
    expect(radios[0]).toHaveAttribute('title', 'Liste — la vue la plus dense')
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

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Bravo' })).toBeNull())
    await waitFor(() => expect(barreMasse()).toHaveTextContent('2 sélectionnés'))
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
  const ligne = (nom) => screen.getByRole('link', { name: nom }).closest('tr')
  const rangee = (nom) => screen.queryByRole('link', { name: nom })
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

    expect(screen.getByText(/^1 mis à jour/)).toBeInTheDocument()
    await userEvent.click(annulerDe('Leads archivés.'))
    expect(screen.queryByText(/mis à jour/)).toBeNull()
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
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Saisie express' }))
    const saisie = await screen.findByRole('dialog')
    await userEvent.type(within(saisie).getByRole('textbox', { name: /^Nom/ }), 'Charlie')
    // L5F-182 : un nom et un moyen de contact.
    await userEvent.type(within(saisie).getByRole('textbox', { name: /^E-mail/ }), 'charlie@exemple.ma')
    await userEvent.click(within(saisie).getByRole('button', { name: 'Créer le lead' }))

    // L5F-184 : la fiche s'ouvre (et se lit) ; on la ferme pour revoir la liste.
    const fiche = await screen.findByRole('dialog', { name: /Charlie/ }, { timeout: 10000 })
    await userEvent.click(within(fiche).getByRole('button', { name: 'Fermer' }))
    await attendreLead('Charlie')
    expect(lus()).toContain(9)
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
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /doublons/i }))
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
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /doublons/i }))
    await userEvent.click(await screen.findByRole('button', { name: /Fusionner le groupe/ }))
    await confirmer('Fusionner')
    await waitFor(() => expect(pages()).toBe(avant + 1))
    await userEvent.click(document.querySelector('.dbl-panel .modal-close'))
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
    await userEvent.click(screen.getByRole('link', { name: 'Alpha' }))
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

// L5F-306 — après un déplacement en masse, « Annuler » remet chaque fiche à SON étape d'avant.
describe('LeadsPage — « Annuler » après un déplacement en masse', () => {
  const [E1, E2, E3] = PIPELINE_STAGES
  const ecrits = () => crmApi.updateLead.mock.calls
  const annulerDe = async (message) => userEvent.click(
    within((await screen.findByText(message)).closest('li')).getByRole('button', { name: 'Annuler' }))
  // La file des toasts est globale : chaque cas la vide.
  afterEach(() => { toast.dismiss(); crmApi.updateLead.mockReset(); crmApi.bulkLeads.mockReset() })

  const deplacer = async (etape, leads, sautes = []) => {
    sessionStorage.setItem('taqinor.leads.filters', JSON.stringify(EMPTY_FILTERS))
    servir(...leads)
    crmApi.getLead.mockImplementation(async (id) => ({ data: leads[id - 1] }))
    crmApi.updateLead.mockImplementation(async (id, corps) => ({ data: { ...leads[id - 1], stage: corps.stage } }))
    crmApi.bulkLeads.mockResolvedValue({ data: {
      updated: leads.length - sautes.length, unchanged: 0,
      skipped: sautes.map((id) => ({ id, nom: leads[id - 1].nom, reason: 'étape déjà atteinte' })),
    } })
    await ouvrirListeEtCocher(...leads.map((l) => l.nom))
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Étape' }))
    await userEvent.click(within(barreMasse()).getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: STAGE_LABELS[etape] }))
    if (etape === COLD_STAGE) {
      await userEvent.click(within(barreMasse()).getByRole('combobox', { name: 'Raison de mise au Froid' }))
      await userEvent.click(await screen.findByRole('option', { name: RAISONS_FROID[0][1] }))
    }
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Appliquer' }))
  }

  it.each([['une étape suivante', E3], ['le Froid', COLD_STAGE]])(
    'vers %s : chaque fiche revient à son étape, sans relire la liste ; une fiche écartée n\'est pas touchée',
    async (_, vers) => {
      await deplacer(vers, [
        lead(1, 'Alpha', { stage: E1 }), lead(2, 'Bravo', { stage: E2 }), lead(3, 'Charlie', { stage: E1 }),
      ], [3])
      const lectures = () => crmApi.getLeads.mock.calls.length
      const message = `2 fiches passées à ${STAGE_LABELS[vers]}`
      await screen.findByText(message)
      const avant = lectures()
      expect(screen.getByText(/^2 mis à jour/)).toBeInTheDocument()
      await annulerDe(message)
      expect(screen.queryByText(/mis à jour/)).toBeNull()  // le bilan part avec l'annulation
      await waitFor(() => expect(ecrits()).toEqual([
        [1, { stage: E1, undo: true }], [2, { stage: E2, undo: true }],
      ]))
      expect(lectures()).toBe(avant)
      expect(screen.queryByText(/pas pu être remise/)).toBeNull()
    })

  it('une remise refusée : le message dit combien de fiches n\'ont pas pu être remises', async () => {
    await deplacer(E3, [lead(1, 'Alpha', { stage: E1 }), lead(2, 'Bravo', { stage: E2 })])
    const message = `2 fiches passées à ${STAGE_LABELS[E3]}`
    await screen.findByText(message)
    crmApi.updateLead.mockRejectedValueOnce(new Error('hors ligne'))
    await annulerDe(message)
    expect((await screen.findAllByText('1 fiche sur 2 n\'a pas pu être remise à son étape.')).length).toBeGreaterThan(0)
    expect(ecrits()).toHaveLength(2)
  })

  it('vers le Froid : les fiches signées restent hors de l\'envoi, sans question, et le bilan les compte', async () => {
    await deplacer(COLD_STAGE, [
      lead(1, 'Alpha', { stage: CONVERSION_STAGE }), lead(2, 'Bravo', { stage: E2 }), lead(3, 'Charlie', { stage: CONVERSION_STAGE }),
    ])
    await waitFor(() => expect(crmApi.bulkLeads.mock.calls.map(([c]) => c.ids)).toEqual([[2]]))
    expect(await screen.findByText(/· 2 fiches signées écartées : .*Revenez d'abord sur la signature/)).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await annulerDe(`Passée de ${STAGE_LABELS[E2]} à ${STAGE_LABELS[COLD_STAGE]}`)
    await waitFor(() => expect(ecrits()).toEqual([[2, { stage: E2, undo: true }]]))
  })

  it('vers le Froid, toutes signées : rien ne part, le panneau dit pourquoi et quoi faire', async () => {
    await deplacer(COLD_STAGE, [lead(1, 'Alpha', { stage: CONVERSION_STAGE })])
    expect(await within(barreMasse()).findByText(/1 fiche signée écartée : .*choisissant une autre étape/)).toBeInTheDocument()
    expect(crmApi.bulkLeads).not.toHaveBeenCalled()
  })
})

/* ── WhatsApp en masse : des liens à ouvrir à la main, jamais un envoi ───── */

describe('LeadsPage — WhatsApp en masse', () => {
  it.each([
    ['aucun modèle', { count: 0, results: [], next: null }, /^Aucun modèle de message/],
    ['lecture refusée', null, /ne sont pas encore lus/],
  ])('%s : le panneau le dit au lieu d\'une bande vide', async (_, servis, texte) => {
    crmApi.getMessageTemplates.mockImplementation(async () => {
      if (!servis) throw new Error('hors ligne')
      return { data: servis }
    })
    await ouvrirListeEtCocher('Alpha')
    await userEvent.click(within(barreMasse()).getByRole('button', { name: "Plus d'actions en masse" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'WhatsApp en masse' }))
    expect(within(barreMasse()).getByRole('status')).toHaveTextContent(texte)
    expect(within(barreMasse()).queryByRole('button', { name: 'Préparer les liens' })).toBeNull()
    if (servis) {
      expect(within(barreMasse()).getByRole('link', { name: 'Paramètres › Leads' }))
        .toHaveAttribute('href', '/parametres?onglet=leads')
    }
  })

  const MODELES = [{ id: 3, nom: 'Relance douce' }, { id: 4, nom: 'Premier contact' }]
  const file = () => screen.getByTestId('lp-wa-queue')

  async function preparer(reponse) {
    // Servis page par page : ceux de la page 2 sont proposés aussi.
    crmApi.getMessageTemplates.mockImplementation(async ({ page = 1 } = {}) => ({
      data: {
        count: MODELES.length, results: MODELES.slice(page - 1, page),
        next: page < MODELES.length ? `?page=${page + 1}` : null,
      },
    }))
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

    const lien = within(file()).getByRole('link', { name: 'Alpha (+212 6 00 00 00 01)' })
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

  it('L5F-069 : ouvrir un lien écrit « Discussion ouverte » une fois, avec le modèle choisi ; un échec ne dit rien', async () => {
    crmApi.journaliserDiscussionOuverte.mockRejectedValue(new Error('500'))
    await preparer({
      queue: [
        { lead_id: 1, nom: 'Alpha', phone: '+212600000001', wa_url: 'https://wa.me/212600000001?text=a' },
        { lead_id: 2, nom: 'Bravo', phone: '', wa_url: null },
      ],
      skipped: [],
    })
    expect(crmApi.journaliserDiscussionOuverte).not.toHaveBeenCalled()
    const lien = within(file()).getByRole('link', { name: /^Alpha/ })
    let bloque
    const voir = (e) => { bloque = e.defaultPrevented; e.preventDefault() }
    document.addEventListener('click', voir)
    await userEvent.click(lien)
    // Numéro masqué pour ce compte : pas de lien, rien ne s'ouvre, rien ne s'écrit.
    await userEvent.click(within(file()).getByText(/^Bravo/))
    document.removeEventListener('click', voir)
    expect(bloque).toBe(false)
    expect(crmApi.journaliserDiscussionOuverte.mock.calls).toEqual([[1, 4]])
    expect(screen.queryByText(/échoué|erreur/i)).toBeNull()
    expect(file()).toBeInTheDocument()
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

  it('au téléphone : « Annuler » à côté du compte, export et autres gestes sous « ⋯ »', async () => {
    mockMatchMedia(true)
    const onExport = vi.fn()
    render(<BulkActionBar count={2} canDelete onAction={vi.fn()} onExport={onExport} onClear={vi.fn()} />)
    const barre = screen.getByRole('region', { name: 'Actions en masse' })
    expect(within(barre).getAllByRole('button').map((b) => b.getAttribute('aria-label') || b.textContent.trim()))
      .toEqual(['Annuler', 'Responsable', 'Étape', 'Archiver', 'Plus d\'actions en masse'])
    await userEvent.click(within(barre).getByRole('button', { name: 'Plus d\'actions en masse' }))
    expect((await screen.findAllByRole('menuitem')).map((m) => m.textContent.trim())).toEqual([
      'Exporter Excel', 'Canal', 'Priorité', 'Tag', 'Relance', 'Planifier activité', 'Perdu',
      'WhatsApp en masse', 'Restaurer', 'Supprimer',
    ])
    await userEvent.click(screen.getByRole('menuitem', { name: 'Exporter Excel' }))
    expect(onExport).toHaveBeenCalledTimes(1)
    mockMatchMedia(false)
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
    const rangee = () => screen.getByRole('link', { name: 'Alpha' }).closest('tr')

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

  // L5F-253 : le même message que la liste et la fiche.
  const passee = (de, vers) => `Passée de ${STAGE_LABELS[de]} à ${STAGE_LABELS[vers]}`

  it('dépôt en avant : PATCH nu, puis « Annuler » rend l\'étape antérieure avec `undo`', async () => {
    ecrire()
    await deposer(ETAPE_1, ETAPE_2)
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_2 }]]))
    expect(carteDans(ETAPE_2)).not.toBeNull()

    await annulerDe(passee(ETAPE_1, ETAPE_2))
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

    await annulerDe(passee(ETAPE_1, ETAPE_2))
    await waitFor(() => expect(ecrits()[1]).toEqual([1, { stage: ETAPE_1, undo: true }]))
    expect(carteDans(ETAPE_1)).not.toBeNull()
  })

  it('menu de la carte, en arrière confirmé : « Annuler » la ramène aussi', async () => {
    ecrire()
    await deplacerParMenu(ETAPE_3, ETAPE_2)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ramener' }))
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_2, confirme_recul: true }]]))

    await annulerDe(passee(ETAPE_3, ETAPE_2))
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
    await annulerPuisRelire(passee(ETAPE_1, ETAPE_2), crmApi.updateLead)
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
    await userEvent.click(within(screen.getByRole('link', { name: 'Alpha' }).closest('tr'))
      .getByRole('button', { name: geste }))
    if (!archive) {
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: geste }))
    }
    await annulerPuisRelire(message, crmApi[inverse])
    const rangee = screen.getByRole('link', { name: RELU }).closest('tr')
    expect(await within(rangee).findByRole('button', { name: geste })).toBeInTheDocument()
  })

  // Mettre au Froid : la raison est demandée, puis l'écriture part avec elle.
  const [MOTIF] = RAISONS_FROID[0]
  const donnerLaRaison = async () => {
    const motif = within(await screen.findByRole('dialog'))
    await userEvent.selectOptions(motif.getByRole('combobox'), MOTIF)
    await userEvent.click(motif.getByRole('button', { name: 'Mettre au Froid' }))
  }
  // L5F-164 — « À traiter » cache Froid et Signé : la liste entière ici.
  const toutMontrer = () => sessionStorage.setItem('taqinor.leads.filters', JSON.stringify(EMPTY_FILTERS))

  // L5F-274 — le passage au Froid s'annule, quel que soit le geste.
  describe('après un passage au Froid', () => {
    const PASSEE = `Passée de ${STAGE_LABELS[ETAPE_2]} à ${STAGE_LABELS[COLD_STAGE]}`
    const IMPOSSIBLE = /Annulation impossible/
    const ligne = () => screen.getByRole('link', { name: 'Alpha' }).closest('tr')
    const parLaListe = async () => {
      servir(tenir(lead(1, 'Alpha', { stage: ETAPE_2 })))
      monter({ url: VUE_LISTE_ })
      await attendreLead('Alpha')
      await userEvent.click(within(ligne()).getByRole('button', { name: new RegExp(STAGE_LABELS[ETAPE_2]) }))
      const choix = ligne().querySelector('select.ie-input')
      fireEvent.change(choix, { target: { value: COLD_STAGE } })
      fireEvent.blur(choix)
    }
    const enCarte = (etape) => expect(carteDans(etape)).not.toBeNull()
    const enLigne = (etape) => expect(
      within(ligne()).getByRole('button', { name: new RegExp(STAGE_LABELS[etape]) })).toBeInTheDocument()
    const GESTES = [
      ['le dépôt', () => deposer(ETAPE_2, COLD_STAGE), enCarte],
      ['le menu de la carte', () => deplacerParMenu(ETAPE_2, COLD_STAGE), enCarte],
      ['la cellule de la liste', parLaListe, enLigne],
    ]
    const mettreAuFroid = async (geste, est) => {
      toutMontrer()
      ecrire()
      await geste()
      await donnerLaRaison()
      await waitFor(() => expect(ecrits()).toEqual([[1, { stage: COLD_STAGE, parc_raison: MOTIF }]]))
      await waitFor(() => est(COLD_STAGE))
    }

    // L5F-308 — refusé : le dialogue reste, le texte du serveur sous la raison.
    const REFUS = 'Ce lead n\'a encore jamais été contacté : notez d\'abord un premier contact.'
    it.each(GESTES)('%s : le refus du serveur s\'affiche sous la raison, dialogue ouvert', async (_, geste, est) => {
      toutMontrer()
      crmApi.updateLead.mockRejectedValue({
        response: { status: 409, data: { parc_raison: [REFUS], detail: REFUS } },
      })
      await geste()
      await donnerLaRaison()
      const motif = () => within(screen.getByRole('dialog')).getByRole('combobox')
      await waitFor(() => expect(motif()).toHaveAttribute('aria-invalid', 'true'))
      expect(motif()).toHaveAccessibleDescription(REFUS)
      expect(screen.queryAllByText(REFUS, { exact: false })).toHaveLength(1)
      // Autre raison, acceptée : le dialogue se ferme et le lead passe au Froid.
      ecrire()
      await userEvent.selectOptions(motif(), RAISONS_FROID[1][0])
      expect(motif()).not.toHaveAttribute('aria-invalid')
      await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mettre au Froid' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(ecrits().at(-1)).toEqual([1, { stage: COLD_STAGE, parc_raison: RAISONS_FROID[1][0] }])
      await waitFor(() => est(COLD_STAGE))
    })

    it('dialogue fermé avant la réponse : le refus n\'est pas perdu, il part en message', async () => {
      toutMontrer()
      let refuser
      crmApi.updateLead.mockImplementation(() => new Promise((_, non) => { refuser = non }))
      await deposer(ETAPE_2, COLD_STAGE)
      await donnerLaRaison()
      await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fermer' }))
      expect(screen.queryByRole('dialog')).toBeNull()
      refuser({ response: { status: 409, data: { parc_raison: [REFUS], detail: REFUS } } })
      await waitFor(() => expect(screen.queryAllByText(REFUS)
        .some((el) => el.closest('[data-sonner-toast]'))).toBe(true))
      await waitFor(() => expect(carteDans(ETAPE_2)).not.toBeNull())
    })

    it.each(GESTES)('%s : « Annuler » rend l\'étape d\'avant, sans relire la liste', async (_, geste, est) => {
      await mettreAuFroid(geste, est)
      const lectures = crmApi.getLeads.mock.calls.length
      await annulerDe(PASSEE)
      await waitFor(() => expect(ecrits().slice(1)).toEqual([[1, { stage: ETAPE_2, undo: true }]]))
      await waitFor(() => est(ETAPE_2))
      expect(crmApi.getLeads.mock.calls).toHaveLength(lectures)
      expect(screen.queryByText(IMPOSSIBLE)).toBeNull()
    })

    it.each(GESTES)('%s : annulation refusée, le lead reste au Froid et un message le dit', async (_, geste, est) => {
      await mettreAuFroid(geste, est)
      crmApi.updateLead.mockRejectedValue(new Error('hors ligne'))
      await annulerDe(PASSEE)
      // Le message et son annonce vocale portent le même texte.
      expect((await screen.findAllByText(IMPOSSIBLE)).some((el) => el.closest('[data-sonner-toast]'))).toBe(true)
      await waitFor(() => est(COLD_STAGE))
    })

    it('le délai passé, « Annuler » n\'est plus proposé et le lead reste au Froid', async () => {
      const [, geste, est] = GESTES[0]
      await mettreAuFroid(geste, est)
      expect(await screen.findByText(PASSEE)).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByText(PASSEE)).toBeNull(), { timeout: DUREE_ANNULER_MS + 3000 })
      expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull()
      expect(ecrits()).toHaveLength(1)
      est(COLD_STAGE)
    }, DUREE_ANNULER_MS + 20000)
  })

  // Une fiche signée ne passe pas au Froid : rien ne part ; grisé là où on choisit, dit là où on dépose.
  it('« Signé » déposé sur le Froid : le refus et quoi faire, sans rien envoyer', async () => {
    toutMontrer()
    await deposer(CONVERSION_STAGE, COLD_STAGE)
    expect((await screen.findAllByText(REFUS_FROID_SIGNE)).length).toBeGreaterThan(0)
    expect(ecrits()).toEqual([])
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.queryByLabelText('Raison de mise au Froid')).toBeNull()
    expect(carteDans(CONVERSION_STAGE)).not.toBeNull()
  })

  it('fiche signée dans la liste : « Froid » est grisé et dit pourquoi', async () => {
    toutMontrer()
    servir(lead(1, 'Alpha', { stage: CONVERSION_STAGE }))
    monter({ url: VUE_LISTE_ })
    const ligne = (await attendreLead('Alpha')).closest('tr')
    await userEvent.click(within(ligne).getByRole('button', { name: new RegExp(STAGE_LABELS[CONVERSION_STAGE]) }))
    const froid = within(ligne).getByRole('option', { name: `${STAGE_LABELS[COLD_STAGE]} (pas sur une fiche signée)` })
    expect(froid).toBeDisabled()
    expect(within(ligne).getAllByRole('option').filter((o) => !o.disabled)).toHaveLength(PIPELINE_STAGES.length - 2)
  })

  // Le choix dans la cellule part tout de suite ; au clavier, parcourir n'est pas choisir.
  it('étape choisie dans la cellule : enregistrée sans Entrée ni clic ailleurs, et dite', async () => {
    ecrire()
    monter({ url: '/crm/leads?view=liste' })
    const ligne = (await attendreLead('Alpha')).closest('tr')
    await userEvent.click(within(ligne).getByRole('button', { name: STAGE_LABELS[ETAPE_1] }))
    const choix = within(ligne).getByRole('combobox')
    fireEvent.keyDown(choix, { key: 'ArrowDown' })
    fireEvent.change(choix, { target: { value: ETAPE_2 } })
    expect(ecrits()).toEqual([])
    fireEvent.pointerDown(choix)
    fireEvent.change(choix, { target: { value: ETAPE_3 } })
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_3 }]]))
    expect(await screen.findByText(`Passée de ${STAGE_LABELS[ETAPE_1]} à ${STAGE_LABELS[ETAPE_3]}`)).toBeInTheDocument()
  })

  // La sortie de « Signé » demande avant et n'offre pas « Annuler » après.
  it('la sortie de « Signé » : aucun « Annuler », le lead est relu et la carte suit le serveur', async () => {
    toutMontrer()
    crmApi.updateLead.mockImplementation(async (id, corps) => {
      const reponse = poser({ stage: corps.stage })
      poser({ nom: RELU })
      return reponse
    })
    await deplacerParMenu(CONVERSION_STAGE, ETAPE_2)
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ramener' }))
    const annonce = (await screen.findByText('Étape modifiée.')).closest('li')
    expect(within(annonce).queryByRole('button', { name: 'Annuler' })).toBeNull()
    expect(await screen.findByText(RELU)).toBeInTheDocument()
    expect(carteDans(ETAPE_2)).toHaveTextContent(RELU)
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
