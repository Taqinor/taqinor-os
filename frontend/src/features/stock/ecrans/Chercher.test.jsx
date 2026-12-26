import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import Chercher from './Chercher'
import { ContexteStock } from '../coque/contexteCoque'
import api from '../../../api/axios'
import promisEchantillon from '../../../../../backend/django_core/apps/stock/contract_samples/promis_et_compteurs.json'
import jourEchantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import lieuxEchantillon from '../../../../../backend/django_core/apps/stock/contract_samples/lieux_stock.json'

const PRODUIT = {
  id: 9, nom: 'Onduleur réseau Huawei 6 kW', sku: 'OND-HW-6K', unite: 'u', image_url: null, seuil_alerte: 3,
  quantite_stock: 5, quantite_reservee: 4, quantite_disponible: 1, quantite_en_route: 0, bcf_sources_en_commande: [],
  stock_par_emplacement: [{ emplacement_id: 1, emplacement_nom: 'Dépôt principal', is_principal: true, quantite: 5 }],
}
const promis = promisEchantillon.exemple ?? promisEchantillon.promis.exemple
const jour = (charger) => ({ ...jourEchantillon.exemple, droits: { ...jourEchantillon.exemple.droits, charger, gerer_le_magasin: false } })

function servir({ charger = true, panne = false, series = [], sections = {} } = {}) {
  return vi.spyOn(api, 'get').mockImplementation((url) => {
    if (url.endsWith('/promis/')) {
      if (panne) return Promise.reject({ response: { status: 500, data: {} } })
      return Promise.resolve({ data: { ...promis, lignes: promis.lignes.map((l) => ({ ...l, votre_chantier: !('a_charger' in sections) })) } })
    }
    if (url === '/stock/aujourdhui/') return Promise.resolve({ data: { ...jour(charger), ...sections } })
    if (url === '/stock/lieux/') return Promise.resolve({ data: lieuxEchantillon.exemple })
    if (url === '/installations/series-entrepot/') return Promise.resolve({ data: { results: series } })
    if (url === '/stock/produits/9/') return Promise.resolve({ data: PRODUIT })
    return Promise.resolve({ data: { results: [PRODUIT] } })
  })
}
function Ici() {
  const l = useLocation()
  return <p data-testid="ici">{l.pathname + l.search}</p>
}
const monter = (adresse = '/stock/produits/9') => render(
  <ContexteStock.Provider value={{}}>
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path="/stock/produits/:id" element={<Chercher />} />
        <Route path="/stock/chercher" element={<Chercher />} />
        <Route path="*" element={null} />
      </Routes>
      <Ici />
    </MemoryRouter>
  </ContexteStock.Provider>,
)

beforeEach(() => { localStorage.clear() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('Chercher au téléphone', () => {
  it('dit ce qui est disponible, à qui c’est promis, et mène au chargement', async () => {
    servir({ series: [{ id: 1, numero_serie: 'HW6K-2611-0412', statut: 'en_stock' }, { id: 2, numero_serie: 'X', statut: 'sorti' }] })
    monter()
    expect(await screen.findByText('OND-HW-6K')).toBeTruthy()
    expect(screen.getByText('Sous le seuil de 3. Les 4 autres sont promis.')).toBeTruthy()
    expect(screen.getByText('rien de prévu')).toBeTruthy()
    expect(await screen.findByText('Villa Idrissi')).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: /Le numéro/ }))
    expect(screen.getByRole('link', { name: 'HW6K-2611-0412' }).getAttribute('href')).toBe('/stock/numero?n=HW6K-2611-0412')
    fireEvent.click(await screen.findByRole('link', { name: 'Charger pour Villa Idrissi' }))
    expect(screen.getByTestId('ici').textContent).toBe('/stock/charger?chantier=41')
  })

  it('sans le droit de charger : ni « Charger » ni « Rendre » ; une panne laisse le reste', async () => {
    servir({ charger: false, panne: true })
    monter()
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeTruthy()
    expect(screen.getByText('OND-HW-6K')).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Charger|Rendre/ })).toBeNull()
    expect(screen.queryByText('Promis à')).toBeNull()
  })

  it('une section `null` ne s’écrit pas : ni camionnette à soi, ni zéro', async () => {
    servir({ sections: { a_charger: null } })
    monter()
    expect(await screen.findByRole('link', { name: 'Charger pour un chantier' })).toBeTruthy()
    expect(screen.getByText('Dépôt')).toBeTruthy()
    expect(screen.queryByText('Votre camionnette')).toBeNull()
  })

  it('cherche par le nom et ouvre l’article', async () => {
    const lire = servir()
    monter('/stock/chercher')
    fireEvent.change(screen.getByLabelText('Article cherché'), { target: { value: 'onduleur' } })
    fireEvent.click(await screen.findByRole('link', { name: /Onduleur réseau Huawei 6 kW/ }))
    expect(lire).toHaveBeenCalledWith('/stock/produits/', expect.objectContaining({ params: { search: 'onduleur' } }))
    expect(screen.getByTestId('ici').textContent).toBe('/stock/produits/9?q=onduleur')
  })
})
