/* Nouveau fichier car : aucun test rendu de la page ne couvre ses états (vide,
   chargement, erreur) ni ce qu'une frappe ou un enregistrement coûtent.
   Regardés :
   - LeadsPage.parcours.test.jsx : adresse, session et gestes, pas ces états ;
   - LeadsPage.droits.test.jsx : droits par code seulement ;
   - views/ListView.confirmMaison.test.jsx : la vue liste seule, sans la page.

   Store Redux et page réels ; le réseau est simulé (`crmApi`, et `importApi`
   pour que la fenêtre d'import s'ouvre). Deux espions, qui laissent passer le
   code réel, comptent les rendus d'une carte (`useCallEndedNudge`) et d'une
   ligne (`useConfirmerRecul`) ; un troisième compte ceux de l'enveloppe
   déplaçable (`useDraggable`). */
import { Suspense, createElement, use } from 'react'
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, screen, waitFor, fireEvent, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'

const rendus = vi.hoisted(() => ({ cartes: 0, lignes: 0, enveloppes: 0, isole: false }))

// `isole` coupe la carte du contexte de glisser-déposer, qui redessine tous ses
// abonnés : on voit alors si le parent, lui, redessine une enveloppe inchangée.
vi.mock('@dnd-kit/core', async (charger) => {
  const reel = await charger()
  const inerte = { attributes: {}, listeners: {}, setNodeRef: () => {}, isDragging: false }
  return {
    ...reel,
    useDraggable: (arg) => {
      if (!rendus.isole) return reel.useDraggable(arg)
      rendus.enveloppes += 1
      return inerte
    },
  }
})
// Appelé une fois par rendu du corps d'une carte, derrière son `memo`.
vi.mock('../../../features/crm/CallLogPopover', async (charger) => {
  const reel = await charger()
  return { ...reel, useCallEndedNudge: () => { rendus.cartes += 1; return reel.useCallEndedNudge() } }
})
vi.mock('../../../features/crm/confirmRecul', async (charger) => {
  const reel = await charger()
  return { ...reel, useConfirmerRecul: () => { rendus.lignes += 1; return reel.useConfirmerRecul() } }
})

// Chaque fonction d'API est créée à la première demande et répond une liste vide.
const fauxApi = vi.hoisted(() => () => {
  const fonctions = {}
  return new Proxy(fonctions, {
    get(_, nom) {
      if (nom === 'then') return undefined
      fonctions[nom] ??= vi.fn(async () => ({ data: [] }))
      return fonctions[nom]
    },
  })
})
vi.mock('../../../api/crmApi', () => ({ default: fauxApi() }))
vi.mock('../../../api/importApi', () => ({
  default: fauxApi(), downloadBlob: vi.fn(), filenameFromResponse: vi.fn(),
}))

import { LIST_COLUMNS } from './views/colonnesLeads'
import crmApi from '../../../api/crmApi'
import importApi from '../../../api/importApi'
import LeadsPage from './LeadsPage'
import { lireLeadsAuDemarrage } from './lectureAuDemarrage'
import crm from '../../../features/crm/store/crmSlice'
import { COLD_STAGE, PIPELINE_STAGES, PRIORITE_LABELS, STAGE_LABELS } from '../../../features/crm/stages'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { ThemeProvider } from '../../../design/ThemeProvider'
import { Toaster } from '../../../ui/Toaster'
import { mockMatchMedia } from '../../../test/matchMedia'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { ouvrirGroupe } from '../../../test/ouvrirGroupe'

// Vues `lazy` transformées une fois pour toutes, hors du délai des `findBy`.
await Promise.all([
  import('./views/ListView'), import('./views/ChartsView'), import('./views/CarteView'),
])

const CONTRAT = exempleContrat('crm', 'lead_list')
const [ETAPE_1, ETAPE_2] = PIPELINE_STAGES
const fiche = (id, nom, plus) => ({
  ...CONTRAT.results[0],
  id, nom, prenom: '', societe: '', stage: ETAPE_1, owner: null, owner_nom: '',
  devis: [], tags: [], perdu: false, is_archived: false, stage_since_days: 1,
  priorite: 'normale', gps_lat: null, gps_lng: null, ...plus,
})
const DEUX = [fiche(1, 'Alpha'), fiche(2, 'Bravo')]

let leadsServis
const servir = (liste) => { leadsServis = liste }
// `count` suit la liste servie, sinon la page redemande et double les fiches.
const page = (liste) => ({ data: { ...CONTRAT, count: liste.length, results: liste, next: null } })
const lectures = () => crmApi.getLeads.mock.calls.length
const ECRITS = () => crmApi.updateLead.mock.calls

beforeEach(() => {
  // L5F-169 — « Actions » et « Priorité » sont des colonnes au choix : tout montré ici.
  localStorage.setItem('taqinor.leads.columns.v2.columnPrefs', JSON.stringify({
    order: [], pinned: {}, widths: {}, hidden: {},
  }))
  mockMatchMedia(false)
  servir(DEUX)
  crmApi.getLeads.mockImplementation(async () => page(leadsServis))
  crmApi.updateLead.mockImplementation(async (id, corps) => ({
    data: { ...leadsServis.find((l) => l.id === id), ...corps },
  }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.resetAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  rendus.cartes = 0
  rendus.lignes = 0
  rendus.enveloppes = 0
  rendus.isole = false
  role = 'responsable'
})

let role = 'responsable'
function ouvrir(recherche = '', ecran = <LeadsPage />) {
  const permissions = ['crm_voir', 'crm_creer', 'crm_modifier', 'crm_export', 'crm_reassign']
  const session = { role, permissions, user: { id: 5, username: 'moi' } }
  const enveloppes = [
    [Provider, { store: configureStore({ reducer: { crm, auth: () => session } }) }],
    [ThemeProvider, {}],
    [MemoryRouter, { initialEntries: [`/crm/leads${recherche}`] }],
    [ConfirmProvider, {}],
  ]
  const arbre = enveloppes.reduceRight(
    (dedans, [enveloppe, props]) => createElement(enveloppe, props, dedans),
    <>{ecran}<Toaster /></>,
  )
  return render(arbre)
}

const LONG = { timeout: 10000 }
const voir = (texte) => screen.findByText(texte, {}, LONG)
const champRecherche = () => screen.getByPlaceholderText('Nom, téléphone, ville…')
const rechercheAppliquee = (q) => waitFor(() =>
  expect(JSON.parse(sessionStorage.getItem('taqinor.leads.filters')).q).toBe(q))
const boutons = (nom) => screen.queryAllByRole('button', { name: nom })
// Le bloc d'un état vide : le parent de sa phrase.
const blocVide = async (phrase) => within((await voir(phrase)).parentElement)
const ligne = (nom) => screen.getByRole('link', { name: nom }).closest('tr')
const COACH = 'Créez votre premier lead ou importez votre liste pour démarrer le pipeline.'
const FILTRE_A_ZERO = 'Aucun lead ne correspond à ces filtres.'

describe('LeadsPage — première lecture (L5F-247)', () => {
  it('part au calcul de l’écran, avant son affichage, avec ses paramètres, et ne se refait pas', async () => {
    let montrer
    const attente = new Promise((r) => { montrer = r })
    const Voisin = () => use(attente) // tient l'affichage, comme React après un écran d'attente
    await act(async () => {
      ouvrir('?view=liste&tri=urgence&archived=tous', <Suspense fallback={<p>attente</p>}><LeadsPage /><Voisin /></Suspense>)
    })
    expect(screen.getByText('attente')).toBeInTheDocument()
    expect(crmApi.getLeads.mock.calls.map(([p]) => p))
      .toEqual([{ archived: 'all', ordering: 'urgence', page: 1, page_size: 50 }])
    await act(async () => { montrer(null) })
    await voir('Alpha')
    expect(lectures()).toBe(1)
  })

  it.each([
    ['bureau, adresse nue', false, '', { ordering: 'urgence' }],
    ['téléphone, adresse nue', true, '', { ordering: 'urgence' }],
    ['par étape', false, '?view=kanban', { ordering: 'retard' }],
    ['filtres dans l’adresse', false, '?view=liste&tri=urgence&archived=tous', { archived: 'all', ordering: 'urgence' }],
  ])('part au démarrage, avant l’écran, qui la reprend : %s', async (_, tel, adresse, attendus) => {
    mockMatchMedia(tel)
    lireLeadsAuDemarrage({ pathname: '/crm/leads', search: adresse })
    expect(crmApi.getLeads.mock.calls.map(([p]) => p)).toEqual([{ ...attendus, page: 1, page_size: 50 }])
    ouvrir(adresse)
    await voir('Alpha')
    expect(lectures()).toBe(1)
  })

  it('ne part pas au démarrage d’un autre écran', () => {
    lireLeadsAuDemarrage({ pathname: '/crm/leads/12', search: '' })
    expect(crmApi.getLeads).not.toHaveBeenCalled()
  })
})

describe('LeadsPage — états vides', () => {
  it('kanban sans aucun lead : « + Nouveau lead » ouvre la saisie courte, « Importer » l\'import', async () => {
    servir([])
    ouvrir()
    const vide = await blocVide(COACH)
    expect(screen.getByText(COACH).parentElement.firstElementChild.tagName).toBe('svg')
    expect(vide.queryByRole('button', { name: 'Effacer les filtres' })).toBeNull()

    await userEvent.click(vide.getByRole('button', { name: '+ Nouveau lead' }))
    const creation = await screen.findByRole('dialog', {}, LONG)
    expect(creation).toHaveTextContent('Nouveau lead express')
    await userEvent.click(within(creation).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    expect(document.querySelector('input[type="file"]')).toBeNull()
    await userEvent.click((await blocVide(COACH)).getByRole('button', { name: 'Importer' }))
    expect(document.querySelector('input[type="file"]')).not.toBeNull()
  })

  it('au téléphone : un seul « + Nouveau lead » (le bouton flottant), « Importer » reste', async () => {
    mockMatchMedia(true)
    servir([])
    ouvrir()
    const vide = await blocVide(COACH)
    expect(vide.getByRole('button', { name: 'Importer' })).toBeInTheDocument()
    expect(vide.queryByRole('button', { name: '+ Nouveau lead' })).toBeNull()
    expect(boutons('+ Nouveau lead')).toHaveLength(1)
  })

  it('au téléphone : « N fiches masquées » se lit à côté du premier titre, sans les raisons', async () => {
    mockMatchMedia(true)
    servir([...DEUX, fiche(3, 'Froidin', { stage: COLD_STAGE })])
    ouvrir('?view=liste&vue=a_traiter&tri=urgence')
    await screen.findByRole('button', { name: 'Tout montrer' }, LONG)
    await waitFor(() => expect(document.querySelector('tr.lv-titre')).toContainElement(
      screen.getByRole('button', { name: 'Tout montrer' })), LONG)
    // Archivés pas chargés : le nombre n'est pas exact, il n'est pas écrit.
    expect(screen.getByText('Fiches masquées ·')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tout montrer' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Revenir à ma vue' }, LONG))
    await voir('Fiches masquées ·')
  })

  it.each(['?view=kanban', '?view=liste'])(
    '%s : avant la première page, « Lecture des leads… » et aucune phrase sur le contenu',
    async (recherche) => {
      crmApi.getLeads.mockImplementation(() => new Promise(() => {}))
      const dites = new Set()
      const guetteur = new MutationObserver(() => {
        if (document.body.textContent.includes('Rien parmi les leads déjà lus')) dites.add('vide')
      })
      guetteur.observe(document.body, { childList: true, subtree: true })
      ouvrir(recherche)
      expect(screen.getByText('Lecture des leads…')).toBeInTheDocument()
      // Jusqu'au squelette (1 s) : la phrase n'est passée à aucun moment.
      await waitFor(() => expect(document.querySelector('[class^="lp-skeleton"]')).not.toBeNull(), LONG)
      guetteur.disconnect()
      expect([...dites]).toEqual([])
    })

  it('L5F-188 — au téléphone, aucune ligne « Fiches masquées » avant la première page', async () => {
    mockMatchMedia(true)
    crmApi.getLeads.mockImplementation(() => new Promise(() => {}))
    crmApi.leadCompteurs.mockResolvedValue({ data: {
      total: 4, archives: 1, perdus: 0, opposes: 0, fiches_masquees: 3, par_etape: { [COLD_STAGE]: 1 },
    } })
    ouvrir('?view=liste&vue=a_traiter&tri=urgence')
    await waitFor(() => expect(document.querySelector('[class^="lp-skeleton"]')).not.toBeNull(), LONG)
    expect(screen.queryByText(/fiches masquées/i)).toBeNull()
  })

  it('au téléphone, sans aucun groupe : la mention et « Tout montrer » restent', async () => {
    mockMatchMedia(true)
    servir([fiche(3, 'Froidin', { stage: COLD_STAGE })])
    ouvrir('?view=liste&vue=a_traiter&tri=urgence')
    expect(await screen.findByRole('button', { name: 'Tout montrer' }, LONG)).toBeInTheDocument()
    expect(document.querySelector('tr.lv-titre')).toBeNull()
  })

  // L5F-309 — la maquette ne montre aucun montant dans les filtres au téléphone.
  it('au téléphone : le panneau « Filtres » ne montre aucun montant sans libellé', async () => {
    mockMatchMedia(true)
    servir([fiche(1, 'Alpha', { devis: [{ id: 9, statut: 'envoye', total_ttc: '90000', total_ttc_affiche: '90000' }] })])
    ouvrir()
    await screen.findAllByText('Alpha', {}, LONG)
    await userEvent.click(screen.getByRole('button', { name: /^Filtres/ }))
    await waitFor(() => expect(document.querySelector('.fb-panel')).not.toBeNull())
    expect(document.querySelector('.fb-panel').textContent).not.toMatch(/MAD/)
  })

  it.each([
    ['kanban', FILTRE_A_ZERO],
    ['graphique', 'Aucun résultat pour ces filtres'],
  ])('%s filtré à zéro : « Effacer les filtres » ramène les leads', async (vue, phrase) => {
    ouvrir(`?view=${vue}&q=zzz`)
    const vide = await blocVide(phrase)
    expect(screen.queryByText(COACH)).toBeNull()
    expect(screen.getByText(phrase).parentElement.firstElementChild.tagName).toBe('SPAN')
    await userEvent.click(vide.getByRole('button', { name: 'Effacer les filtres' }))
    await waitFor(() => expect(screen.queryByText(phrase)).toBeNull())
    expect(champRecherche()).toHaveValue('')
  })

  it('graphiques sans aucun lead : le message d\'accueil, pas « Effacer les filtres »', async () => {
    servir([])
    ouvrir('?view=graphique')
    await voir('Aucun lead — créez votre premier lead')
    expect(boutons('Effacer les filtres')).toHaveLength(0)
  })

  it.each(['liste', 'carte'])('%s vide : un état « Aucun lead » titré et expliqué', async (vue) => {
    ouvrir(`?view=${vue}&q=zzz`)
    const vide = await blocVide(FILTRE_A_ZERO)
    expect(vide.getByText('Aucun lead')).toBeInTheDocument()
    expect(screen.queryByText('Aucun lead à afficher avec ces filtres.')).toBeNull()
  })

  it('carte avec des leads sans GPS : le bandeau le dit, pas l\'état vide', async () => {
    ouvrir('?view=carte')
    await voir(/Aucun lead dans cette sélection n'a de coordonnées GPS/)
    expect(screen.queryByText(FILTRE_A_ZERO)).toBeNull()
  })
})

describe('LeadsPage — premier chargement et erreur', () => {
  const avance = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
  const attente = () => screen.queryByText('Lecture des leads…')
  const colonnes = () => [...document.querySelectorAll('.lp-skeleton-col')]
  // FadeSwap garde les deux calques : celui du squelette n'est lu que chargement en cours.
  const squeletteVisible = () => document.querySelector('[class^="lp-skeleton-"]')
    ?.parentElement.getAttribute('aria-hidden') === 'false'

  function enAttente(recherche) {
    vi.useFakeTimers()
    let repondre
    let refuser
    crmApi.getLeads.mockImplementation(() => new Promise((oui, non) => { repondre = oui; refuser = non }))
    ouvrir(recherche)
    return {
      livrer: () => repondre(page(DEUX)),
      echouer: () => refuser(new Error('panne')),
    }
  }

  // L5F-188 — rien sous 1 s : ni tourniquet ni squelette, l'attente est seulement annoncée.
  it('l\'en-tête et les filtres sont là tout de suite ; rien pendant 1 s, puis le squelette seul', async () => {
    const serveur = enAttente('')
    expect(champRecherche()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mes leads' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Autres listes/ })).toBeInTheDocument()
    // L5F-188 : aucun squelette avant 1 s, une seule phrase jusque-là.
    await avance(990)
    expect(attente()).toBeInTheDocument()
    expect(colonnes()).toHaveLength(0)

    await avance(20)
    expect(attente()).toBeNull()
    expect(squeletteVisible()).toBe(true)
    expect(colonnes().map((c) => c.children.length)).toEqual([3, 3, 3, 3])
    expect(document.querySelectorAll('.lp-skeleton-bande')).toHaveLength(2)
    expect(champRecherche().closest('.lp-view-area')).toBeNull()

    await act(async () => { serveur.livrer() })
    await avance(50)
    expect(squeletteVisible()).toBe(false)
    expect(screen.getByText('Alpha')).toBeInTheDocument()
  })

  it('vue liste : le squelette a les colonnes et l\'en-tête de la liste qui arrive', async () => {
    const serveur = enAttente('?view=liste')
    await avance(1100)
    const forme = (table) => ({
      entetes: [...table.tHead.rows[0].cells].map((th) => th.textContent.replace(/[^\p{L} ]/gu, '').trim()),
      largeurs: [...table.querySelectorAll('col')].map((c) => c.style.width),
    })
    const squelette = document.querySelector('.lp-skeleton-liste table')
    const avant = forme(squelette)
    const lignes = [...squelette.tBodies[0].rows]
    expect(lignes).toHaveLength(8)
    expect(new Set(lignes.map((tr) => tr.children.length))).toEqual(new Set([avant.entetes.length]))
    expect(lignes[0].querySelectorAll('.lp-squelette-barre').length).toBeGreaterThan(0)
    expect(document.querySelector('.lp-skeleton-liste :is(a, button, input)')).toBeNull()
    expect(colonnes()).toHaveLength(0)

    await act(async () => { serveur.livrer() })
    await avance(50)
    const liste = [...document.querySelectorAll('.lv-table')].find((t) => !t.closest('.lp-skeleton-liste'))
    expect(forme(liste).largeurs).toEqual(avant.largeurs)
    expect(forme(liste).entetes.filter(Boolean)).toEqual(avant.entetes.filter(Boolean))
  })

  it('au téléphone, le squelette de la liste reste un tableau de lignes qui prend la largeur', async () => {
    mockMatchMedia(true)
    enAttente('?view=liste')
    await avance(1100)
    const lignes = [...document.querySelectorAll('.lp-skeleton-liste tr')]
    expect(lignes).toHaveLength(8)
    // L5F-312 — sans largeur, les barres font 0 px : le cadre reste blanc et muet.
    expect(lignes[0].closest('table')).toHaveClass('w-full')
  })

  it('vue prévision : même squelette en colonnes que le kanban', async () => {
    enAttente('?view=prevision')
    await avance(1100)
    expect(colonnes()).toHaveLength(4)
  })

  it('échec du premier chargement : bloc d\'erreur dans la zone de la vue, la recherche reste, « Réessayer » relit', async () => {
    const serveur = enAttente('')
    await avance(1100)
    await act(async () => { serveur.echouer() })
    expect(screen.getByText(/^Erreur : /)).toBeInTheDocument()
    // L5F-108 : la panne ne retire plus la barre ; seule la zone de la vue porte l'erreur.
    expect(screen.getByPlaceholderText(/^Nom, téléphone/)).toBeInTheDocument()
    expect(document.querySelector('.page-error, .page-loading')).toBeNull()

    const avant = lectures()
    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }))
    await avance(0)
    expect(lectures()).toBe(avant + 1)
    // La relecture ne s'annule pas au démontage : on la termine ici.
    await act(async () => { serveur.livrer() })
  })
})

describe('LeadsPage — une frappe ne redessine pas les cartes', () => {
  it.each([
    ['le corps d\'une carte', false, () => rendus.cartes],
    ['son enveloppe déplaçable', true, () => rendus.enveloppes],
  ])('kanban : la recherche s\'applique sans redessiner %s', async (_, isole, compte) => {
    rendus.isole = isole
    ouvrir()
    await voir('Alpha')
    await new Promise((fini) => setTimeout(fini, 400))
    const avant = compte()
    expect(avant).toBeGreaterThan(0)

    await userEvent.type(champRecherche(), 'a')
    await rechercheAppliquee('a')
    await new Promise((fini) => setTimeout(fini, 400))
    expect(screen.getByText('Bravo')).toBeInTheDocument()
    expect(compte()).toBe(avant)
  })

  it('liste : la recherche s\'applique sans redessiner une seule ligne', async () => {
    ouvrir('?view=liste')
    await screen.findByRole('link', { name: 'Alpha' }, LONG)
    await new Promise((fini) => setTimeout(fini, 400))
    const avant = rendus.lignes
    expect(avant).toBeGreaterThan(0)

    await userEvent.type(champRecherche(), 'a')
    await rechercheAppliquee('a')
    await new Promise((fini) => setTimeout(fini, 400))
    expect(rendus.lignes).toBe(avant)
  })

  it.each([
    ['', async () => {
      await userEvent.click(screen.getByRole('button', { name: /^Actions du lead Alpha/ }))
      await userEvent.click(await screen.findByRole('menuitem', { name: /Marquer perdu/ }))
    }, () => rendus.cartes],
    ['?view=liste', () => userEvent.click(
      within(ligne('Alpha')).getByRole('button', { name: 'Marquer perdu' })), () => rendus.lignes],
  ])('saisir un motif de perte ne redessine ni carte ni ligne (%s)', async (url, ouvrirMotif, compte) => {
    ouvrir(url)
    await voir('Alpha')
    await ouvrirMotif()
    const motif = await screen.findByPlaceholderText('Motif de perte')
    await new Promise((fini) => setTimeout(fini, 400))
    const avant = compte()
    // Un seul mot : sur une carte, la barre d'espace est prise par le glisser-déposer.
    await userEvent.type(motif, 'Concurrent')
    expect(motif).toHaveValue('Concurrent')
    expect(compte()).toBe(avant)
  })
})

describe('LeadsPage — aucune lecture en trop', () => {
  async function liste(leads = DEUX) {
    servir(leads)
    ouvrir('?view=liste')
    await screen.findByRole('link', { name: leads[0].nom }, LONG)
    return lectures()
  }
  // Une case éditable de la ligne : on l'ouvre, on choisit, la sortie enregistre.
  async function choisir(nomLead, caseAffichee, valeur) {
    await userEvent.click(caseAffichee(within(ligne(nomLead))))
    await userEvent.selectOptions(within(ligne(nomLead)).getByRole('combobox'), valeur)
  }
  const annuler = async (message) => userEvent.click(
    within((await screen.findByText(message)).closest('li')).getByRole('button', { name: 'Annuler' }))

  it('édition en place : le PATCH porte le seul champ édité, sans relire la liste', async () => {
    const avant = await liste()
    await choisir('Alpha', (l) => l.getByTitle(PRIORITE_LABELS.normale), 'haute')
    await userEvent.tab()
    await waitFor(() => expect(ECRITS()).toEqual([[1, { priorite: 'haute' }]]))
    expect(lectures()).toBe(avant)
  })

  it('recul d\'étape confirmé puis annulé : `confirme_recul`, puis `undo`, sans relire', async () => {
    const avant = await liste([fiche(1, 'Alpha', { stage: ETAPE_2 })])
    await choisir('Alpha', (l) => l.getByText(STAGE_LABELS[ETAPE_2]), ETAPE_1)
    await userEvent.tab()
    const question = await screen.findByRole('alertdialog')
    await userEvent.click(within(question).getAllByRole('button').at(-1))
    await waitFor(() => expect(ECRITS()).toEqual([[1, { stage: ETAPE_1, confirme_recul: true }]]))

    await annuler(`Passée de ${STAGE_LABELS[ETAPE_2]} à ${STAGE_LABELS[ETAPE_1]}`)
    await waitFor(() => expect(ECRITS()[1]).toEqual([1, { stage: ETAPE_2, undo: true }]))
    expect(lectures()).toBe(avant)
  })

  const AGENTS = [{ id: 9, username: 'collegue' }]
  async function reassigner(hote) {
    await userEvent.click(within(hote).getByTitle('Assigner un responsable'))
    await userEvent.click(await screen.findByRole('button', { name: /collegue/ }))
  }

  it('réassigner depuis la liste : un PATCH, aucune relecture, aucun second message en échec', async () => {
    crmApi.getAssignableUsers.mockResolvedValue({ data: AGENTS })
    const avant = await liste()
    crmApi.updateLead.mockRejectedValue(new Error('refus'))
    const trace = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await reassigner(ligne('Alpha'))
    await waitFor(() => expect(trace).toHaveBeenCalledWith(expect.stringContaining('(reassign)')))
    expect(ECRITS()).toEqual([[1, { owner: 9 }]])
    expect(screen.queryByText(/échoué|impossible|Erreur/i)).toBeNull()
    expect(lectures()).toBe(avant)
    trace.mockRestore()
  })

  it('réassigner depuis une carte : l\'échec remonte au board, qui le dit', async () => {
    crmApi.getAssignableUsers.mockResolvedValue({ data: AGENTS })
    crmApi.updateLead.mockRejectedValue(new Error('refus'))
    ouvrir()
    await voir('Alpha')
    await reassigner(screen.getByText('Alpha').closest('[data-lead-id]'))
    await voir(/échoué/)
    expect(screen.queryByText('Responsable modifié.')).toBeNull()
  })

  it.each([
    ['la liste filtrée', async () => {
      await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
      await userEvent.click(await screen.findByRole('menuitem', { name: /^Exporter/ }))
    }],
    ['la sélection', async () => {
      await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner Alpha' }))
      const barre = screen.getByRole('region', { name: 'Actions en masse' })
      await userEvent.click(within(barre).getByRole('button', { name: /Export/ }))
    }],
  ])('export de %s en échec : le message le dit', async (_, exporter) => {
    crmApi.exportLeadsXlsx.mockRejectedValue(new Error('panne'))
    await liste()
    await exporter()
    await voir('Export indisponible — réessayez.')
    expect(crmApi.exportLeadsXlsx).toHaveBeenCalledTimes(1)
  })

  it('archiver puis restaurer en échec : chacun le dit, sans relire la liste', async () => {
    crmApi.archiverLead.mockRejectedValue(new Error('panne'))
    crmApi.restaurerLead.mockRejectedValue(new Error('panne'))
    const avant = await liste([fiche(1, 'Alpha'), fiche(2, 'Bravo', { is_archived: true })])
    await userEvent.click(within(ligne('Alpha')).getByRole('button', { name: 'Archiver' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Archiver' }))
    await voir('L\'archivage a échoué — réessayez.')
    await userEvent.click(within(ligne('Bravo')).getByRole('button', { name: 'Restaurer' }))
    await voir('La restauration a échoué — réessayez.')
    expect(lectures()).toBe(avant)
  })

  it('supprimer : la liste est relue, et encore après « Annuler » (corbeille)', async () => {
    crmApi.deleteLead.mockResolvedValue({ data: { corbeille_id: 77 } })
    role = 'admin'
    const avant = await liste()
    // « Supprimer » est rangé dans le menu « ⋯ » de la ligne.
    await userEvent.click(within(ligne('Alpha')).getByRole('button', { name: 'Actions du lead' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Supprimer' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(lectures()).toBe(avant + 1))
    await annuler('Lead supprimé.')
    await waitFor(() => expect(crmApi.restaurerCorbeille).toHaveBeenCalledWith(77))
    await waitFor(() => expect(lectures()).toBe(avant + 2))
  })

  // L5F-184 — la fiche du lead créé s'ouvre : lui seul est relu, jamais la liste.
  it('créer un lead ne relit que lui', async () => {
    const avant = await liste()
    crmApi.createLead.mockResolvedValue({ data: fiche(3, 'Charlie') })
    await userEvent.click(screen.getByRole('button', { name: '+ Nouveau lead' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Formulaire complet' }, LONG))
    const creation = await screen.findByRole('dialog', { name: 'Nouveau lead' }, LONG)
    await userEvent.type(within(creation).getByRole('textbox', { name: /^Nom/ }), 'Charlie')
    // L5F-182 — un moyen de contact est exigé à la création.
    await userEvent.type(within(creation).getByRole('textbox', { name: /^Téléphone/ }), '0600000003')
    await userEvent.click(within(creation).getByRole('button', { name: 'Créer le lead' }))
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(3))
    expect(lectures()).toBe(avant)
  })

  it('fusionner des doublons relit la liste : les devis changent de lead', async () => {
    crmApi.getDoublons.mockResolvedValue({
      data: [{
        members: [fiche(1, 'Alpha'), fiche(2, 'Bravo')], reasons: ['telephone'], suggested_survivor_id: 1,
      }],
    })
    const avant = await liste()
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /doublons/i }))
    await userEvent.click(await screen.findByRole('button', { name: /Fusionner le groupe/ }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Fusionner' }))
    await waitFor(() => expect(crmApi.mergeLeads).toHaveBeenCalled())
    await waitFor(() => expect(lectures()).toBe(avant + 1))
    expect(crmApi.getLead).not.toHaveBeenCalled()
  })

  // LB34 (axe label-content-name-mismatch, WCAG 2.5.3) — le nombre AFFICHÉ dans le bouton fait partie de son nom.
  it('le bouton « ⋯ » fermé porte le nombre de groupes de doublons', async () => {
    crmApi.getDoublons.mockResolvedValue({
      data: [{
        members: [fiche(1, 'Alpha'), fiche(2, 'Bravo')], reasons: ['telephone'], suggested_survivor_id: 1,
      }],
    })
    await liste()
    const bouton = screen.getByRole('button', { name: /^Autres actions de la liste/ })
    await waitFor(() => expect(within(bouton).getByText('1')).toBeInTheDocument())
    expect(bouton).toHaveAccessibleName('Autres actions de la liste — groupes de doublons détectés : 1')
  })

  it('importer un fichier relit la liste', async () => {
    importApi.dryRun.mockResolvedValue({
      data: { total_lignes: 1, mapping: { Nom: 'nom' }, non_mappees: [], apercu: [] },
    })
    importApi.commit.mockResolvedValue({ data: { created: 1, skipped: [], errors: [] } })
    const avant = await liste()
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Importer/ }))
    await userEvent.upload(document.querySelector('input[type="file"]'),
      new File(['Nom'], 'leads.csv', { type: 'text/csv' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Importer 1 ligne(s)' }))
    await waitFor(() => expect(lectures()).toBe(avant + 1))
  })

  it('enregistrer une fiche existante met la liste à jour sans la relire', async () => {
    crmApi.getLead.mockResolvedValue({ data: fiche(1, 'Alpha') })
    const avant = await liste()
    await userEvent.click(screen.getByRole('link', { name: 'Alpha' }))
    const ouverte = await screen.findByRole('dialog', {}, LONG)
    await ouvrirGroupe('origine')
    const montant = await within(ouverte).findByRole('textbox', { name: /^Montant estimé/ })
    await userEvent.type(montant, '1000')
    await userEvent.tab()
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalled(), LONG)
    await new Promise((fini) => setTimeout(fini, 400))
    expect(lectures()).toBe(avant)
  })

  it('la liste offre « tout cocher », qui ouvre les actions en masse', async () => {
    await liste()
    await userEvent.click(screen.getByRole('checkbox', { name: /^(Tout sélectionner|Sélectionner tout)/ }))
    expect(screen.getByRole('region', { name: 'Actions en masse' })).toBeInTheDocument()
  })

  it('une carte offre ses gestes : devis auto et relance', async () => {
    servir([fiche(1, 'Alpha', { devis_auto: { pret: true } })])
    ouvrir('?view=kanban')
    await voir('Alpha')
    await userEvent.click(screen.getByRole('button', { name: /^Actions du lead Alpha/ }))
    expect(await screen.findByRole('menuitem', { name: /Devis auto/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Planifier une relance' }))
    expect(await screen.findByRole('dialog', {}, LONG)).toHaveTextContent(/relance/i)
  })
})
