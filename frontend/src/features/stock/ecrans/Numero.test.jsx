import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), request: vi.fn() } }))
import api from '../../../api/axios'
import lecturesStock from '../../../../../backend/django_core/apps/stock/contract_samples/stock_lectures_enf15.json'
import gestes from '../../../../../backend/django_core/apps/stock/contract_samples/gestes_stock.json'
import { ContexteStock } from '../coque/contexteCoque'
import Numero from './Numero'
import NumeroTelephone from './NumeroTelephone'

const TRACE = lecturesStock.routes.produits_tracabilite.exemple
const BILAN = gestes.autres_routes.bilan.reponse_200
const CHANTIER = BILAN.installation.id
const SERIE = 'BAT-0001'
// Parc et registre : aucun échantillon de contrat ; champs lus dans les serializers (sav, installations).
const APPAREIL = { id: 9, numero_serie: SERIE, produit: 1, produit_nom: 'Batterie 100Ah', installation: CHANTIER, client_nom: 'Atlas', date_pose: '2026-11-25', mis_au_rebut: false }
const ligne = (numero_serie, statut, installation = null) => ({ id: numero_serie.length, produit: 1, produit_nom: 'Batterie 100Ah', numero_serie, emplacement: 2, bin_code: 'allée B', statut, installation, reference_reception: 'REC-9' })
const PRODUIT = { id: 1, nom: 'Batterie 100Ah', sku: 'BAT-100', quantite_stock: 2, garantie_mois: 120, stock_par_emplacement: [{ emplacement_id: 2, emplacement_nom: 'Dépôt principal' }] }
const page = (results) => ({ count: results.length, results })

let parc
let registre
let panne
const servir = async (url, { params } = {}) => {
  if (panne.some((p) => url.startsWith(p))) throw Object.assign(new Error('panne'), { response: { status: 500 } })
  const q = params?.search ?? params?.numero_serie ?? ''
  if (url === '/sav/equipements/') return { data: page(parc.filter((e) => e.numero_serie.includes(q))) }
  if (url === '/installations/series-entrepot/') return { data: page(registre.filter((e) => e.numero_serie.includes(q))) }
  if (url === '/stock/produits/tracabilite/') return { data: TRACE }
  if (url === '/stock/produits/1/') return { data: PRODUIT }
  if (url === '/stock/gestes/bilan/') return { data: BILAN }
  if (url === '/stock/receptions-fournisseur/') return { data: page([{ reference: 'REC-9', bon_commande: 4 }]) }
  return { data: page([]) }
}

const monter = (Ecran, n, role = 'admin') => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ role, role_legacy: role, permissions: [] }) } })}>
    <MemoryRouter initialEntries={[`/stock/numero?n=${n}`]}>
      <ContexteStock.Provider value={{ config: {}, telephone: Ecran === NumeroTelephone, placeSousTitre: null, placeAction: null, poserTitre: () => {} }}>
        <Ecran />
      </ContexteStock.Provider>
    </MemoryRouter>
  </Provider>)

beforeEach(() => {
  parc = [APPAREIL]
  registre = [ligne(SERIE, 'sorti', CHANTIER), ligne('BAT-0002', 'en_stock'), ligne('BAT-0003', 'reserve', CHANTIER)]
  panne = []
  api.get.mockReset().mockImplementation(servir)
  api.request.mockReset().mockResolvedValue({ data: { id: 77 } })
})

describe('Numero — bureau', () => {
  it('montre la vie de l’appareil avec les seules étapes servies', async () => {
    monter(Numero, SERIE)
    expect(await screen.findByRole('heading', { level: 1, name: SERIE })).toBeInTheDocument()
    expect(screen.getByText('Reçu de Dyness')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir la réception' })).toHaveAttribute('href', '/stock/achats?commande=4')
    expect(screen.getByText(`Posé à ${BILAN.installation.nom}, ${BILAN.installation.ville}`)).toBeInTheDocument()
    expect(screen.getByText('10 ans')).toBeInTheDocument()
    expect(screen.getByText('2 en stock, 2 numéros : le compte est juste.')).toBeInTheDocument()
    expect(screen.queryByText(/Chargé/)).toBeNull()
  })

  it('signaler une panne ouvre la demande de garantie, qu’on peut annuler', async () => {
    monter(Numero, SERIE)
    fireEvent.click(await screen.findByRole('button', { name: 'Signaler une panne au fabricant' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(api.request).toHaveBeenCalledTimes(2))
    expect(api.request.mock.calls[0][0]).toMatchObject({ method: 'post', url: '/sav/warranty-claims/', data: { equipement: 9 } })
    expect(api.request.mock.calls[1][0]).toMatchObject({ method: 'delete', url: '/sav/warranty-claims/77/' })
  })

  it('dit le refus du serveur', async () => {
    api.request.mockRejectedValue({ response: { status: 403, data: {} } })
    monter(Numero, SERIE)
    fireEvent.click(await screen.findByRole('button', { name: 'Signaler une panne au fabricant' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('sans le droit d’écrire : pas de signalement, le geste mène au chantier', async () => {
    monter(Numero, SERIE, 'normal')
    const garantie = (await screen.findByRole('heading', { name: 'Garantie' })).closest('section')
    expect(screen.queryByRole('button', { name: 'Signaler une panne au fabricant' })).toBeNull()
    expect(within(garantie).getByRole('link', { name: 'Ouvrir le chantier' })).toHaveAttribute('href', `/chantiers?id=${CHANTIER}`)
    expect(screen.queryByRole('button', { name: 'Imprimer l’étiquette' })).toBeNull()
  })

  it('une lecture en panne retire sa zone, sans zéro', async () => {
    panne = ['/sav/warranty-claims/']
    monter(Numero, SERIE)
    await screen.findByRole('heading', { level: 1, name: SERIE })
    expect(screen.queryByText(/Réclamation/)).toBeNull()
    expect(screen.queryByText(/aucune réclamation/)).toBeNull()
  })

  it('numéro inconnu, numéro partiel, panne', async () => {
    const inconnu = monter(Numero, 'ZZZ')
    expect(await screen.findByText("Ce numéro n'est pas chez nous.")).toBeInTheDocument()
    inconnu.unmount()
    const partiel = monter(Numero, 'BAT-000')
    expect(await screen.findByText('3 numéros contiennent « BAT-000 ».')).toBeInTheDocument()
    partiel.unmount()
    panne = ['/sav/equipements/', '/installations/series-entrepot/']
    monter(Numero, SERIE)
    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
  })
})

describe('Numero — téléphone', () => {
  it('un numéro libre alors qu’un chantier en attend un autre', async () => {
    monter(NumeroTelephone, 'BAT-0002', 'normal')
    expect(await screen.findByRole('heading', { name: 'En stock, libre' })).toBeInTheDocument()
    expect(screen.getByText('BAT-0003')).toBeInTheDocument()
    expect(screen.getByText('Dépôt, allée B')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: `Charger pour ${BILAN.installation.nom}` })).toHaveAttribute('href', `/stock/charger?chantier=${CHANTIER}`)
  })
})
