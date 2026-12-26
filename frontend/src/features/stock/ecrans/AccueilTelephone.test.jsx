import { fireEvent, render, screen, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), request: vi.fn() } }))
import api from '../../../api/axios'
import AccueilTelephone from './AccueilTelephone'
import AUJOURDHUI from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import A_CHARGER from '../../../../../backend/django_core/apps/stock/contract_samples/a_charger.json'
import DEMANDES from '../../../../../backend/django_core/apps/installations/contract_samples/demande_achat.json'

const serveur = AUJOURDHUI.exemple
const technicien = {
  ...serveur,
  droits: { ...serveur.droits, commander: false, recevoir: false, gerer_le_magasin: false, compter: false },
  comptage_initial: null, en_retard: null, livraisons: null, a_commander: null, comptages: null, a_verifier: null,
  a_charger: serveur.a_charger.slice(0, 1),
}

const servir = (aujourdhui, demandes = { ...DEMANDES.exemple, results: [] }) => api.get.mockImplementation((url) => (
  Promise.resolve({ data: { '/stock/aujourdhui/': aujourdhui, '/stock/gestes/a-charger/': A_CHARGER.exemple }[url] ?? demandes })
))
const monter = (prenom = 'Omar') => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ user: { id: 3, first_name: prenom } }) } })}>
    <MemoryRouter><AccueilTelephone /></MemoryRouter>
  </Provider>)

beforeEach(() => { vi.resetAllMocks() })

describe('AccueilTelephone — magasinier', () => {
  it('montre les gestes, les lignes par urgence et un doré sur la première ligne faisable', async () => {
    servir(serveur)
    monter()
    expect(screen.getByRole('heading', { level: 1, name: 'Bonjour Omar' })).toBeInTheDocument()
    const liste = await screen.findByRole('region', { name: 'À faire, par urgence' })
    expect(within(liste).getByText('En retard de 4 jours')).toBeInTheDocument()
    expect(within(liste).getByRole('link', { name: /Recevoir Atlas Solaire/ })).toHaveAttribute('href', '/stock/recevoir?commande=31')
    expect(within(liste).getByText("Aujourd'hui · 72 panneaux")).toBeInTheDocument()
    expect(within(liste).getByRole('link', { name: /Charger Villa Idrissi/ })).toHaveAttribute('href', '/stock/charger?chantier=41')
    expect(within(liste).getByRole('link', { name: /Rendre, Équipe Hamza/ })).toHaveAttribute('href', '/stock/rendre?chantier=37')
    const dore = document.querySelectorAll('.st-bouton--or')
    expect(dore).toHaveLength(1)
    expect(dore[0]).toHaveAttribute('href', '/stock/recevoir?commande=31')
    expect(screen.getByRole('link', { name: /Compter/ })).toHaveTextContent('9 sur 12')
    expect(screen.getByRole('link', { name: 'Scanner' })).toHaveAttribute('href', '/stock/chercher?scan=1')
    expect(liste).toHaveTextContent('Il manque 1 Coffret AC 63 A, pas commandé.')
    expect(liste).toHaveTextContent('Au plus tôt mercredi 30, le jour de la pose.')
  })

  it('sans le droit de recevoir : pas de tuile, pas de lien, le doré passe à la ligne suivante', async () => {
    servir({ ...serveur, droits: { ...serveur.droits, recevoir: false } })
    monter()
    await screen.findByRole('region', { name: 'À faire, par urgence' })
    expect(screen.queryByRole('link', { name: /Recevoir/ })).toBeNull()
    expect(document.querySelector('.st-bouton--or')).toHaveAttribute('href', '/stock/charger?chantier=41')
  })

  it('une section nulle ne compte ni zéro ni carte vide, et la panne partielle se dit', async () => {
    servir({ ...serveur, livraisons: null, comptages: null, sections_en_erreur: ['livraisons', 'comptages'] })
    monter()
    expect(await screen.findByRole('alert')).toHaveTextContent('Une partie des chiffres manque.')
    expect(screen.queryByText(/Recevoir Atlas/)).toBeNull()
    expect(screen.getByRole('link', { name: /Compter/ })).not.toHaveTextContent(/\d/)
  })

  it('la panne propose de réessayer', async () => {
    api.get.mockRejectedValueOnce(new Error('coupé'))
    monter()
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    servir(serveur)
    fireEvent.click(bouton)
    expect(await screen.findByRole('region', { name: 'À faire, par urgence' })).toBeInTheDocument()
  })
})

describe('AccueilTelephone — technicien', () => {
  it('ne montre ni fournisseur ni livraison, et reprend son chargement', async () => {
    servir(technicien)
    monter('Youssef')
    expect(await screen.findByRole('link', { name: /Villa Idrissi, Mohammedia/ })).toHaveTextContent('Commencé par Omar : 3 prêts sur 5.')
    expect(document.body).not.toHaveTextContent(/Atlas Solaire|Pompes du Sud|livraison/)
    expect(screen.getByRole('link', { name: 'Reprendre le chargement · 2 à charger' })).toHaveAttribute('href', '/stock/charger?chantier=41')
  })

  it('liste les articles du chantier de la carte, et propose de réessayer en panne', async () => {
    servir(technicien)
    monter('Youssef')
    expect(await screen.findByText('10 × Panneau Jinko Tiger Neo 710 Wc')).toBeInTheDocument()
    const [pret, attente] = document.querySelectorAll('.st-at-carte li')
    expect(pret).toHaveTextContent('Prêt')
    expect(attente).toHaveTextContent('Pas encore')
    expect(api.get).toHaveBeenCalledWith('/stock/gestes/a-charger/', expect.objectContaining({ params: { installation: 41 } }))
  })

  it('la liste en panne propose de réessayer', async () => {
    api.get.mockImplementation((url) => (url === '/stock/gestes/a-charger/' ? Promise.reject(new Error('coupé'))
      : Promise.resolve({ data: url === '/stock/aujourdhui/' ? technicien : { ...DEMANDES.exemple, results: [] } })))
    monter('Youssef')
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  it('montre le chantier du jour sans rien à charger et la demande servie', async () => {
    servir(technicien)
    monter('Youssef')
    expect(await screen.findByRole('heading', { name: 'Boulangerie Nour' })).toBeInTheDocument()
    expect(screen.getByText('Dépannage : rien à charger.')).toBeInTheDocument()
    expect(screen.getByText('Votre demande : 1 Coffret AC 63 A')).toBeInTheDocument()
    expect(screen.getByText(/Pour Boulangerie Nour/)).toHaveTextContent('reçue par le bureau.')
  })

  it('sans `droits.demander_au_bureau`, aucun bouton « Demander au bureau »', async () => {
    servir({ ...technicien, droits: { ...technicien.droits, demander_au_bureau: false } })
    monter('Youssef')
    await screen.findByRole('link', { name: 'Rendre' })
    expect(screen.queryByRole('button', { name: /Demander/ })).toBeNull()
  })

  it('envoie la demande, sa ligne puis la soumet ; un refus reste affiché', async () => {
    servir(technicien, DEMANDES.exemple)
    api.request.mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Réservé au bureau.' } } })
    monter('Youssef')
    fireEvent.click(await screen.findByRole('button', { name: /Demander/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Ce qui manque' }), { target: { value: 'Coffret AC' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer au bureau' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Réservé au bureau.')
    api.request.mockResolvedValue({ data: { id: 7 } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer au bureau' }))
    await screen.findByText('Demande envoyée au bureau.')
    expect(api.request.mock.calls.slice(1).map(([c]) => [c.url, c.data])).toEqual([
      ['/installations/demandes-achat/', { objet: 'Coffret AC', chantier: 41 }],
      ['/installations/demandes-achat-lignes/', { demande: 7, designation: 'Coffret AC', quantite: '1' }],
      ['/installations/demandes-achat/7/soumettre/', {}],
    ])
    expect(api.request.mock.calls[1][0].headers['Idempotency-Key']).toBeTruthy()
  })
})
