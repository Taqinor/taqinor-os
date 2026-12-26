import { act, waitFor, fireEvent, render, screen, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), request: vi.fn() } }))
import api from '../../../api/axios'
import AccueilTelephone from './AccueilTelephone'
import AUJOURDHUI from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import A_CHARGER from '../../../../../backend/django_core/apps/stock/contract_samples/a_charger.json'

const serveur = AUJOURDHUI.exemple
const technicien = {
  ...serveur,
  droits: { ...serveur.droits, commander: false, recevoir: false, gerer_le_magasin: false, compter: false },
  comptage_initial: null, en_retard: null, livraisons: null, a_commander: null, comptages: null, a_verifier: null,
  a_charger: serveur.a_charger.slice(0, 1),
}

const servir = (aujourdhui) => api.get.mockImplementation((url) => (
  Promise.resolve({ data: { '/stock/aujourdhui/': aujourdhui, '/stock/gestes/a-charger/': A_CHARGER.exemple }[url] })
))
const monter = (prenom = 'Omar') => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ user: { id: 3, first_name: prenom } }) } })}>
    <MemoryRouter><AccueilTelephone /></MemoryRouter>
  </Provider>)

beforeEach(() => { localStorage.clear(); vi.resetAllMocks() })
// La file du téléphone est commune à la page : vidée comme à la déconnexion, avec ses minuteries.
afterEach(async () => { await act(async () => { window.dispatchEvent(new Event('taqinor:auth-logout')) }) })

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
    expect(liste).toHaveTextContent('Il manque 1 coffret AC 63 A, pas commandé.')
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
    expect(await screen.findByText("Les livraisons n'ont pas pu se charger.")).toBeInTheDocument()
    expect(screen.getByText("Les comptages n'ont pas pu se charger.")).toBeInTheDocument()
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
    expect(await screen.findByText('10 × Jinko 710 Wc')).toBeInTheDocument()
    const [pret, attente] = document.querySelectorAll('.st-at-carte li')
    expect(pret).toHaveTextContent('Prêt')
    expect(attente).toHaveTextContent('Pas encore')
    expect(api.get).toHaveBeenCalledWith('/stock/gestes/a-charger/', expect.objectContaining({ params: { installation: 41 } }))
  })

  it('la liste en panne propose de réessayer', async () => {
    api.get.mockImplementation((url) => (url === '/stock/gestes/a-charger/' ? Promise.reject(new Error('coupé'))
      : Promise.resolve({ data: technicien })))
    monter('Youssef')
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  it('montre le chantier du jour sans rien à charger et la demande servie', async () => {
    servir(technicien)
    monter('Youssef')
    expect(await screen.findByRole('heading', { name: 'Boulangerie Nour' })).toBeInTheDocument()
    expect(screen.getByText('Dépannage : rien à charger.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Votre demande : 1 coffret AC 63 A/ })).toHaveAttribute('href', '/stock/produits/21')
    expect(screen.getByText(/Pour Boulangerie Nour/)).toHaveTextContent('reçue par le bureau, pas encore commandé.')
  })

  it('sans `droits.demander_au_bureau`, aucun bouton « Demander au bureau »', async () => {
    servir({ ...technicien, droits: { ...technicien.droits, demander_au_bureau: false } })
    monter('Youssef')
    await screen.findByRole('link', { name: 'Rendre' })
    expect(screen.queryByRole('button', { name: /Demander/ })).toBeNull()
  })

  const demander = async () => {
    fireEvent.click(await screen.findByRole('button', { name: /Demander/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Ce qui manque, et combien' }), { target: { value: '1 coffret AC' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer au bureau' }))
  }

  it('envoie la demande en UN appel avec sa clé ; un refus reste, la clé aussi', async () => {
    servir(technicien)
    api.request.mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Réservé au bureau.' } } })
    monter('Youssef')
    await demander()
    expect(await screen.findByRole('alert')).toHaveTextContent('Réservé au bureau.')
    api.request.mockResolvedValue({ data: {} })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer au bureau' }))
    await screen.findByText('Demande envoyée au bureau.')
    const appels = api.request.mock.calls.map(([c]) => c)
    expect(appels.map((c) => [c.url, c.data])).toEqual(
      Array(2).fill(['/installations/demandes-achat/demander/', { installation: 41, texte: '1 coffret AC' }]))
    expect(appels[0].headers['Idempotency-Key']).toBe(appels[1].headers['Idempotency-Key'])
    // `aujourdhui/` est relu : « Votre demande » ne reste pas sur l'ancienne.
    expect(api.get.mock.calls.filter(([u]) => u === '/stock/aujourdhui/').length).toBeGreaterThanOrEqual(2)
  })

  it('en panne, dit que la demande est gardée sur le téléphone', async () => {
    servir(technicien)
    api.request.mockRejectedValue({ response: { status: 503, data: {} } })
    monter('Youssef')
    await demander()
    expect(await screen.findByText('Gardé sur le téléphone : 1 coffret AC')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Envoyer au bureau' })).toBeNull()
  })

  it('réouverture : la demande gardée se voit, ne se double pas, et part une fois au retour du réseau', async () => {
    servir(technicien)
    api.request.mockRejectedValue({ response: { status: 503, data: {} } })
    const { unmount } = monter('Youssef')
    await demander()
    await screen.findByText('Gardé sur le téléphone : 1 coffret AC')
    unmount()
    monter('Youssef')
    expect(await screen.findByText('Gardé sur le téléphone : 1 coffret AC')).toBeInTheDocument()
    await demander()
    await screen.findByRole('button', { name: /Demander/ })
    expect(screen.getAllByText(/Gardé sur le téléphone :/)).toHaveLength(1)
    const cles = () => api.request.mock.calls.map(([c]) => c.headers['Idempotency-Key'])
    expect(new Set(cles()).size).toBe(1)
    const lues = () => api.get.mock.calls.filter(([u]) => u === '/stock/aujourdhui/').length
    const avant = lues()
    api.request.mockReset()
    api.request.mockResolvedValue({ data: {} })
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(screen.queryByText(/Gardé sur le téléphone/)).toBeNull())
    expect(api.request).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(lues()).toBeGreaterThan(avant))
  })

  it('une autre demande reste possible à côté de la demande gardée', async () => {
    servir(technicien)
    api.request.mockRejectedValue({ response: { status: 503, data: {} } })
    monter('Youssef')
    await demander()
    await screen.findByText('Gardé sur le téléphone : 1 coffret AC')
    fireEvent.click(screen.getByRole('button', { name: /Demander/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Ce qui manque, et combien' }), { target: { value: '2 rails' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer au bureau' }))
    expect(await screen.findByText('Gardé sur le téléphone : 2 rails')).toBeInTheDocument()
    expect(screen.getAllByText(/Gardé sur le téléphone :/)).toHaveLength(2)
  })

  it('une demande en texte libre non servi est dite, sans rien inventer', async () => {
    const [d] = technicien.demandes
    servir({ ...technicien, demandes: [{ ...d, articles: [] }] })
    monter('Youssef')
    expect(await screen.findByText('Votre demande (détail non repris ici)')).toBeInTheDocument()
  })

  it('garde la pose d’hier non chargée, dite en retard', async () => {
    const [villa] = technicien.a_charger
    servir({ ...technicien, a_charger: [{ ...villa, jour: 'en_retard', installation: { ...villa.installation, date_pose: '2026-12-27' } }] })
    monter('Youssef')
    expect(await screen.findByText('En retard, pose hier')).toBeInTheDocument()
    expect(document.querySelector('.st-bouton--or')).toHaveAttribute('href', '/stock/charger?chantier=41')
  })

  it('dit les unités de la demande et tous ses articles', async () => {
    const [d] = technicien.demandes
    const cable = { produit_id: 8, nom: 'Câble solaire 6 mm²', quantite: 40, unite: 'm' }
    servir({ ...technicien, demandes: [{ ...d, articles: [...d.articles, cable] }] })
    monter('Youssef')
    expect(await screen.findByText('Votre demande : 1 coffret AC 63 A, 40 m de câble solaire 6 mm²')).toBeInTheDocument()
  })
})

describe('AccueilTelephone — phrases et liens du magasinier', () => {
  const art = (produit_id, nom, reste, unite = 'u') => ({ produit_id, nom, reste, unite })

  it('nomme l’article et non son dessin, avec son unité', async () => {
    const [livraison] = serveur.livraisons
    servir({ ...serveur, livraisons: [{ ...livraison, articles: [
      art(1, 'Disjoncteur 16 A', 10), art(2, 'Parafoudre DC', 3), art(3, 'Vis inox', 200), art(4, 'Rail alu', 12, 'm'),
    ] }] })
    monter()
    expect(await screen.findByText("Aujourd'hui · 10 disjoncteurs, 3 parafoudres, 200 × Vis inox, 12 m · Rail alu")).toBeInTheDocument()
  })

  it('dit toutes les lignes qui manquent ; pompe en retard et chantier bloqué mènent à la fiche', async () => {
    const [villa, riad] = serveur.a_charger
    const cable = { produit_id: 8, nom: 'Câble solaire', quantite: 440, unite: 'm', commande: 'non', au_plus_tot: null }
    servir({ ...serveur, a_charger: [villa, { ...riad, manque: [...riad.manque, cable] }] })
    monter()
    const liste = await screen.findByRole('region', { name: 'À faire, par urgence' })
    expect(within(liste).getByRole('link', { name: /Riad Fassi/ })).toHaveTextContent(
      'Il manque 1 coffret AC 63 A, pas commandé ; 440 m de câble solaire, pas commandé.')
    expect(within(liste).getByRole('link', { name: /Riad Fassi/ })).toHaveAttribute('href', '/stock/produits/21')
    expect(within(liste).getByRole('link', { name: /En retard de 4 jours/ })).toHaveAttribute('href', '/stock/produits/16')
  })
})

describe('AccueilTelephone — rejeu contre un vrai serveur', () => {
  it('la tuile Compter et la ligne disent le compte de la même feuille, avec son lieu', async () => {
    const [feuille] = serveur.comptages
    servir({ ...serveur,
      comptages: [{ ...feuille, id: 70, lieu: 'Camionnette 1', comptes: 7, total: 7 }, { ...feuille, id: 71, lieu: 'Dépôt principal', comptes: 2, total: 13 }],
      comptage_initial: { comptes: 0, total: 13, fini: false } })
    monter()
    await screen.findByRole('region', { name: 'À faire, par urgence' })
    expect(screen.getByRole('link', { name: /^Compter/ })).toHaveTextContent('2 sur 13')
    const ligne = screen.getByRole('link', { name: /Comptage de départ/ })
    expect(ligne).toHaveTextContent('Dépôt : 2 articles comptés sur 13')
    expect(ligne).toHaveAttribute('href', '/stock/inventaire?comptage=71')
  })

  it('la tuile Compter nomme une camionnette, jamais le dépôt (planche)', async () => {
    servir({ ...serveur, comptages: [{ ...serveur.comptages[0], lieu: 'Camionnette 1', comptes: 3, total: 7 }] })
    monter()
    await screen.findByRole('region', { name: 'À faire, par urgence' })
    expect(screen.getByRole('link', { name: /^Compter/ })).toHaveTextContent('Camionnette 1 : 3 sur 7')
  })

  it('sans chantier servi, dit qu’aucun n’est à charger aujourd’hui ni demain, et garde « Chercher »', async () => {
    servir({ ...technicien, a_charger: [], sans_chargement: [] })
    monter('Youssef')
    expect(await screen.findByText('Aucun chantier à charger aujourd’hui ni demain.')).toBeInTheDocument()
    expect(screen.queryByText(/pour l’instant/)).toBeNull()
  })
})

describe('AccueilTelephone — le jour et le chargé servis par `a_charger`', () => {
  const [villa] = serveur.a_charger
  const chantier = (id, nom, jour, date_pose, plus = {}) => ({ ...villa, jour, installation: { ...villa.installation, id, nom, date_pose }, ...plus })
  const retard = chantier(50, 'Ferme Tazi', 'en_retard', '2026-12-24')
  const duJour = chantier(51, 'Villa Amal', 'aujourdhui', '2026-12-28')
  const charge = chantier(52, 'Riad Zitoun', 'aujourdhui', '2026-12-28', { charge: true, articles_total: 0, articles_prets: 0 })

  it('technicien : la pose du jour d’abord avec le doré, puis le retard, dit', async () => {
    servir({ ...technicien, a_charger: [retard, villa, duJour] })
    monter('Youssef')
    expect(await screen.findByText(/^En retard, pose/)).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent).filter((t) => /Amal|Tazi|Idrissi/.test(t)))
      .toEqual(['Villa Amal, Mohammedia', 'Ferme Tazi, Mohammedia', 'Villa Idrissi, Mohammedia'])
    expect(document.querySelectorAll('.st-bouton--or')).toHaveLength(1)
    expect(document.querySelector('.st-bouton--or')).toHaveAttribute('href', '/stock/charger?chantier=51')
  })

  it('technicien : un chantier déjà chargé le dit, sans bouton doré', async () => {
    servir({ ...technicien, a_charger: [charge], a_rendre: [], sans_chargement: [] })
    monter('Youssef')
    expect(await screen.findByText('Tout est chargé.')).toBeInTheDocument()
    expect(document.querySelector('.st-bouton--or')).toBeNull()
  })

  it('magasinier : la pose du jour passe devant la livraison, le retard est dit, le chargé aussi sans geste', async () => {
    servir({ ...serveur, a_charger: [retard, charge, duJour] })
    monter()
    const liste = await screen.findByRole('region', { name: 'À faire, par urgence' })
    fireEvent.click(within(liste).getByRole('button', { name: /^Voir/ }))
    const textes = within(liste).getAllByRole('listitem').map((li) => li.textContent)
    const rang = (motif) => textes.findIndex((t) => motif.test(t))
    expect(rang(/Charger Villa Amal/)).toBeLessThan(rang(/Recevoir Atlas/))
    expect(textes[rang(/Ferme Tazi/)]).toMatch(/En retard/)
    expect(textes[rang(/Riad Zitoun/)]).toMatch(/Chargé/)
    expect(within(liste).queryByRole('link', { name: /Riad Zitoun/ })).toBeNull()
    expect(document.querySelectorAll('.st-bouton--or')).toHaveLength(1)
    expect(document.querySelector('.st-bouton--or')).toHaveAttribute('href', '/stock/charger?chantier=51')
  })
})
