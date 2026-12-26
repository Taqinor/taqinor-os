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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), request: vi.fn() } }))
import api from '../../../api/axios'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import CoqueStock from '../coque/CoqueStock'
import config from '../module.config.jsx'
import PlusStock from '../plus/PlusStock'
import Aujourdhui from './Aujourdhui'
import AccueilTelephone from './AccueilTelephone'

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

  it('avec une autre section en panne, le bandeau reste', async () => {
    servir({ ...PANNE_COMMANDER, livraisons: null, sections_en_erreur: ['a_commander', 'livraisons'] })
    monter(<Aujourdhui />)
    expect(await screen.findByText("Une partie n'a pas pu être lue.")).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'À commander' })).toHaveTextContent("n'a pas pu se charger")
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
