import { render, screen, waitFor, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import stockApi from '../../../api/stockApi'
import { lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import Achats from './Achats'

const etat = vi.hoisted(() => ({ prix: true, envoyer: null }))
vi.mock('../useVoitPrixAchat', () => ({ default: () => etat.prix }))
vi.mock('../commun/useEnvois', () => ({ default: () => ({ envoyer: etat.envoyer }) }))
vi.mock('../../../api/stockApi', () => ({
  default: {
    getBonsCommandeFournisseur: vi.fn(), getFournisseurs: vi.fn(), getRetoursFournisseur: vi.fn(), getFacturesFournisseur: vi.fn(),
    getProduitPrixFournisseurs: vi.fn(), performanceFournisseur: vi.fn(),
  },
}))
vi.mock('../commun/api', async (importe) => ({
  ...(await importe()), lectures: { aujourdhui: vi.fn(), produit: vi.fn(), promis: vi.fn() },
}))

const SERVI = echantillon.exemple
const groupe = SERVI.a_commander.fournisseurs[0]
const article = groupe.articles[0]
const page = (results) => Promise.resolve({ data: { count: results.length, next: null, results } })

function monter() {
  const placeSousTitre = document.body.appendChild(document.createElement('div'))
  const placeAction = document.body.appendChild(document.createElement('div'))
  return render(
    <MemoryRouter initialEntries={['/stock/achats']}>
      <ContexteStock.Provider value={{ config: {}, telephone: false, placeSousTitre, placeAction, poserTitre: () => {} }}>
        <Achats />
      </ContexteStock.Provider>
    </MemoryRouter>,
  )
}
const carte = () => screen.findByRole('heading', { level: 3, name: groupe.nom }).then((h) => within(h.closest('article')))

beforeEach(() => {
  etat.prix = true
  etat.envoyer = vi.fn(({ url }) => Promise.resolve({
    etat: 'envoye',
    donnees: url.includes('whatsapp') ? { wa_link: 'https://wa.me/212522000000', statut: 'brouillon' } : { id: 90, reference: 'CF-0090' },
  }))
  lectures.aujourdhui.mockResolvedValue(SERVI)
  lectures.produit.mockResolvedValue({ prix_achat: '620' })
  lectures.promis.mockResolvedValue({ lignes: [] })
  stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([]))
  stockApi.getFournisseurs.mockImplementation(() => page([{ id: groupe.fournisseur_id, nom: groupe.nom, telephone: '0522000000', email: 'ventes@exemple.ma' }]))
  stockApi.getRetoursFournisseur.mockImplementation(() => page([]))
  stockApi.getFacturesFournisseur.mockImplementation(() => page([]))
  stockApi.getProduitPrixFournisseurs.mockImplementation(() => page([]))
  stockApi.performanceFournisseur.mockResolvedValue({ data: { otd_nb_mesures: 2, otd_a_lheure_pct: 100 } })
  window.open = vi.fn()
})
afterEach(() => { cleanup(); document.body.innerHTML = ''; vi.clearAllMocks() })

describe('Achats', () => {
  it('montre les articles servis, le montant et la ponctualité prudente', async () => {
    monter()
    const c = await carte()
    expect(c.getByText(article.nom)).toBeTruthy()
    await waitFor(() => expect(c.getByText('2 livraisons, trop peu pour juger')).toBeTruthy())
    await waitFor(() => expect(c.getByText('prix visibles par vous seulement')).toBeTruthy())
    expect(c.getByText(/× 620 =/)).toBeTruthy()
  })

  it("par WhatsApp : ne dit « envoyée » qu'après confirmation", async () => {
    const moi = userEvent.setup()
    monter()
    const c = await carte()
    await waitFor(() => expect(c.getByText(/× 620 =/)).toBeTruthy())
    await moi.click(c.getByRole('button', { name: /Relire et envoyer/ }))
    await moi.click(screen.getByRole('radio', { name: /WhatsApp/ }))
    await moi.click(screen.getByRole('button', { name: 'Envoyer par WhatsApp' }))
    expect(etat.envoyer.mock.calls[0][0].corps).toEqual({
      fournisseur: groupe.fournisseur_id,
      lignes: groupe.articles.map((a) => ({ produit: a.produit_id, quantite: a.quantite, prix_achat_unitaire: 620 })),
    })
    expect(etat.envoyer.mock.calls[1][0].corps).toEqual({ marquer: false })
    expect(screen.queryByText(/Envoyée à/)).toBeNull()
    await moi.click(await screen.findByRole('button', { name: 'Oui, envoyée' }))
    expect(etat.envoyer.mock.calls[2][0].url).toContain('/90/confirmer-envoi/')
    expect(await screen.findByText(/Envoyée à/)).toBeTruthy()
  })

  it('courriel refusé : « Pas partie » et Réessayer sans recréer le bon', async () => {
    const moi = userEvent.setup()
    etat.envoyer = vi.fn(({ url }) => (url.includes('envoyer-email') || url.includes('courriel')
      ? Promise.reject({ response: { data: { detail: "L'e-mail n'est pas parti." } } })
      : Promise.resolve({ etat: 'envoye', donnees: { id: 90, reference: 'CF-0090' } })))
    monter()
    await moi.click((await carte()).getByRole('button', { name: /Relire et envoyer/ }))
    await moi.click(screen.getByRole('button', { name: 'Envoyer par courriel' }))
    expect((await screen.findByRole('alert')).textContent).toContain("Pas partie : L'e-mail n'est pas parti.")
    await moi.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(etat.envoyer).toHaveBeenCalledTimes(3)
    expect(screen.queryByText(/Envoyée à/)).toBeNull()
  })

  it('sans le droit sur les prix ni celui de commander : ni montant ni bouton', async () => {
    etat.prix = false
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, droits: { ...SERVI.droits, commander: false } })
    monter()
    const c = await carte()
    expect(c.queryByText(/DH/)).toBeNull()
    expect(c.queryByRole('button', { name: /Relire et envoyer/ })).toBeNull()
    expect(stockApi.getFacturesFournisseur).not.toHaveBeenCalled()
    expect(stockApi.getProduitPrixFournisseurs).not.toHaveBeenCalled()
  })

  it("section à commander nulle : ni « Rien à commander » ni carte", async () => {
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, a_commander: null })
    monter()
    expect(await screen.findByText("La liste à commander n'est pas ouverte à votre compte.")).toBeTruthy()
    expect(screen.queryByText(/Rien à commander/)).toBeNull()
    expect(screen.queryByRole('article')).toBeNull()
  })
})
