import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import importApi from '../../../api/importApi'
import { lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import Demarrage from './Demarrage'

vi.mock('../../../api/importApi', () => ({ default: { dryRun: vi.fn(), commit: vi.fn() } }))
vi.mock('../commun/api', () => ({ lectures: { aujourdhui: vi.fn(), lieux: vi.fn(), compteurs: vi.fn() } }))

const CSV = 'nom;référence;quantité\nCâble;CAB-6N;900 m\nRail;STR-R42;240\nRail court;STR-R42;80\n;FIX-VIS-8;500\n'
const APERCU = { mapping: { nom: 'nom', 'référence': 'sku', 'quantité': 'quantite_stock' }, non_mappees: [], conflits: [] }

function monter(auth = { role: 'admin', permissions: ['stock_creer'], role_nom: 'Directeur', user: { id: 1 } }) {
  const store = configureStore({ reducer: { auth: () => auth } })
  const place = document.body.appendChild(document.createElement('div'))
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <ContexteStock.Provider value={{ placeSousTitre: place }}><Demarrage /></ContexteStock.Provider>
      </MemoryRouter>
    </Provider>,
  )
}
const choisir = () => fireEvent.change(screen.getByTestId('dm-fichier'), { target: { files: [new File([CSV], 'stock.csv')] } })
const texteDe = (fichier) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsText(fichier) })

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  lectures.aujourdhui.mockResolvedValue(echantillon.exemple)
  lectures.lieux.mockResolvedValue([{ id: 1 }])
  lectures.compteurs.mockResolvedValue({ total: 0, seuil_a_definir: 0 })
  importApi.dryRun.mockResolvedValue({ data: APERCU })
  importApi.commit.mockResolvedValue({ data: { created: 3, skipped: [] } })
})

describe('Démarrage guidé', () => {
  it('montre les lignes qui bloquent, n\'écrit rien, puis envoie les seules lignes prêtes', async () => {
    monter()
    choisir()
    expect(await screen.findByText('3 à corriger')).toBeTruthy()
    expect(screen.getByText(/il faut un nombre seul/)).toBeTruthy()
    expect(screen.getByText(/même référence que la ligne 2, STR-R42/)).toBeTruthy()
    expect(importApi.commit).not.toHaveBeenCalled()

    fireEvent.click(within(screen.getByTestId('dm-ligne-1')).getByRole('button', { name: 'Accepter' }))
    fireEvent.click(screen.getByRole('button', { name: 'Même article' }))
    fireEvent.click(screen.getByRole('button', { name: 'Écrire les 2 articles prêts' }))

    await screen.findByText('3 articles écrits')
    const [fichier, cible, options] = importApi.commit.mock.calls[0]
    expect([cible, options]).toEqual(['products', { mode: 'creer' }])
    expect(await texteDe(fichier)).toBe('nom;référence;quantité\nCâble;CAB-6N;900\nRail;STR-R42;240')
    expect(screen.getByText(/1 ligne laissée de côté/)).toBeTruthy()
  })

  it('dit la panne et garde le brouillon', async () => {
    importApi.commit.mockRejectedValue(new Error('réseau'))
    monter()
    choisir()
    fireEvent.click(await screen.findByRole('button', { name: 'Écrire 1 article prêt' }))
    expect((await screen.findByRole('alert')).textContent).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('stock.demarrage.1')).lignes).toHaveLength(4)
  })

  it('sans le droit d\'ajouter : ni fichier ni bouton d\'écriture', () => {
    monter({ role: 'normal', permissions: ['stock_voir'], role_nom: 'Technicien', user: { id: 3 } })
    expect(screen.getByText('Ajout d\'articles réservé')).toBeTruthy()
    expect(screen.queryByTestId('dm-fichier')).toBeNull()
  })

  it('section non servie : aucun état inventé', async () => {
    lectures.aujourdhui.mockResolvedValue({ comptage_initial: null })
    lectures.lieux.mockRejectedValue(new Error('404'))
    lectures.compteurs.mockRejectedValue(new Error('404'))
    monter()
    await waitFor(() => expect(lectures.compteurs).toHaveBeenCalled())
    expect(screen.queryByText('Pas commencé')).toBeNull()
  })
})
