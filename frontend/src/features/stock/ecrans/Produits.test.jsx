import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../commun/api', () => ({ lectures: { produits: vi.fn(), compteurs: vi.fn(), promis: vi.fn(), lieux: vi.fn() } }))
vi.mock('../../../api/stockApi', () => ({ default: { getCategories: vi.fn(), etiquettesProduits: vi.fn() } }))
import stockApi from '../../../api/stockApi'
import { lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import config from '../module.config.jsx'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/promis_et_compteurs.json'
import lieuxStock from '../../../../../backend/django_core/apps/stock/contract_samples/lieux_stock.json'
import Produits from './Produits'
import { arrivee } from './produits/regles'

const PROMIS = echantillon.exemple
const COMPTEURS = echantillon.compteurs.reponse_200
const ARTICLE = {
  ...echantillon.liste.cles_neuves,
  id: PROMIS.produit_id, nom: 'Onduleur réseau Huawei 6 kW', sku: 'OND-HW-6K', unite: 'u', rangement: 'allée B',
  quantite_stock: 5, quantite_reservee: 4, quantite_disponible: 1, seuil_alerte: 3, quantite_suggeree: 5,
  bcf_sources_en_commande: [], stock_par_emplacement: [{ is_principal: true, emplacement_nom: 'Dépôt principal', quantite: 5 }],
}

function Adresse() {
  const { pathname, search } = useLocation()
  return <output data-testid="adresse">{pathname + search}</output>
}
const monter = ({ role = 'admin', permissions = ['stock_export'], chemin = '/stock' } = {}) => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ role, permissions }) } })}>
    <MemoryRouter initialEntries={[chemin]}>
      <ContexteStock.Provider value={{ config }}><Produits /><Adresse /></ContexteStock.Provider>
    </MemoryRouter>
  </Provider>)
const liste = (results) => ({ count: COMPTEURS.total, next: null, previous: null, results })

beforeEach(() => {
  lectures.produits.mockReset().mockResolvedValue(liste([ARTICLE]))
  lectures.compteurs.mockReset().mockResolvedValue(COMPTEURS)
  lectures.promis.mockReset().mockResolvedValue(PROMIS)
  lectures.lieux.mockReset().mockResolvedValue(lieuxStock.exemple.lieux)
  stockApi.getCategories.mockResolvedValue({ data: [] })
})

describe('Produits — bureau', () => {
  it('montre la ligne servie, les compteurs servis et les chantiers promis', async () => {
    monter()
    expect(await screen.findByText('Villa Idrissi')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Tous\s*\d/ })).toHaveTextContent(String(COMPTEURS.total))
    expect(screen.getByRole('button', { name: /^À commander/ })).toHaveTextContent(String(COMPTEURS.a_commander))
    expect(screen.getByRole('row', { name: /Huawei/ })).toHaveTextContent('proposé : 5')
    expect(screen.getByText('5 en stock − 4 promis = 1 disponible')).toBeInTheDocument()
    expect(lectures.promis).toHaveBeenCalledWith(ARTICLE.id)
    expect(screen.getByRole('button', { name: 'Exporter' })).toBeInTheDocument()
  })

  it('demande le tri par urgence au serveur, et le dit en tête et au pied', async () => {
    monter()
    await screen.findByText('Villa Idrissi')
    expect(lectures.produits).toHaveBeenLastCalledWith({ ordering: 'urgence', page: 1, page_size: 50 })
    expect(screen.getByText('Triés : le plus urgent en haut')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'État' })).toHaveAttribute('aria-sort', 'descending')
    fireEvent.click(screen.getByRole('button', { name: 'Article' }))
    await waitFor(() => expect(lectures.produits).toHaveBeenLastCalledWith({ ordering: 'nom', page: 1, page_size: 50 }))
    fireEvent.click(await screen.findByRole('button', { name: 'État' }))
    await waitFor(() => expect(lectures.produits).toHaveBeenLastCalledWith({ ordering: 'urgence', page: 1, page_size: 50 }))
  })

  it('une pastille filtre côté serveur, et « Commander » porte la quantité corrigée vers Achats', async () => {
    monter()
    fireEvent.click(await screen.findByRole('button', { name: /^À commander/ }))
    await screen.findByText('Villa Idrissi')
    expect(lectures.produits).toHaveBeenLastCalledWith({ etat: 'a_commander', ordering: 'urgence', page: 1, page_size: 50 })
    expect(screen.getByRole('link', { name: 'Commander 5' })).toHaveAttribute('href', `/stock/achats?article=${ARTICLE.id}&quantite=5`)
    fireEvent.change(screen.getByRole('textbox', { name: 'Quantité à commander' }), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('link', { name: 'Commander 8' }))
    expect(screen.getByTestId('adresse')).toHaveTextContent(`/stock/achats?article=${ARTICLE.id}&quantite=8`)
  })

  it('une panne de liste se dit et « Réessayer » relit', async () => {
    lectures.produits.mockRejectedValueOnce(new Error('panne'))
    monter()
    fireEvent.click(await screen.findByRole('button', { name: /Réessayer/ }))
    expect(await screen.findByRole('row', { name: /Huawei/ })).toBeInTheDocument()
    expect(lectures.produits).toHaveBeenCalledTimes(2)
  })

  it('sans droit d’acheter ni d’exporter : pas de commande, « Exporter » grisé avec sa raison', async () => {
    monter({ role: 'normal', permissions: [] })
    await screen.findByText('Villa Idrissi')
    expect(screen.queryByRole('link', { name: /Commander/ })).toBeNull()
    const exporter = screen.getByRole('button', { name: 'Exporter' })
    expect(exporter.disabled).toBe(true)
    expect(exporter.title).toBe("Demandez le droit d'exporter au gérant")
  })

  it('une section absente ne devient ni zéro ni carte vide', async () => {
    const nu = { ...ARTICLE, etat_stock: null, quantite_en_route: null }
    lectures.produits.mockResolvedValue(liste([nu]))
    lectures.compteurs.mockResolvedValue({ total: 64, a_commander: null, bas_en_route: null })
    lectures.promis.mockResolvedValue({ produit_id: ARTICLE.id, lignes: null })
    monter()
    const ligne = await screen.findByRole('row', { name: /Huawei/ })
    expect(screen.queryByRole('button', { name: /^À commander/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Bas mais en route/ })).toBeNull()
    expect(screen.queryByText(/En route :/)).toBeNull()
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Promis à' })).toBeNull())
    expect(within(ligne).queryByText('À commander')).toBeNull()
  })

  it('un disponible négatif s’écrit 0 avec « il en manque N », jamais « −2 »', async () => {
    lectures.produits.mockResolvedValue(liste([{ ...ARTICLE, etat_stock: 'bas_en_route', quantite_stock: 2, quantite_disponible: -2 }]))
    monter()
    const ligne = await screen.findByRole('row', { name: /Huawei/ })
    expect(ligne).toHaveTextContent('il en manque 2')
    expect(screen.getByText('2 en stock − 4 promis : il en manque 2')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/[-−]\s?2(?!\d)/)
  })

  it('les liens « à compléter » des devis gardent leur requête vers le catalogue', () => {
    monter({ chemin: '/stock?ci=a_completer&articles=1,2' })
    expect(screen.getByTestId('adresse')).toHaveTextContent('/stock/catalogue?ci=a_completer&articles=1%2C2')
  })

  it('sans être administrateur, pas d’étiquettes ; sans permissions fines, l’export suit le rôle', async () => {
    monter({ role: 'responsable', permissions: [] })
    await screen.findByText('Villa Idrissi')
    expect(screen.getByRole('button', { name: 'Exporter' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: /Cocher Onduleur/ }))
    expect(screen.queryByRole('button', { name: 'Étiquettes' })).toBeNull()
  })

  it('seul un lieu dit camionnette est « en camionnette » ; avec un autre lieu, total court et détail en info-bulle', async () => {
    const camion = lieuxStock.exemple.lieux[0]
    const places = [...ARTICLE.stock_par_emplacement,
      { emplacement_id: camion.id, emplacement_nom: camion.nom, quantite: 5 },
      { emplacement_id: 99, emplacement_nom: 'Dépôt Rabat', quantite: 3 }]
    lectures.produits.mockResolvedValue(liste([{ ...ARTICLE, stock_par_emplacement: places }]))
    monter()
    const ligne = await screen.findByRole('row', { name: /Huawei/ })
    await waitFor(() => expect(within(ligne).getByTitle('5 en camionnette, 3 · Dépôt Rabat')).toHaveTextContent('8 dans 2 lieux'))
  })

  it('« Tous les lieux » filtre côté serveur', async () => {
    const camion = lieuxStock.exemple.lieux[0]
    monter()
    fireEvent.click(await screen.findByRole('button', { name: /Tous les lieux/ }))
    fireEvent.click(screen.getByText(camion.nom))
    await waitFor(() => expect(lectures.produits).toHaveBeenLastCalledWith({ emplacement: camion.id, ordering: 'urgence', page: 1, page_size: 50 }))
  })

  it('ce qui est mis de côté entre dans le calcul', async () => {
    lectures.produits.mockResolvedValue(liste([{ ...ARTICLE, quantite_stock: 8, quantite_reservee: 2, quantite_mise_de_cote: 3, quantite_disponible: 3 }]))
    monter()
    expect(await screen.findByText('8 en stock − 2 promis − 3 mis de côté = 3 disponible')).toBeInTheDocument()
  })

  it('une suite de liste en panne se dit au pied, et « Réessayer » relit la page suivante', async () => {
    lectures.produits.mockResolvedValueOnce({ ...liste([ARTICLE]), next: 'page=2' }).mockRejectedValueOnce(new Error('panne'))
    monter()
    await screen.findByRole('row', { name: /Huawei/ })
    fireEvent.scroll(screen.getByRole('table').firstChild)
    expect(await screen.findByRole('alert')).toHaveTextContent('La suite de la liste n’a pas répondu.'.replace('’', "'"))
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(lectures.produits).toHaveBeenLastCalledWith({ ordering: 'urgence', page: 2, page_size: 50 }))
  })

  it('« Commander la sélection » porte chaque article et sa quantité proposée', async () => {
    const autre = { ...ARTICLE, id: 12, nom: 'Batterie Dyness', quantite_suggeree: 6 }
    lectures.produits.mockResolvedValue(liste([ARTICLE, autre]))
    monter()
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Cocher tous les articles' }))
    expect(screen.getByRole('link', { name: 'Commander la sélection' }))
      .toHaveAttribute('href', `/stock/achats?articles=${ARTICLE.id}:5,12:6`)
  })

  it.each([[403, /pas le droit de préparer les étiquettes/], [500, /n'ont pas été préparées/]])(
    'étiquettes refusées (%i) : l’onglet ouvert d’avance se ferme et l’écran le dit', async (status, message) => {
      const onglet = { close: vi.fn(), closed: false }
      const ouvrir = vi.spyOn(window, 'open').mockReturnValue(onglet)
      stockApi.etiquettesProduits.mockRejectedValue({ response: { status } })
      monter()
      fireEvent.click(await screen.findByRole('checkbox', { name: /Cocher Onduleur/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Étiquettes' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(onglet.close).toHaveBeenCalled()
      ouvrir.mockRestore()
    })

  it('les anciennes adresses mènent où elles menaient', () => {
    monter({ chemin: '/stock?scan=1' })
    expect(screen.getByTestId('adresse')).toHaveTextContent('/stock/chercher?scan=1')
  })
})

describe('Produits — commande confirmée à une autre date', () => {
  it('la date confirmée prime sur la date demandée', () => {
    const p = { bcf_sources_en_commande: [{ date_livraison_prevue: '2026-12-26', date_confirmee_fournisseur: '2026-12-28' }] }
    expect(arrivee(p)).toBe('2026-12-28')
  })
})

describe('Produits — Charger et Sortir', () => {
  it('suivent le droit d’écrire, pas celui d’ouvrir Mouvements', async () => {
    monter({ role: 'normal', permissions: ['stock_voir', 'stock_mouvement'] })
    const panneau = await screen.findByRole('complementary', { name: /Huawei/ })
    expect(within(panneau).queryByRole('link', { name: 'Charger' })).toBeNull()
    expect(within(panneau).queryByRole('link', { name: 'Sortir' })).toBeNull()
  })

  it('le magasin les garde', async () => {
    monter({ role: 'normal', permissions: ['stock_voir', 'stock_mouvement', 'stock_magasin'] })
    const panneau = await screen.findByRole('complementary', { name: /Huawei/ })
    expect(within(panneau).getByRole('link', { name: 'Charger' })).toBeInTheDocument()
    expect(within(panneau).getByRole('link', { name: 'Sortir' })).toBeInTheDocument()
  })
})
