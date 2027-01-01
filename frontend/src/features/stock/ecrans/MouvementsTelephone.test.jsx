import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { bonDePose, lectures } from '../commun/api'
import { preparer } from '../../../test/mouvementsStockHarness'
import config from '../module.config'
import MouvementsTelephone from './MouvementsTelephone'

vi.mock('../../pwa/BarcodeScanner', async () => (await import('../../../test/mouvementsStockMocks')).scanner)
vi.mock('../../../api/stockApi', async () => (await import('../../../test/mouvementsStockMocks')).stockApi)
vi.mock('../commun/useEnvois', async () => (await import('../../../test/mouvementsStockMocks')).envois)
vi.mock('../commun/api', async (original) => (await import('../../../test/mouvementsStockMocks')).api(original))

function Ailleurs() {
  const { pathname, search } = useLocation()
  return <p>arrivé : {pathname}{search}</p>
}
const monter = (adresse = '/stock/mouvements') => render(
  <MemoryRouter initialEntries={[adresse]}>
    <Routes>
      <Route path="/stock/mouvements" element={<MouvementsTelephone />} />
      <Route path="*" element={<Ailleurs />} />
    </Routes>
  </MemoryRouter>,
)
const servi = exempleContrat('stock', 'journal_stock')
const pose = { ...servi.results[0], cle: 'mouvement-900', genre: 'pose', date: '2026-12-26T17:20:00+01:00', annulee_par: null, annule_ligne: null }
const journal = { ...servi, results: [...servi.results, pose] }

beforeEach(() => { preparer(); lectures.journal.mockResolvedValue(journal) })

describe('Mouvements au téléphone', () => {
  it('le journal se lit en cartes, sans l’ancien écran ni aucun prix', async () => {
    monter()
    expect(screen.getByRole('heading', { level: 1, name: 'Mouvements' })).toBeTruthy()
    await screen.findByRole('button', { name: 'Voir le bon de pose' })
    expect(screen.queryByRole('table')).toBeNull()
    expect(document.querySelectorAll('.st-mvtel__carte')).toHaveLength(journal.results.length)
    expect(document.body.textContent).not.toMatch(/prix|MAD|DH/i)
    expect(screen.getByRole('link', { name: 'Voir par article ou par mois' }).getAttribute('href')).toBe('/stock/mouvements/detail')
  })

  it('« Voir le bon de pose » ouvre le PDF de la pose ; un refus se lit dans la carte', async () => {
    const onglet = { closed: false, location: '', close: vi.fn(), document: { write: vi.fn(), title: '' } }
    vi.spyOn(window, 'open').mockReturnValue(onglet)
    URL.createObjectURL = vi.fn(() => 'blob:bon')
    URL.revokeObjectURL = vi.fn()
    bonDePose.mockReset().mockResolvedValueOnce({ data: new Blob(['%PDF']) })
    monter()
    const bouton = await screen.findByRole('button', { name: 'Voir le bon de pose' })
    fireEvent.click(bouton)
    await waitFor(() => expect(onglet.location).toBe('blob:bon'))
    expect(bonDePose).toHaveBeenCalledWith(pose.installation.id, pose.date.slice(0, 10))
    bonDePose.mockRejectedValueOnce({ response: { status: 404, data: { detail: 'Aucune pose enregistrée ce jour-là pour ce chantier.' } } })
    fireEvent.click(bouton)
    expect(await within(bouton.closest('li')).findByRole('alert')).toBeTruthy()
  })

  it('filtre par genre, suite de la liste, article de l’adresse', async () => {
    lectures.journal.mockResolvedValue({ ...journal, next: 'suite' })
    monter('/stock/mouvements?article=9')
    fireEvent.click(await screen.findByRole('button', { name: 'Voir la suite' }))
    await waitFor(() => expect(lectures.journal).toHaveBeenLastCalledWith({ produit: '9', page: 2 }))
    fireEvent.click(screen.getByRole('button', { name: 'Retours' }))
    await waitFor(() => expect(lectures.journal).toHaveBeenLastCalledWith({ genre: 'retour', produit: '9', page: 1 }))
  })

  it('panne : dite, avec « Réessayer »', async () => {
    lectures.journal.mockRejectedValueOnce(new Error('coupé'))
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('button', { name: 'Voir le bon de pose' })).toBeTruthy()
  })

  it.each([
    ['geste=charger&chantier=41', '/stock/charger?chantier=41'],
    ['geste=rendre', '/stock/rendre'],
    ['geste=recevoir', '/stock/recevoir'],
    ['geste=sortir&article=9', '/stock/mouvements/detail?nouveau=1&produit=9'],
    ['nouveau=1', '/stock/mouvements/detail?nouveau=1'],
  ])('%s mène à son écran', async (demande, arrivee) => {
    monter(`/stock/mouvements?${demande}`)
    expect(await screen.findByText(`arrivé : ${arrivee}`)).toBeTruthy()
  })

  it('l’adresse est un écran de la maquette, au bureau comme au téléphone', () => {
    expect(config.routes.find((r) => r.path === '/stock/mouvements').plein).toBe(true)
  })
})
