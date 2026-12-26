import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../commun/api', () => ({ lectures: { produits: vi.fn(), compteurs: vi.fn(), promis: vi.fn() } }))
vi.mock('../../../api/stockApi', () => ({ default: { getCategories: vi.fn() } }))
import stockApi from '../../../api/stockApi'
import { lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import config from '../module.config.jsx'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/promis_et_compteurs.json'
import Produits from './Produits'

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
  stockApi.getCategories.mockResolvedValue({ data: [] })
})

describe('Produits — bureau', () => {
  it('montre la ligne servie, les compteurs servis et les chantiers promis', async () => {
    monter()
    expect(await screen.findByText('Villa Idrissi')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Tous/ })).toHaveTextContent(String(COMPTEURS.total))
    expect(screen.getByRole('button', { name: /^À commander/ })).toHaveTextContent(String(COMPTEURS.a_commander))
    expect(screen.getByRole('row', { name: /Huawei/ })).toHaveTextContent('proposé : 5')
    expect(screen.getByText('5 en stock − 4 promis = 1 disponible')).toBeInTheDocument()
    expect(lectures.promis).toHaveBeenCalledWith(ARTICLE.id)
    expect(screen.getByRole('button', { name: 'Exporter' })).toBeInTheDocument()
  })

  it('une pastille filtre côté serveur, et « Commander » porte la quantité corrigée vers Achats', async () => {
    monter()
    fireEvent.click(await screen.findByRole('button', { name: /^À commander/ }))
    await screen.findByText('Villa Idrissi')
    expect(lectures.produits).toHaveBeenLastCalledWith({ etat: 'a_commander', page: 1, page_size: 50 })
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

  it('sans droit d’acheter ni d’exporter, les gestes ne sont pas montrés', async () => {
    monter({ role: 'normal', permissions: [] })
    await screen.findByText('Villa Idrissi')
    expect(screen.queryByRole('link', { name: /Commander/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Exporter' })).toBeNull()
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

  it('les anciennes adresses mènent où elles menaient', () => {
    monter({ chemin: '/stock?scan=1' })
    expect(screen.getByTestId('adresse')).toHaveTextContent('/stock/chercher?scan=1')
  })
})
