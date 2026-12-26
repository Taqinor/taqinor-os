import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

const envoyer = vi.fn()
vi.mock('../../pwa/BarcodeScanner', () => ({ default: ({ onDetected }) => <button type="button" onClick={() => onDetected('X1')}>lire</button> }))
vi.mock('../../../api/stockApi', () => ({ default: { resolveCode: () => Promise.resolve({ data: { type: 'emplacement', id: 1 } }) } }))
vi.mock('../commun/useEnvois', () => ({ default: () => ({ envoyer, aEnvoyer: [], sansReseau: false, refuses: [] }) }))
vi.mock('../commun/api', async (original) => {
  const reel = await original()
  return {
    ...reel,
    exporterJournal: vi.fn(),
    lectures: {
      aujourdhui: vi.fn(), journal: vi.fn(), aCharger: vi.fn(), aRendre: vi.fn(), lieux: vi.fn(), produits: vi.fn(),
    },
  }
})

import { exporterJournal, lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import Mouvements from './Mouvements'

const monter = (adresse, permissions = ['stock_magasin', 'stock_export']) => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ role: 'x', permissions }) } })}>
    <MemoryRouter initialEntries={[adresse]}>
      <ContexteStock.Provider value={null}><Mouvements /></ContexteStock.Provider>
    </MemoryRouter>
  </Provider>,
)

const charge = exempleContrat('stock', 'a_charger')

beforeEach(() => {
  envoyer.mockReset().mockResolvedValue({ etat: 'envoye', donnees: { id: 5, lignes: [{}, {}] } })
  lectures.journal.mockReset().mockResolvedValue(exempleContrat('stock', 'journal_stock'))
  lectures.aujourdhui.mockResolvedValue(exempleContrat('stock', 'aujourdhui_stock'))
  lectures.aCharger.mockResolvedValue(charge)
  lectures.lieux.mockResolvedValue([])
  lectures.produits.mockResolvedValue({ results: [] })
})

describe('Mouvements', () => {
  it('affiche le journal et la liste à charger telle que servie', async () => {
    monter('/stock/mouvements?geste=charger&chantier=41')
    const table = await screen.findByRole('table', { name: 'Mouvements' })
    const premiere = exempleContrat('stock', 'journal_stock').results[0]
    await waitFor(() => expect(table.textContent).toContain(premiere.articles[0].nom))
    expect(await screen.findByText(`${charge.installation.nom}, ${charge.installation.ville}`)).toBeTruthy()
    expect(screen.getByLabelText(`Quantité de ${charge.lignes[0].nom}`).value).toBe(String(charge.lignes[0].quantite))
    expect(lectures.aCharger).toHaveBeenCalledWith(41)
  })

  it('envoie le chargement avec les lignes et la camionnette servies', async () => {
    monter('/stock/mouvements?geste=charger&chantier=41')
    const bouton = await screen.findByRole('button', { name: /^Charger \d+ article/ })
    await waitFor(() => expect(bouton.disabled).toBe(false))
    fireEvent.click(bouton)
    await waitFor(() => expect(envoyer).toHaveBeenCalled())
    const { url, corps } = envoyer.mock.calls[0][0]
    expect(url).toBe('/stock/gestes/charger/')
    expect(corps.destination).toBe(charge.camionnette.id)
    expect(corps.installation).toBe(41)
    expect(corps.lignes.map((l) => l.produit)).toEqual(charge.lignes.map((l) => l.produit_id))
    expect(corps.company).toBeUndefined()
    expect(await screen.findByRole('status')).toBeTruthy()
  })

  it('propose de charger quand même après un dépassement, avec la même clé', async () => {
    envoyer.mockRejectedValueOnce({ response: { data: { code: 'depassement', lignes: [{ produit_id: 5, message: 'Plus que le dépôt.' }] } } })
    monter('/stock/mouvements?geste=charger&chantier=41')
    const bouton = await screen.findByRole('button', { name: /^Charger \d+ article/ })
    await waitFor(() => expect(bouton.disabled).toBe(false))
    fireEvent.click(bouton)
    fireEvent.click(await screen.findByRole('button', { name: 'Charger quand même' }))
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(2))
    expect(envoyer.mock.calls[1][0].corps.accepter_depassement).toBe(true)
    expect(envoyer.mock.calls[1][0].cle).toBe(envoyer.mock.calls[0][0].cle)
  })

  it('dit que le journal n’est pas arrivé et permet de réessayer', async () => {
    lectures.journal.mockRejectedValue(new Error('x'))
    monter('/stock/mouvements')
    expect(await screen.findByText('Les mouvements ne sont pas arrivés.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })

  it('sans droit : pas de panneau, export grisé ; section nulle : ni zéro ni erreur', async () => {
    lectures.aujourdhui.mockResolvedValue({ ...exempleContrat('stock', 'aujourdhui_stock'), a_charger: null, livraisons: null })
    monter('/stock/mouvements?geste=charger', [])
    await screen.findByRole('table', { name: 'Mouvements' })
    expect(screen.queryByRole('region', { name: 'Charger une camionnette' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Exporter' }).disabled).toBe(true)
  })
})

const article = (id, nom, extra = {}) => ({
  id, nom, unite: 2, unite_stock: 'm', stock_par_emplacement: [{ emplacement_id: 1, is_principal: true, quantite: 4 }], ...extra,
})
const deux = () => lectures.produits.mockResolvedValue({ results: [article(1, 'Câble A'), article(2, 'Câble B'), article(3, 'Câble C')] })
const ajouter = async (id) => {
  const liste = await screen.findByLabelText('Ajouter un article')
  await waitFor(() => expect(liste.querySelector(`option[value="${id}"]`)).toBeTruthy())
  fireEvent.change(liste, { target: { value: String(id) } })
}
const depasse = (id) => ({ response: { data: { code: 'depassement', lignes: [{ produit_id: id, message: `Trop pour ${id}.` }] } } })
const entree = async () => {
  deux()
  monter('/stock/mouvements?geste=recevoir')
  fireEvent.click(await screen.findByRole('button', { name: 'Entrée sans commande' }))
  fireEvent.change(screen.getByLabelText('Raison (obligatoire)'), { target: { value: 'don' } })
  for (const id of [1, 2, 3]) await ajouter(id)
  return screen.getByRole('button', { name: 'Entrer 3 articles' })
}

describe('Mouvements — verdict', () => {
  it('2e ligne refusée, second appui : la 1re ne repart pas, chaque ligne garde sa clé', async () => {
    const bouton = await entree()
    envoyer.mockResolvedValueOnce({ etat: 'envoye' }).mockRejectedValueOnce({ response: { data: { detail: 'Refusé.' } } })
    fireEvent.click(bouton)
    await screen.findByText('Refusé.')
    expect(screen.queryByLabelText('Quantité de Câble A')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Entrer 2 articles' }))
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(4))
    const envois = envoyer.mock.calls.map(([e]) => e)
    expect(envois.map((e) => e.corps.produit)).toEqual([1, 2, 2, 3])
    expect(envois[2].cle).toBe(envois[1].cle)
    expect(new Set([envois[0].cle, envois[1].cle, envois[3].cle]).size).toBe(3)
    expect(await screen.findByText('Entrée · 3 articles')).toBeTruthy()
  })

  it('« quand même » ne couvre que la ligne montrée : la suivante se remontre', async () => {
    const bouton = await entree()
    envoyer.mockRejectedValueOnce(depasse(1)).mockResolvedValueOnce({ etat: 'envoye' }).mockRejectedValueOnce(depasse(2))
    fireEvent.click(bouton)
    fireEvent.click(await screen.findByRole('button', { name: 'Entrer quand même' }))
    await screen.findByText('Trop pour 2.')
    expect(envoyer.mock.calls.map(([e]) => Boolean(e.corps.accepter_depassement))).toEqual([false, true, false])
  })

  it('sort plusieurs articles en un seul envoi, sans le chantier caché de l’adresse, avec une clé stable', async () => {
    deux()
    envoyer.mockRejectedValueOnce(depasse(1))
    monter('/stock/mouvements?geste=sortir&chantier=999')
    await ajouter(1)
    await ajouter(2)
    fireEvent.click(screen.getByRole('button', { name: 'Sortir 2 articles' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sortir quand même' }))
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(2))
    const [a, b] = envoyer.mock.calls.map(([e]) => e)
    expect(a.url).toBe('/stock/gestes/sortir/')
    expect(a.corps.installation).toBeNull()
    expect(a.corps.note).toBe('Dépannage')
    expect(a.corps.lignes).toEqual([{ produit: 1, quantite: 1 }, { produit: 2, quantite: 1 }])
    expect(b.cle).toBe(a.cle)
  })

  it('un geste gardé se dit en attente d’envoi, sans « Annuler » sur le panneau', async () => {
    deux()
    envoyer.mockResolvedValue({ etat: 'garde' })
    monter('/stock/mouvements?geste=sortir')
    await ajouter(1)
    fireEvent.click(screen.getByRole('button', { name: 'Sortir 1 article' }))
    const bandeau = await screen.findByRole('status')
    expect(bandeau.textContent).toContain('En attente d\'envoi')
    expect(bandeau.textContent).not.toContain('Annuler')
  })

  it('sans stock_magasin : aucune ligne du journal ne propose « Annuler »', async () => {
    monter('/stock/mouvements', ['stock_mouvement'])
    await waitFor(() => expect(screen.getByRole('table', { name: 'Mouvements' }).textContent).toContain('Panneau'))
    expect(screen.queryByRole('button', { name: /^Annuler/ })).toBeNull()
  })

  it('« Annuler » garde la même clé après un refus', async () => {
    envoyer.mockRejectedValue({ response: { data: { detail: 'Non.' } } })
    monter('/stock/mouvements')
    const [bouton] = await screen.findAllByRole('button', { name: /^Annuler/ })
    fireEvent.click(bouton)
    await screen.findByText('Impossible : Non.')
    fireEvent.click(bouton)
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(2))
    expect(envoyer.mock.calls[0][0].cle).toBeTruthy()
    expect(envoyer.mock.calls[1][0].cle).toBe(envoyer.mock.calls[0][0].cle)
  })

  it('la casse refuse 1,5 sans rien envoyer et dit le stock du lieu choisi', async () => {
    lectures.lieux.mockResolvedValue([{ id: 7, nom: 'Camionnette Karim' }])
    lectures.produits.mockResolvedValue({ results: [article(1, 'Câble A', {
      stock_par_emplacement: [{ emplacement_id: 1, is_principal: true, quantite: 4 }, { emplacement_id: 7, quantite: 2 }],
    })] })
    monter('/stock/mouvements?geste=casse&article=1')
    await waitFor(() => expect(screen.getByText('4 au dépôt aujourd\'hui.')).toBeTruthy())
    fireEvent.change(screen.getByLabelText('Lieu'), { target: { value: '7' } })
    expect(screen.getByText(/^2 à .*Karim aujourd'hui\.$/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Quantité'), { target: { value: '1,5' } })
    expect(screen.getByRole('button', { name: 'Déclarer la casse' }).disabled).toBe(true)
  })

  it('une section non servie ou en panne ne dit jamais « aucun »', async () => {
    lectures.aujourdhui.mockResolvedValue({ ...exempleContrat('stock', 'aujourdhui_stock'), a_charger: null, livraisons: null })
    lectures.produits.mockRejectedValue(new Error('x'))
    monter('/stock/mouvements?geste=charger')
    expect(await screen.findByText('Les chantiers à charger ne sont pas disponibles')).toBeTruthy()
    expect(screen.queryByText('Aucun chantier à charger')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Recevoir' }))
    expect(await screen.findByText('Les livraisons attendues ne sont pas disponibles.')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Réessayer' }).length).toBeGreaterThan(0)
  })

  it('exporte le journal avec tous les filtres affichés', async () => {
    exporterJournal.mockResolvedValue({ status: 202 })
    monter('/stock/mouvements?produit=1')
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter' }))
    await waitFor(() => expect(exporterJournal).toHaveBeenCalled())
    expect(exporterJournal.mock.calls[0][0]).toMatchObject({ produit: '1' })
    expect(exporterJournal.mock.calls[0][0].date_min).toBeTruthy()
  })

  it('suit les pages du catalogue et met l’unité (pas son identifiant) sur la ligne ajoutée', async () => {
    lectures.produits.mockImplementation(({ page }) => Promise.resolve(page === 1
      ? { results: [article(1, 'Câble A')], next: 'x' } : { results: [article(2, 'Câble B')], next: null }))
    monter('/stock/mouvements?geste=sortir')
    await ajouter(2)
    expect(screen.getByLabelText('Quantité de Câble B').closest('label').textContent).toBe('m')
  })

  it('un scan qui n’est pas un article le dit ; le retour propose « Annuler »', async () => {
    deux()
    lectures.aRendre.mockResolvedValue([{ installation: { id: 37, nom: 'Usine' },
      lignes: [{ produit_id: 1, nom: 'Câble A', unite: 'm', a_rendre: 2, emplacement: { id: 7, nom: 'Camionnette' } }] }])
    monter('/stock/mouvements?geste=rendre&chantier=37')
    fireEvent.click(await screen.findByRole('button', { name: 'Rendre 1 article' }))
    const bandeau = await screen.findByRole('status')
    expect(bandeau.textContent).toContain('Annuler')
    fireEvent.click(screen.getByRole('button', { name: 'Sortir' }))
    fireEvent.click(screen.getByRole('button', { name: 'Scanner un article' }))
    fireEvent.click(await screen.findByRole('button', { name: 'lire' }))
    expect(await screen.findByText('Code X1 : ce n\'est pas un article.')).toBeTruthy()
  })

  it('accorde « chargé » avec ce qui part', async () => {
    lectures.aCharger.mockResolvedValue({ ...charge, lignes: [{ ...charge.lignes[0], nom: 'Onduleur 6 kW', pret: false, quantite: 1 }] })
    monter('/stock/mouvements?geste=charger&chantier=41')
    expect(await screen.findByText(/marque aussi l'onduleur comme chargé\.$/)).toBeTruthy()
    envoyer.mockResolvedValue({ etat: 'envoye', donnees: { id: 5, lignes: [{}] } })
    fireEvent.click(screen.getByRole('button', { name: /^Charger 1 article/ }))
    expect((await screen.findByRole('status')).textContent).toContain('chargée · 1 article')
    expect(screen.getByRole('status').textContent).not.toContain('1 articles')
  })
})
