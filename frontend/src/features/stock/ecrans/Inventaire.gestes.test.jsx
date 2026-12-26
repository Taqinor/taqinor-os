/* global process */
// Les gestes de l'inventaire avec la vraie file d'envoi : sans réseau, conflit, création, catalogue, unités.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { Provider } from 'react-redux'
import Inventaire from './Inventaire'
import { ContexteStock } from '../coque/contexteCoque'
import { lectures, ecrire } from '../commun/api'
import { abandonner, lireEtat } from '../commun/fileEnvois'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../commun/api', async (o) => ({ ...(await o()), lectures: { lieux: vi.fn(), comptage: vi.fn(), produits: vi.fn(), journal: vi.fn() }, ecrire: vi.fn() }))
vi.mock('../../../hooks/useHasPermission', () => ({ useIsAdmin: () => true, useHasPermission: () => true }))

const FEUILLE = exempleContrat('installations', 'comptage_par_lieu')
const LIEU = exempleContrat('stock', 'lieux_stock').lieux[0]
const LIGNE = FEUILLE.lignes[0]
const PAS_COMPTEE = { compte: false, quantite_comptee: null, quantite_theorique: null, ecart: null, compte_par: '', compte_le: null }
const avec = (...champs) => ({ ...FEUILLE, lignes: champs.map((c, i) => ({ ...LIGNE, id: LIGNE.id + i, ...c })) })
const COMPTE = { statut: 'ok', compte: true, quantite_theorique: 9, quantite_comptee: 8, ecart: -1, raison: 'casse' }
const magasin = { getState: () => ({ auth: { user: { id: 7, company_id: 1 } } }), subscribe: () => () => {}, dispatch: () => {} }
const SANS_RESEAU = new Error('Network Error')

const monter = ({ telephone = false, url = `/stock/inventaire?comptage=${FEUILLE.id}`, file = true } = {}) => {
  const ecran = (
    <MemoryRouter initialEntries={[url]}>
      <ContexteStock.Provider value={{ telephone, placeSousTitre: null, placeAction: null, poserTitre: () => {} }}>
        <Inventaire />
      </ContexteStock.Provider>
    </MemoryRouter>
  )
  return render(file ? <Provider store={magasin}>{ecran}</Provider> : ecran)
}
const corps = (n) => ecrire.mock.calls[n][2]

beforeEach(() => {
  vi.clearAllMocks()
  lectures.lieux.mockResolvedValue([{ ...LIEU, comptage_en_cours: null }])
  lectures.comptage.mockResolvedValue(avec(PAS_COMPTEE))
  lectures.produits.mockResolvedValue({ results: [] })
  lectures.journal.mockResolvedValue({ results: [] })
  ecrire.mockResolvedValue({})
})
afterEach(async () => {
  for (const g of [...lireEtat().gardes, ...lireEtat().refuses]) await abandonner(g.cle)
})

describe('Inventaire : gestes', () => {
  it('après « Garder 4 », la case vaut 4 et l’écart est recalculé', async () => {
    lectures.comptage.mockResolvedValue(avec({ ...COMPTE, raison: '' }))
    ecrire.mockRejectedValueOnce({ response: { status: 409, data: { quantite_en_base: 4, quantite_saisie: 7 } } })
    monter({ telephone: true, file: false, url: `/stock/inventaire?comptage=${FEUILLE.id}&ligne=${LIGNE.id}` })
    await userEvent.click(await screen.findByRole('button', { name: 'Recompter' }))
    const caseNombre = screen.getByRole('textbox', { name: 'Quantité comptée' })
    await userEvent.type(caseNombre, '7')
    lectures.comptage.mockResolvedValue(avec({ ...COMPTE, quantite_comptee: 4, ecart: -5 }))
    await userEvent.click(screen.getByRole('button', { name: 'Garder 7 et continuer' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Garder 4' }))
    expect(caseNombre).toHaveValue('4')
    expect(await screen.findByText('Il en manque 5')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeEnabled()
    expect(ecrire).toHaveBeenCalledTimes(1)
  })

  it('sans réseau, deux corrections d’une ligne n’en font qu’une, avec le premier `compte_le_lu`', async () => {
    lectures.comptage.mockResolvedValue(avec(COMPTE))
    ecrire.mockRejectedValue(SANS_RESEAU)
    monter()
    for (const n of ['6', '5']) {
      await userEvent.click(await screen.findByRole('button', { name: /^Recompter : / }))
      await userEvent.type(screen.getByRole('textbox'), `${n}{Enter}`)
      await waitFor(() => expect(lireEtat().gardes.map((g) => g.corps.quantite_comptee)).toEqual([Number(n)]))
      await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull())
    }
    expect(lireEtat().gardes[0].corps.compte_le_lu).toBe(LIGNE.compte_le)
    expect(new Set(ecrire.mock.calls.map((c) => c[3])).size).toBe(1)
    expect(screen.getByText('Gardé, à envoyer')).toBeInTheDocument()
  })

  const AUTRE = { ...COMPTE, quantite_comptee: 3, ecart: -6, compte_le: '2026-12-28T11:00:00+01:00' }
  // La feuille servie reste l'ancienne jusqu'au retour du réseau : seul le refus doit la faire relire.
  const refuseAuRetour = async () => {
    await waitFor(() => expect(lireEtat().gardes).toHaveLength(1))
    lectures.comptage.mockResolvedValue(avec(AUTRE))
    ecrire.mockRejectedValue({ response: { status: 409, data: { detail: 'Déjà compté.' } } })
    window.dispatchEvent(new Event('online'))
  }

  it('au bureau, un refus au retour du réseau repose la question Garder ou Prendre', async () => {
    lectures.comptage.mockResolvedValue(avec(COMPTE))
    ecrire.mockRejectedValue(SANS_RESEAU)
    monter()
    await userEvent.click(await screen.findByRole('button', { name: /^Recompter : / }))
    await userEvent.type(screen.getByRole('textbox'), '6{Enter}')
    await refuseAuRetour()
    expect(await screen.findByText(/a compté 3 .*vous avez saisi 6/)).toBeInTheDocument()
    expect(screen.queryByText('Gardé, à envoyer')).toBeNull()
    ecrire.mockResolvedValue({})
    await userEvent.click(screen.getByRole('button', { name: 'Prendre 6' }))
    await waitFor(() => expect(lireEtat().refuses).toHaveLength(0))
    expect(ecrire.mock.calls.at(-1)[2]).toEqual({ quantite_comptee: 6, compte: true, compte_le_lu: AUTRE.compte_le })
  })

  it('au téléphone, un refus au retour du réseau repose la même question', async () => {
    lectures.comptage.mockResolvedValue(avec(COMPTE))
    ecrire.mockRejectedValue(SANS_RESEAU)
    monter({ telephone: true, url: `/stock/inventaire?comptage=${FEUILLE.id}&ligne=${LIGNE.id}` })
    await userEvent.click(await screen.findByRole('button', { name: 'Recompter' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Quantité comptée' }), '6')
    await userEvent.click(screen.getByRole('button', { name: 'Garder 6 et continuer' }))
    await refuseAuRetour()
    expect(await screen.findByText(/a compté 3 .*vous avez saisi 6/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Garder 3' }))
    await waitFor(() => expect(lireEtat().refuses).toHaveLength(0))
  })

  it('au bureau, « Garder 9 » ferme la case : la frappe jetée ne repart pas', async () => {
    lectures.comptage.mockResolvedValue(avec(COMPTE))
    ecrire.mockRejectedValueOnce({ response: { status: 409, data: { quantite_en_base: 9, quantite_saisie: 5 } } })
    monter({ file: false })
    await userEvent.click(await screen.findByRole('button', { name: /^Recompter : / }))
    await userEvent.type(screen.getByRole('textbox'), '5{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: 'Garder 9' }))
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(ecrire).toHaveBeenCalledTimes(1)
  })

  it('sans réseau, un écart pas encore connu n’est jamais « aucun »', async () => {
    ecrire.mockRejectedValue(SANS_RESEAU)
    monter()
    await userEvent.click(await screen.findByRole('button', { name: 'Compter le dernier ici' }))
    await userEvent.type(screen.getByRole('textbox'), '8{Enter}')
    expect(await screen.findByText('à calculer')).toBeInTheDocument()
    expect(screen.queryByText('aucun')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Écarts au retour du réseau' })).toBeInTheDocument()
  })

  it('« Appliquer » sans réseau n’est pas gardé et les raisons restent', async () => {
    lectures.comptage.mockResolvedValue(avec(COMPTE))
    ecrire.mockRejectedValue(SANS_RESEAU)
    monter()
    await userEvent.click(await screen.findByRole('button', { name: "Appliquer l'écart" }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(lireEtat().gardes).toHaveLength(0)
    expect(screen.getByRole('radio', { name: 'Cassé' })).toBeChecked()
  })

  it('au téléphone, feuille illisible sans réseau : le compte gardé se voit quand même', async () => {
    lectures.comptage.mockRejectedValue(SANS_RESEAU)
    monter({ telephone: true })
    expect(await screen.findByText('Tout est envoyé')).toBeInTheDocument()
    lectures.comptage.mockResolvedValue(avec(PAS_COMPTEE))
    act(() => { window.dispatchEvent(new Event('online')) })
    expect(await screen.findByRole('textbox', { name: 'Quantité comptée' })).toBeInTheDocument()
  })

  it('« Appliquer » attend la raison encore en route', async () => {
    lectures.comptage.mockResolvedValue(avec(COMPTE))
    let arriver
    ecrire.mockImplementation((methode) => (methode === 'patch' ? new Promise((ok) => { arriver = () => ok({ raison: 'perte' }) }) : Promise.resolve({})))
    monter()
    await userEvent.click(await screen.findByRole('radio', { name: 'Perdu ou volé' }))
    await userEvent.click(screen.getByRole('button', { name: "Appliquer l'écart" }))
    expect(ecrire.mock.calls.map(([m]) => m)).toEqual(['patch'])
    act(() => arriver())
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(2))
    expect(ecrire.mock.calls[1][0]).toBe('post')
  })

  it('au bureau, « 12,5 » reste affiché, est refusé en clair et ne part pas', async () => {
    monter({ file: false })
    await userEvent.click(await screen.findByRole('button', { name: 'Compter le dernier ici' }))
    await userEvent.type(screen.getByRole('textbox'), '12,5{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('Un nombre entier seulement')
    expect(screen.getByRole('textbox')).toHaveValue('12,5')
    expect(ecrire).not.toHaveBeenCalled()
  })

  it('crée la feuille remplie et démarrée ; revenue sans article, elle n’est pas ouverte', async () => {
    ecrire.mockResolvedValue({ id: FEUILLE.id, lignes: [] })
    monter({ url: '/stock/inventaire', file: false })
    await userEvent.click(await screen.findByRole('button', { name: 'Compter ce lieu' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('sans aucun article')
    expect(corps(0)).toEqual(expect.objectContaining({ emplacement: LIEU.id, avec_les_articles: true }))
    expect(lectures.comptage).not.toHaveBeenCalled()
  })

  it('409 à la création : « Reprendre ce comptage » mène à la feuille en cours', async () => {
    ecrire.mockRejectedValue({ response: { status: 409, data: { detail: 'Comptage commencé par Omar, 9 sur 12.' } } })
    lectures.lieux.mockResolvedValueOnce([{ ...LIEU, comptage_en_cours: null }])
      .mockResolvedValue([{ ...LIEU, comptage_en_cours: { id: FEUILLE.id, comptes: 9, total: 12 } }])
    monter({ telephone: true, url: '/stock/inventaire', file: false })
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(LIEU.nom) }))
    expect(await screen.findByRole('alert')).toHaveTextContent('commencé par Omar, 9 sur 12')
    await userEvent.click(screen.getByRole('link', { name: 'Reprendre ce comptage' }))
    await waitFor(() => expect(lectures.comptage).toHaveBeenCalledWith(String(FEUILLE.id)))
  })

  it('lit le catalogue jusqu’à la dernière page et dit les mètres', async () => {
    lectures.comptage.mockResolvedValue(avec({ ...COMPTE, quantite_theorique: 120, quantite_comptee: 115, ecart: -5, unite: 'm' }))
    lectures.produits.mockResolvedValueOnce({ next: 'p2', results: [] })
      .mockResolvedValue({ next: null, results: [{ id: LIGNE.produit, nom: 'Câble 6 mm²', nom_court: 'Câble 6 mm²', unite_stock: 'm' }] })
    monter({ file: false })
    expect(await screen.findByText('il en manque 5 m', { selector: '.st-inv__ecart strong' })).toBeInTheDocument()
    expect(screen.getByText('120 m')).toBeInTheDocument()
    expect(lectures.produits).toHaveBeenLastCalledWith({ page: 2, page_size: 200 })
  })
})

describe('Compter au téléphone : rejeu contre un vrai serveur', () => {
  const Ici = () => <p data-testid="ici">{useLocation().pathname}</p>
  const auTelephone = (url) => render(
    <Provider store={magasin}>
      <MemoryRouter initialEntries={[url]}>
        <ContexteStock.Provider value={{ telephone: true, placeSousTitre: null, placeAction: null, poserTitre: () => {} }}>
          <Inventaire />
        </ContexteStock.Provider>
        <Ici />
      </MemoryRouter>
    </Provider>)

  it('les sorties du téléphone mènent à l’accueil, jamais à la liste du bureau', async () => {
    const choix = auTelephone('/stock/inventaire')
    expect(screen.getByRole('link', { name: 'Revenir' })).toHaveAttribute('href', '/stock/aujourdhui')
    choix.unmount()
    auTelephone(`/stock/inventaire?comptage=${FEUILLE.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Finir plus tard' }))
    expect(screen.getByTestId('ici')).toHaveTextContent('/stock/aujourdhui')
  })

  it('un lieu à `peut_compter: false` n’est pas proposé, et un 403 se dit sur place', async () => {
    const libre = { ...LIEU, id: 1, nom: 'Camionnette 1', comptage_en_cours: null }
    lectures.lieux.mockResolvedValue([libre, { ...LIEU, id: 2, nom: 'Magasin annexe', comptage_en_cours: null, peut_compter: false }])
    ecrire.mockRejectedValue({ response: { status: 403, data: { detail: 'Vous ne comptez que votre camionnette.' } } })
    auTelephone('/stock/inventaire')
    await userEvent.click(await screen.findByRole('button', { name: /Camionnette 1/ }))
    expect(screen.queryByRole('button', { name: /Magasin annexe/ })).toBeNull()
    expect(await screen.findByRole('alert')).toHaveTextContent('Vous ne comptez que votre camionnette.')
    expect(screen.getByRole('heading', { name: 'Compter quel lieu ?' })).toBeInTheDocument()
  })

  it('quand tout est compté, la sortie s’appelle « Terminé »', async () => {
    lectures.comptage.mockResolvedValue(avec(COMPTE))
    auTelephone(`/stock/inventaire?comptage=${FEUILLE.id}`)
    expect(await screen.findByRole('button', { name: 'Terminé' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Finir plus tard' })).toBeNull()
  })

  it('sur un petit écran, le bouton principal reste au-dessus de la barre du bas', () => {
    // jsdom ne met rien en page : on tient la règle qui colle le pied au bas de la zone visible.
    const css = readFileSync(resolve(process.cwd(), 'src/styles/stock/88-compter-telephone-l5.css'), 'utf8')
    expect(css).toMatch(/\.st-tc > \.st-tc__bas \{[^}]*position: sticky;[^}]*bottom: -14px;/)
  })
})
