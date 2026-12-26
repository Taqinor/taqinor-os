/* ASTK330 — états restants d'« Aujourd'hui », des accueils du téléphone et de « Plus ».
   Déjà couverts ailleurs, non recopiés :
   - Aujourdhui.test.jsx : lecture en panne, droit manquant, premier comptage pas fini, « Rien à faire »,
     section refusée, demande sans rien d'autre ;
   - AccueilTelephone.test.jsx : panne partielle, réessayer, chargement commencé (technicien), chargé, sans chantier,
     demande gardée sans réseau, « Voir les autres » ;
   - module.config.test.jsx : rubriques de « Plus » selon les droits. */
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { Suspense, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), request: vi.fn() } }))
import api from '../../../api/axios'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import CoqueStock from '../coque/CoqueStock'
import config from '../module.config.jsx'
import PlusStock from '../plus/PlusStock'
import Aujourdhui from './Aujourdhui'
import AccueilTelephone from './AccueilTelephone'
import points from '../../../../../backend/django_core/apps/stock/contract_samples/points_a_verifier.json'
import RechercheStock from '../coque/RechercheStock'

const SERVI = echantillon.exemple
const PANNE_COMMANDER = { ...SERVI, a_commander: null, sections_en_erreur: ['a_commander'] }
const COMPTAGE_EN_COURS = { ...SERVI, comptage_initial: { comptes: 12, total: 64, fini: false } }
const PHRASE_GERANT = 'Le gérant voit d\u0027autres rubriques.'

const servir = (aujourdhui) => api.get.mockImplementation((url) => (
  url === '/stock/aujourdhui/' && aujourdhui ? Promise.resolve({ data: aujourdhui }) : Promise.reject(new Error('Network Error'))
))
const magasin = (role = 'admin', permissions = []) => configureStore({
  reducer: { auth: () => ({ role, permissions, user: { id: 3, first_name: 'Omar' } }) },
})
const monter = (ecran, store = magasin()) => render(
  <Provider store={store}><MemoryRouter>{ecran}</MemoryRouter></Provider>)
const plus = (role) => monter(<CoqueStock config={config}><PlusStock /></CoqueStock>, magasin(role))
const laisserLire = () => act(async () => { await Promise.resolve() })

beforeEach(() => { localStorage.clear(); vi.resetAllMocks() })
afterEach(async () => { await act(async () => { window.dispatchEvent(new Event('taqinor:auth-logout')) }) })

describe("Aujourd'hui : une carte ne se charge pas", () => {
  it('« À commander » le dit dans sa carte, sans chiffre, et propose Réessayer ; les autres cartes restent', async () => {
    servir(PANNE_COMMANDER)
    monter(<Aujourdhui />)
    const carte = await screen.findByRole('region', { name: 'À commander' })
    expect(carte).toHaveTextContent("À commander n'a pas pu se charger.")
    expect(carte).not.toHaveTextContent(/\d/)
    expect(screen.getByRole('region', { name: 'À faire, par urgence' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'À vérifier' })).toBeInTheDocument()
    // Un seul message et un seul bouton pour la même panne.
    expect(screen.queryByText("Une partie n'a pas pu être lue.")).toBeNull()
    servir(SERVI)
    fireEvent.click(within(carte).getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('link', { name: /^Relire/ })).toBeInTheDocument()
    expect(screen.queryByText("À commander n'a pas pu se charger.")).toBeNull()
  })

  it('avec une autre section en panne, chacune le dit à sa place, sans bandeau', async () => {
    servir({ ...PANNE_COMMANDER, livraisons: null, sections_en_erreur: ['a_commander', 'livraisons'] })
    monter(<Aujourdhui />)
    expect(await screen.findByText("Les livraisons n'ont pas pu se charger.")).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'À commander' })).toHaveTextContent("n'a pas pu se charger")
    expect(screen.queryByText("Une partie n'a pas pu être lue.")).toBeNull()
  })
})

describe('Accueil du téléphone : magasinier', () => {
  it('rien de prévu : la phrase, les tuiles restent, aucun bouton doré', async () => {
    servir({ ...SERVI, en_retard: [], livraisons: [], a_charger: [], a_rendre: [], comptages: [] })
    const { container } = monter(<AccueilTelephone />)
    expect(await screen.findByText("Rien de prévu aujourd'hui.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Charger/ })).toBeInTheDocument()
    expect(container.querySelector('.st-bouton--or')).toBeNull()
  })

  it('premier comptage pas fini : l’avancement servi et « Continuer le comptage »', async () => {
    servir({ ...COMPTAGE_EN_COURS, comptages: [], droits: { ...SERVI.droits, compter: true } })
    monter(<AccueilTelephone />)
    expect(await screen.findByRole('link', { name: 'Continuer le comptage' })).toBeInTheDocument()
    expect(document.body).toHaveTextContent('12 articles comptés sur 64')
  })
})

describe('Accueil du téléphone : technicien', () => {
  it('une demande refusée se dit, sans raison inventée', async () => {
    const [demande] = SERVI.demandes
    const [chantier] = SERVI.a_charger
    servir({
      ...SERVI, droits: { ...SERVI.droits, gerer_le_magasin: false, commander: false, recevoir: false },
      comptage_initial: null, en_retard: null, livraisons: null, a_commander: null, comptages: null, a_verifier: null,
      a_charger: [chantier],
      demandes: [{ ...demande, installation_id: chantier.installation.id, statut: 'refusee', statut_libelle: 'Refusée' }],
    })
    monter(<AccueilTelephone />)
    expect(await screen.findByText(/refusée par le bureau\./)).toBeInTheDocument()
  })
})

describe('« Plus » : premier comptage', () => {
  it('pas fini : le démarrage guidé porte l’avancement et le bouton « Continuer »', async () => {
    servir(COMPTAGE_EN_COURS)
    plus('admin')
    const groupe = screen.getByRole('region', { name: 'Démarrer et importer' })
    expect(await within(groupe).findByText('12 articles comptés sur 64')).toBeInTheDocument()
    const continuer = within(groupe).getByRole('link', { name: 'Continuer' })
    expect(continuer).toHaveAttribute('href', '/stock/demarrage')
    expect(continuer).toHaveClass('st-bouton--or')
  })

  it('fini : ni chiffre ni bouton', async () => {
    servir(SERVI)
    plus('admin')
    await laisserLire()
    expect(screen.queryByRole('link', { name: 'Continuer' })).toBeNull()
    expect(screen.queryByText(/articles? comptés? sur/)).toBeNull()
  })

  it('lecture en panne : les rubriques restent, aucun zéro', async () => {
    servir(null)
    plus('admin')
    await laisserLire()
    expect(api.get).toHaveBeenCalled()
    expect(screen.getByRole('link', { name: /Démarrage guidé/ })).toHaveTextContent('Reprendre une étape')
    expect(screen.getByTestId('st-plus')).not.toHaveTextContent(/comptés? sur|\b0\b/)
    expect(screen.queryByRole('link', { name: 'Continuer' })).toBeNull()
  })
})

describe('« Plus » : droit manquant', () => {
  it('des rubriques cachées : « Le gérant voit d’autres rubriques. »', async () => {
    servir(SERVI)
    plus('normal')
    await laisserLire()
    expect(screen.queryByRole('region', { name: 'Valeur du stock' })).toBeNull()
    expect(screen.getByText(PHRASE_GERANT)).toBeInTheDocument()
  })

  it('tout est ouvert : la phrase ne se montre pas', async () => {
    servir(SERVI)
    plus('admin')
    await laisserLire()
    expect(screen.queryByText(PHRASE_GERANT)).toBeNull()
  })
})

const POINT = points.exemple.results[0]
const SECTIONS_BUREAU = ['en_retard', 'livraisons', 'a_charger', 'a_rendre', 'a_commander', 'comptages', 'a_verifier', 'demandes', 'comptage_initial']
const enPanne = (noms) => ({ ...SERVI, ...Object.fromEntries(noms.map((n) => [n, null])), sections_en_erreur: noms })
const BANDEAU_TEL = 'Une partie des chiffres manque.'

describe('Chaque section en panne le dit à sa place', () => {
  it('au bureau : une phrase et un Réessayer par section, aucun bandeau, aucun « rien à faire »', async () => {
    servir(enPanne(SECTIONS_BUREAU))
    monter(<Aujourdhui />)
    const gauche = await screen.findByRole('region', { name: 'À faire, par urgence' })
    for (const phrase of ["Les commandes en retard n'ont pas pu se charger.", "Les livraisons n'ont pas pu se charger.",
      "Les chargements n'ont pas pu se charger.", "Les retours de chantier n'ont pas pu se charger."]) {
      expect(gauche).toHaveTextContent(phrase)
    }
    const droite = screen.getByRole('region', { name: 'À vérifier' })
    for (const phrase of ["Les comptages n'ont pas pu se charger.", "Les points à vérifier n'ont pas pu se charger.",
      "Les demandes des équipes n'ont pas pu se charger.", "Le comptage de départ n'a pas pu se charger."]) {
      expect(droite).toHaveTextContent(phrase)
    }
    expect(within(gauche).getAllByRole('button', { name: 'Réessayer' })).toHaveLength(4)
    expect(screen.queryByText("Une partie n'a pas pu être lue.")).toBeNull()
    expect(document.body).not.toHaveTextContent(/Rien à faire|Rien d'urgent|Aucun chargement/)
  })

  it('au bureau : une section que rien ne montre garde le bandeau', async () => {
    servir(enPanne(['sans_chargement']))
    monter(<Aujourdhui />)
    expect(await screen.findByText("Une partie n'a pas pu être lue.")).toBeInTheDocument()
  })

  it('au téléphone, magasinier : dit à sa place, sans bandeau ; sinon le bandeau reste', async () => {
    servir(enPanne(['livraisons', 'comptages']))
    monter(<AccueilTelephone />)
    expect(await screen.findByText("Les livraisons n'ont pas pu se charger.")).toBeInTheDocument()
    expect(screen.getByText("Les comptages n'ont pas pu se charger.")).toBeInTheDocument()
    expect(screen.queryByText(BANDEAU_TEL)).toBeNull()
    servir(enPanne(['a_verifier']))
    fireEvent.click(screen.getAllByRole('button', { name: 'Réessayer' })[0])
    expect(await screen.findByText(BANDEAU_TEL)).toBeInTheDocument()
  })

  it('au téléphone, technicien : les retours en panne se disent sur place', async () => {
    servir({ ...enPanne(['a_rendre']), droits: { ...SERVI.droits, gerer_le_magasin: false }, comptages: null })
    monter(<AccueilTelephone />)
    expect(await screen.findByText("Les retours de chantier n'ont pas pu se charger.")).toBeInTheDocument()
    expect(screen.queryByText(BANDEAU_TEL)).toBeNull()
  })
})

describe('Magasinier : un chargement commencé par un autre', () => {
  const commencePar = (qui) => ({ ...SERVI, a_charger: [{ ...SERVI.a_charger[0], commence_par: qui }] })
  it('dit qui, où il en est, et « Reprendre »', async () => {
    servir(commencePar('Youssef'))
    monter(<AccueilTelephone />)
    const [c] = SERVI.a_charger
    expect(await screen.findByRole('link', { name: new RegExp(`Charger ${c.installation.nom}.*commencé par Youssef, ${c.articles_prets} sur ${c.articles_total} · Reprendre`, 'i') })).toBeInTheDocument()
  })

  it('le sien : rien de plus', async () => {
    servir(commencePar('Omar'))
    monter(<AccueilTelephone />)
    expect(await screen.findByRole('region', { name: 'À faire, par urgence' })).not.toHaveTextContent(/commencé par/i)
  })
})

describe('« À vérifier » : date, chantier, et les autres points', () => {
  const autre = (id, message) => ({ ...POINT, id, message })
  const servi = { ...SERVI, a_verifier: { total: 3, lignes: [POINT] } }

  it('dit le chantier et le jour servis', async () => {
    servir(servi)
    monter(<Aujourdhui />)
    const carte = await screen.findByRole('region', { name: 'À vérifier' })
    expect(carte).toHaveTextContent(POINT.installation.nom)
    expect(carte).toHaveTextContent(`${POINT.par.nom}, aujourd'hui`)
  })

  it('« Voir les 2 autres » les montre, toutes les pages lues', async () => {
    api.get.mockImplementation((url, { params } = {}) => {
      if (url === '/stock/aujourdhui/') return Promise.resolve({ data: servi })
      if (url !== '/stock/a-verifier/?ouvert=1') return Promise.reject(new Error('Network Error'))
      return Promise.resolve({ data: params?.page === 2 ? { count: 3, next: null, results: [autre(903, 'Troisième point')] }
        : { count: 3, next: 'page2', results: [POINT, autre(902, 'Deuxième point')] } })
    })
    monter(<Aujourdhui />)
    fireEvent.click(await screen.findByRole('button', { name: 'Voir les 2 autres' }))
    expect(await screen.findByText('Troisième point')).toBeInTheDocument()
    expect(screen.getByText('Deuxième point')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Voir les/ })).toBeNull()
  })

  it('la lecture des autres en panne le dit, les lignes déjà là restent', async () => {
    servir(servi)
    monter(<Aujourdhui />)
    fireEvent.click(await screen.findByRole('button', { name: 'Voir les 2 autres' }))
    const carte = screen.getByRole('region', { name: 'À vérifier' })
    expect(await within(carte).findByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(carte).toHaveTextContent(POINT.message)
  })
})

describe('Recherche : un article à zéro', () => {
  it('le dit « 0 en stock », les autres ne disent rien', async () => {
    api.get.mockResolvedValue({ data: { results: [
      { id: 1, nom: 'Coffret AC', sku: 'COF-AC', quantite_stock: 0 },
      { id: 2, nom: 'Coffret DC', sku: 'COF-DC', quantite_stock: 4 },
    ], next: null, count: 2 } })
    monter(<RechercheStock />)
    fireEvent.focus(screen.getByRole('searchbox'))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'coffret' } })
    expect(await screen.findByRole('link', { name: /Coffret AC/ })).toHaveTextContent('0 en stock')
    expect(screen.getByRole('link', { name: /Coffret DC/ })).not.toHaveTextContent('en stock')
  })
})

describe('Ancien lien sans le droit', () => {
  const ouvrir = (chemin, qui) => {
    const [pathname] = chemin.split('?')
    const route = config.routes.find((r) => r.path === pathname)
    return render(
      <Provider store={qui}><MemoryRouter initialEntries={[chemin]}><Suspense fallback={null}>{createElement(route.component)}</Suspense></MemoryRouter></Provider>)
  }
  const omar = () => magasin('normal', ['stock_voir', 'stock_magasin'])

  it.each(['/stock/factures-fournisseur', '/stock/catalogue?ouvrir=valeur'])('%s : « Réservé au gérant. » et le chemin vers Aujourd\u2019hui', async (chemin) => {
    api.get.mockRejectedValue(new Error('Network Error'))
    ouvrir(chemin, omar())
    expect(await screen.findByText('Réservé au gérant.', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: "Aller à Aujourd'hui" })).toHaveAttribute('href', '/stock/aujourdhui')
  }, 15000)

  it('avec le droit, l’écran s’ouvre', async () => {
    api.get.mockRejectedValue(new Error('Network Error'))
    ouvrir('/stock/plus', omar())
    expect(await screen.findByTestId('st-plus', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByText('Réservé au gérant.')).toBeNull()
  }, 15000)
})
