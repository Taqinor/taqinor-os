/* Nouveau fichier car : ce que la page leads DIT quand le serveur est en panne (liste, lien `?lead=`, vues
   enregistrées). Regardés : LeadsPage.parcours.test.jsx (gestes qui réussissent), LeadsPage.droits.test.jsx (droits
   par code), views/*.test.jsx (vues seules, sans la page). `LeadsPage.etats.test.jsx` vit sur une autre branche du
   lot E04 : un fichier du même nom ici donnerait un conflit à la fusion.

   Page, store et `crmApi` comme point unique simulé ; données inventées. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, screen, act, configure, fireEvent, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import crmReducer, { fetchLeads } from '../../../features/crm/store/crmSlice'

vi.mock('../../../api/crmApi', () => {
  const appels = {}
  const vide = () => Promise.resolve({ data: [] })
  return { default: new Proxy(appels, { get: (cible, nom) => (cible[nom] ??= vi.fn(vide)) }) }
})

import crmApi from '../../../api/crmApi'
import LeadsPage from './LeadsPage'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { ThemeProvider } from '../../../design/ThemeProvider'
import { Toaster } from '../../../ui/Toaster'
import { mockMatchMedia } from '../../../test/matchMedia'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { PIPELINE_STAGES } from '../../../features/crm/stages'

configure({ asyncUtilTimeout: 10000 })

const CONTRAT = exempleContrat('crm', 'lead_list')
const UN_LEAD = {
  ...CONTRAT.results[0], id: 1, nom: 'Alpha', prenom: '', societe: '', stage: PIPELINE_STAGES[0],
  owner: null, owner_nom: '',
  devis: [], tags: [], perdu: false, is_archived: false,
}
const HTML_502 = '<html><head><title>502</title></head><body><h1>502 Bad Gateway</h1></body></html>'
const refus = (status, data) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data } })
const listeServie = () => Promise.resolve({ data: { ...CONTRAT, results: [UN_LEAD], next: null } })

const monter = (adresse = '/crm/leads') => {
  const etatAuth = { role: 'responsable', permissions: ['crm_voir', 'crm_creer', 'crm_modifier'], user: { username: 'moi' } }
  const magasin = configureStore({ reducer: { auth: () => etatAuth, crm: crmReducer } })
  const arbre = [MemoryRouter, ThemeProvider, ConfirmProvider].reduceRight(
    (enfant, Enveloppe) => (
      <Enveloppe {...(Enveloppe === MemoryRouter ? { initialEntries: [adresse] } : {})}>{enfant}</Enveloppe>
    ),
    <><LeadsPage /><Toaster /></>,
  )
  render(<Provider store={magasin}>{arbre}</Provider>)
  return magasin
}
const texteEcran = () => document.body.textContent

beforeEach(() => {
  mockMatchMedia(false)
  crmApi.getLeads.mockImplementation(listeServie)
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  sessionStorage.clear()
  localStorage.clear()
})

describe('LeadsPage — le code HTML du serveur ne s\'affiche jamais', () => {
  it('première lecture en 502 avec un corps HTML : une phrase avec le code, aucun « < », « Réessayer »', async () => {
    crmApi.getLeads.mockRejectedValue(refus(502, HTML_502))
    monter()
    expect(await screen.findByText(/Impossible de charger les leads \(code 502\)/)).toBeInTheDocument()
    expect(texteEcran()).not.toContain('<')
    expect(screen.getByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
  })

  it('relecture en 502 : la liste reste, le bandeau dit la phrase, aucun « < »', async () => {
    const magasin = monter()
    await screen.findAllByText('Alpha')
    crmApi.getLeads.mockRejectedValue(refus(502, HTML_502))
    await act(async () => { await magasin.dispatch(fetchLeads()) })
    expect(screen.getByTestId('leads-pas-a-jour')).toHaveTextContent('Impossible de charger les leads (code 502)')
    expect(screen.getAllByText('Alpha').length).toBeGreaterThan(0)
    expect(texteEcran()).not.toContain('<')
  })

  it('score choisi dans le panneau puis relecture en 502 : la liste filtrée reste', async () => {
    const froid = { ...UN_LEAD, id: 2, nom: 'Bravo', score_label: 'Froid' }
    crmApi.getLeads.mockImplementation(async () => ({
      data: { ...CONTRAT, results: [{ ...UN_LEAD, score_label: 'Chaud' }, froid], next: null },
    }))
    const magasin = monter()
    await screen.findAllByText('Alpha')
    fireEvent.click(screen.getByRole('button', { name: /^Filtres/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Plus de filtres' }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Score chaud' }))
    crmApi.getLeads.mockRejectedValue(refus(502, ''))
    await act(async () => { await magasin.dispatch(fetchLeads()) })
    expect(screen.getByTestId('leads-pas-a-jour')).toBeInTheDocument()
    expect(screen.getAllByText('Alpha').length).toBeGreaterThan(0)
    expect(screen.queryByText('Bravo')).toBeNull()
  })

  // Pannes sans page HTML : corps vide ou texte brut d'un relais.
  const PANNES = [
    ['corps vide', 502, ''],
    ['texte brut', 502, 'error code: 502'],
    ['texte brut d\'un relais', 503, 'upstream connect error'],
  ]

  it.each(PANNES)('première lecture, %s (%i) : la phrase avec le code et « Réessayer »', async (_, status, corps) => {
    crmApi.getLeads.mockRejectedValue(refus(status, corps))
    monter()
    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
    expect(texteEcran()).toContain(`Impossible de charger les leads (code ${status}). Réessayez dans un instant.`)
    expect(texteEcran()).not.toMatch(/Aucun lead|error/i)
  })

  it.each(PANNES)('relecture, %s (%i) : la liste reste, le bandeau dit la phrase', async (_, status, corps) => {
    const magasin = monter()
    await screen.findAllByText('Alpha')
    crmApi.getLeads.mockRejectedValue(refus(status, corps))
    await act(async () => { await magasin.dispatch(fetchLeads()) })
    const bandeau = screen.getByTestId('leads-pas-a-jour')
    expect(bandeau).toHaveTextContent(`Impossible de charger les leads (code ${status}). Réessayez dans un instant.`)
    expect(within(bandeau).getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(screen.getAllByText('Alpha').length).toBeGreaterThan(0)
  })
})

describe('LeadsPage — première lecture en échec : la barre du haut reste', () => {
  const recherche = () => screen.queryByPlaceholderText(/^Nom, téléphone/)
  const vues = () => screen.queryByRole('button', { name: /^Autres listes/ })

  it('recherche, sélecteur de vue et « Nouveau lead » restent ; aucun chiffre inventé', async () => {
    crmApi.getLeads.mockRejectedValue(refus(502, HTML_502))
    monter()
    await screen.findByRole('button', { name: /Réessayer/ })
    expect(recherche()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ Nouveau lead' })).toBeInTheDocument()
    // Le nombre de leads n'est pas connu : ni « 0 » dans la rangée, ni message « aucun lead ».
    expect(vues()).toHaveAccessibleName('Autres listes')
    expect(screen.getByRole('button', { name: 'À traiter' })).toHaveTextContent(/^À traiter$/)
    expect(texteEcran()).not.toMatch(/Aucun lead/i)
  })

  it('refus de droit (403) : son message propre, sans barre du haut ni « Réessayer »', async () => {
    crmApi.getLeads.mockRejectedValue(refus(403, { error: { code: 'permission_denied' } }))
    monter()
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument()
    expect(recherche()).toBeNull()
    expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull()
  })
})

describe('LeadsPage — un lien `?lead=` qui ne mène à rien le dit', () => {
  const ouvrirLien = async (status, data) => {
    listeServie([UN_LEAD])
    crmApi.getLead.mockRejectedValue(refus(status, data))
    monter('/crm/leads?lead=42')
    const annonce = await screen.findByTestId('lead-lien-echec')
    // La liste reste à l'écran.
    expect((await screen.findAllByText('Alpha')).length).toBeGreaterThan(0)
    return annonce
  }

  it('404 : lead introuvable', async () => {
    expect(await ouvrirLien(404, { detail: 'Pas trouvé.' }))
      .toHaveTextContent('Ce lead est introuvable : il a peut-être été supprimé.')
  })

  it('403 : pas le droit', async () => {
    expect(await ouvrirLien(403, { error: { code: 'permission_denied' } }))
      .toHaveTextContent('Vous n’avez pas le droit d’ouvrir ce lead.')
  })

  it('502 : panne ; « Fermer » retire le message', async () => {
    const annonce = await ouvrirLien(502, HTML_502)
    expect(annonce).toHaveTextContent('Impossible d’ouvrir ce lead pour le moment')
    expect(texteEcran()).not.toContain('<')
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le message du lien' }))
    expect(screen.queryByTestId('lead-lien-echec')).toBeNull()
  })
})

describe('LeadsPage — une vue enregistrée qui ne se lit ou ne s’écrit pas le dit', () => {
  const VUE = { id: 7, name: 'Mes chauds', filters: {}, view: 'liste' }
  const ouvrirMenu = async () => {
    const declencheur = await screen.findByRole('button', { name: /^Autres listes/ })
    declencheur.focus()
    fireEvent.keyDown(declencheur, { key: 'Enter' })
    return screen.findByRole('menu')
  }
  const deux = [VUE, { id: 8, name: 'En retard', filters: {}, view: 'liste' }]

  beforeEach(() => { listeServie([UN_LEAD]) })

  it('lecture en échec : le menu le dit', async () => {
    crmApi.listSavedViews.mockRejectedValue(refus(502, HTML_502))
    monter()
    await ouvrirMenu()
    expect(await screen.findByTestId('vues-illisibles'))
      .toHaveTextContent('Vos vues enregistrées n’ont pas pu être lues.')
  })

  it('lecture réussie et vide : aucun message d’échec', async () => {
    monter()
    await ouvrirMenu()
    await act(async () => {})
    expect(screen.queryByTestId('vues-illisibles')).toBeNull()
  })

  it('enregistrement en échec : un message, et la vue n’apparaît pas comme enregistrée', async () => {
    crmApi.createSavedView.mockRejectedValue(refus(502, HTML_502))
    monter()
    await ouvrirMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: /Enregistrer la vue actuelle/ }))
    fireEvent.change(await screen.findByRole('textbox', { name: /Nom de la vue/i }), { target: { value: 'Ma vue' } })
    fireEvent.click(screen.getByRole('button', { name: /^(OK|Valider|Confirmer|Enregistrer)$/ }))
    expect(await screen.findByText(/la vue n’est pas enregistrée/)).toBeInTheDocument()
    await ouvrirMenu()
    expect(screen.queryByRole('menuitem', { name: 'Ma vue' })).toBeNull()
  })

  it('suppression en échec : un message, la vue reste la vue active', async () => {
    crmApi.listSavedViews.mockResolvedValue({ data: [VUE] })
    crmApi.deleteSavedView.mockRejectedValue(refus(502, HTML_502))
    monter()
    await ouvrirMenu()
    fireEvent.click(await screen.findByRole('menuitem', { name: /Mes chauds/ }))
    await ouvrirMenu()
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la vue Mes chauds' }))
    expect(await screen.findByText(/La vue « Mes chauds » n’a pas été supprimée/)).toBeInTheDocument()
    expect(document.querySelector('.lvp-name')).toHaveTextContent('Mes chauds')
  })

  it('nouvel ordre en échec : un message', async () => {
    crmApi.listSavedViews.mockResolvedValue({ data: deux })
    crmApi.reorderSavedViews.mockRejectedValue(refus(502, HTML_502))
    monter()
    await ouvrirMenu()
    fireEvent.click(await screen.findByRole('button', { name: 'Descendre la vue Mes chauds' }))
    expect(await screen.findByText('L’ordre des vues n’a pas été enregistré.')).toBeInTheDocument()
  })
})
