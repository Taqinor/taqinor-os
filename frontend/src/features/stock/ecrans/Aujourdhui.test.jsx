import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../commun/api', async (importer) => {
  const vrai = await importer()
  return { ...vrai, lectures: { ...vrai.lectures, aujourdhui: vi.fn() }, ecrire: vi.fn() }
})
import { ecrire, lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import points from '../../../../../backend/django_core/apps/stock/contract_samples/points_a_verifier.json'
import Aujourdhui from './Aujourdhui'

const SERVI = echantillon.exemple
const POINT = points.exemple.results[0]

let sous
function monter(donnees = SERVI) {
  lectures.aujourdhui.mockResolvedValue(donnees)
  sous = document.body.appendChild(document.createElement('div'))
  return render(
    <MemoryRouter><ContexteStock.Provider value={{ placeSousTitre: sous }}><Aujourdhui /></ContexteStock.Provider></MemoryRouter>)
}
const carte = (nom) => screen.findByRole('region', { name: nom })

beforeEach(() => { vi.clearAllMocks(); document.body.innerHTML = '' })

describe("Aujourd'hui", () => {
  it('écrit les lignes, le calcul servi et l’heure des chiffres', async () => {
    monter()
    const urgences = await carte('À faire, par urgence')
    for (const r of SERVI.en_retard) expect(urgences).toHaveTextContent(r.fournisseur)
    for (const c of SERVI.a_charger) expect(urgences).toHaveTextContent(c.installation.nom)
    const commander = await carte('À commander')
    for (const f of SERVI.a_commander.fournisseurs) for (const a of f.articles) expect(commander).toHaveTextContent(a.raison)
    expect(sous).toHaveTextContent('chiffres de')
    const n = SERVI.a_commander.fournisseurs.length
    expect(within(commander).getByRole('link', { name: n > 1 ? `Relire les ${n} commandes` : 'Relire la commande' })).toHaveAttribute('href', '/stock/achats')
  })

  it('mène au geste demandé', async () => {
    monter()
    await carte('À faire, par urgence')
    const [retard] = SERVI.en_retard
    expect(screen.getByRole('link', { name: 'Relancer' })).toHaveAttribute('href', `/stock/achats?commande=${retard.bon_commande_id}`)
  })

  it('règle un point avec le corps attendu et dit Enregistré', async () => {
    ecrire.mockResolvedValue({})
    monter({ ...SERVI, a_verifier: { total: 1, lignes: [{ ...POINT, type: 'sortie' }] } })
    fireEvent.click(await screen.findByRole('button', { name: 'Régler' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Enregistré')
    expect(ecrire).toHaveBeenCalledWith('post', `/stock/a-verifier/${POINT.id}/regler/`, { note: '', decision: null }, expect.any(String))
  })

  it('montre le refus du serveur sur la ligne', async () => {
    ecrire.mockRejectedValue({ response: { status: 409, data: { detail: 'Déjà réglé.' } } })
    monter({ ...SERVI, a_verifier: { total: 1, lignes: [{ ...POINT, type: 'sortie' }] } })
    fireEvent.click(await screen.findByRole('button', { name: 'Régler' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Déjà réglé.')
  })

  it('propose Réessayer quand la lecture échoue', async () => {
    lectures.aujourdhui.mockRejectedValueOnce(new Error('panne')).mockResolvedValue(SERVI)
    render(<MemoryRouter><Aujourdhui /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(lectures.aujourdhui).toHaveBeenCalledTimes(2))
    expect(await carte('À faire, par urgence')).toBeInTheDocument()
  })

  it('sans droit : ni bouton ni carte interdite', async () => {
    monter({ ...SERVI, droits: {}, a_commander: null, a_verifier: null, comptages: null, comptage_initial: null })
    await carte('À faire, par urgence')
    expect(screen.queryByRole('link', { name: 'Relancer' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'À commander' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'À vérifier' })).toBeNull()
  })

  it('avant la fin du premier comptage : aucun chiffre à commander', async () => {
    monter({ ...SERVI, comptage_initial: { comptes: 12, total: 64, fini: false } })
    const c = await carte('Le premier comptage')
    expect(c).toHaveTextContent('12 articles comptés sur 64')
    expect(within(c).getByRole('link', { name: 'Continuer le démarrage' })).toHaveAttribute('href', '/stock/demarrage')
    expect(screen.queryByRole('link', { name: /Relire/ })).toBeNull()
  })
})
