/* ASTK333 — les états « à dessiner plus tard » de Mouvements, Charger et Rendre qui manquaient. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import accueil from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import aCharger from '../../../../../backend/django_core/apps/stock/contract_samples/a_charger.json'
import gestes from '../../../../../backend/django_core/apps/stock/contract_samples/gestes_stock.json'
import journal from '../../../../../backend/django_core/apps/stock/contract_samples/journal_stock.json'
import lieux from '../../../../../backend/django_core/apps/stock/contract_samples/lieux_stock.json'
import { ContexteStock } from '../coque/contexteCoque'
import { heure } from '../commun/mots'
import ChargerTelephone from './ChargerTelephone'
import RendreTelephone from './RendreTelephone'
import Mouvements from './Mouvements'

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn() }))
vi.mock('../../../api/axios', () => ({ default: api }))

const clone = (v) => JSON.parse(JSON.stringify(v))
const bilan = gestes.autres_routes.bilan.reponse_200
const geste = journal.exemple.results[0]
const produit = {
  id: aCharger.exemple.lignes[0].produit_id, nom: aCharger.exemple.lignes[0].nom, unite_stock: 'u', rangement: 'A2',
  stock_par_emplacement: [
    { emplacement_id: 1, emplacement_nom: 'Dépôt principal', is_principal: true, quantite: 4 },
    { emplacement_id: 3, emplacement_nom: 'Camionnette Hamza', is_principal: false, quantite: 12 },
  ],
}
let lu
const servir = (url) => {
  const cle = Object.keys(lu).find((k) => url.includes(k))
  const v = cle ? lu[cle] : {}
  return v instanceof Error ? Promise.reject(v) : Promise.resolve({ data: clone(v) })
}
const envois = () => api.request.mock.calls.map(([c]) => c).filter((c) => c.url.endsWith('/gestes/rendre/'))
const panne = () => Object.assign(new Error('panne'), { response: { status: 500, data: {} } })
/* Ce que le serveur dit quand tout le prévu est déjà en camionnette. */
const toutCharge = () => ({ ...clone(aCharger.exemple), lignes: aCharger.exemple.lignes.map((l) => ({ ...l, quantite: 0 })) })
const rienARendre = () => ({ ...clone(bilan), lignes: bilan.lignes.map((l) => ({ ...l, rendu: l.a_rendre, a_rendre: 0 })) })

function ouvrir(Ecran, adresse, moi = 3) {
  const auth = { user: { id: moi, active_company_id: 1 }, permissions: ['stock_magasin'] }
  render(
    <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
      <MemoryRouter initialEntries={[adresse]}>
        <ContexteStock.Provider value={{}}><Ecran /></ContexteStock.Provider>
      </MemoryRouter>
    </Provider>,
  )
}
const charger = (moi) => ouvrir(ChargerTelephone, '/?chantier=41', moi)
const rendre = () => ouvrir(RendreTelephone, '/?chantier=37')
const bureau = (adresse = '/?geste=charger&chantier=41') => ouvrir(Mouvements, adresse)
const phrase = (re) => screen.findByText((_, n) => n.tagName === 'SPAN' && re.test(n.textContent))

beforeEach(() => {
  localStorage.clear()
  lu = {
    aujourdhui: clone(accueil.exemple), 'a-charger': clone(aCharger.exemple), bilan: clone(bilan), lieux: lieux.exemple,
    journal: journal.exemple, 'produits/': produit,
  }
  api.get.mockReset().mockImplementation(servir)
  api.request.mockReset().mockImplementation(() => Promise.resolve({ data: { ...clone(gestes.exemple), a_verifier: 0 } }))
})
afterEach(() => {
  act(() => { window.dispatchEvent(new Event('taqinor:auth-logout')) })
  cleanup()
})

describe('TelCharger', () => {
  it('déjà chargé par un collègue : qui, quand, et « Voir »', async () => {
    lu['a-charger'] = toutCharge()
    charger()
    expect(await phrase(new RegExp(`^${geste.par.nom} a chargé cette liste .*à ${heure(geste.date)}$`))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir' })).toHaveAttribute('href', '/stock/mouvements?chantier=41')
    expect(screen.queryByText(/prêts? sur/)).not.toBeInTheDocument()
    expect(screen.queryByText('Aucun article prêt')).not.toBeInTheDocument()
  })

  it('sans le droit de charger, la liste refusée (403) dit le droit, pas « ce chantier »', async () => {
    lu.aujourdhui.droits.charger = false
    lu['a-charger'] = Object.assign(new Error('403'), { response: { status: 403, data: { detail: 'Ce chantier n’est pas le vôtre.' } } })
    charger()
    expect(await screen.findByText(/ne permet pas de charger une camionnette/)).toBeInTheDocument()
    expect(screen.queryByText(/pas le vôtre/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument()
  })

  it('chargé par soi-même, ou journal illisible : aucun nom supposé', async () => {
    lu['a-charger'] = toutCharge()
    charger(geste.par.id)
    expect(await screen.findByText('Tout est déjà chargé pour ce chantier.')).toBeInTheDocument()
    await waitFor(() => expect(api.get.mock.calls.some(([u]) => u.includes('journal'))).toBe(true))
    expect(screen.queryByText(/a chargé cette liste/)).not.toBeInTheDocument()
    cleanup()
    lu.journal = panne()
    charger()
    expect(await screen.findByText('Tout est déjà chargé pour ce chantier.')).toBeInTheDocument()
    expect(screen.queryByText(/a chargé cette liste/)).not.toBeInTheDocument()
  })

  it('article qui manque : où en est sa commande, telle que servie', async () => {
    const l = lu['a-charger'].lignes[0]
    Object.assign(l, { manque: 1, au_depot: 0, reste_au_depot_apres: 0 })
    lu.aujourdhui.a_charger = [{
      ...clone(accueil.exemple.a_charger[0]), installation: aCharger.exemple.installation,
      manque: [{ produit_id: l.produit_id, nom_court: l.nom_court, quantite: 1, commande: 'non', arrivee_prevue: null, au_plus_tot: '2026-12-30' }],
    }]
    charger()
    expect(await screen.findByText(/^Pas encore commandé\. Commandé aujourd'hui, il arrive au plus tôt mercredi 30/)).toBeInTheDocument()
  })

  it('liste illisible : la phrase et « Réessayer », jamais un zéro', async () => {
    lu['a-charger'] = panne()
    charger()
    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
    expect(screen.queryByText(/\b0 prêt|sur 0\b/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Tout est déjà chargé|Aucun matériel prévu/)).not.toBeInTheDocument()
  })
})

describe('TelRendre', () => {
  beforeEach(() => {
    lu['produits/'] = { id: 12, nom: bilan.lignes[0].nom, unite_stock: 'u', rangement: 'A2' }
  })

  it('déjà rendu par un collègue', async () => {
    lu.bilan = rienARendre()
    rendre()
    expect(await phrase(new RegExp(`^${geste.par.nom} a rendu ce matériel .*à ${heure(geste.date)}$`))).toBeInTheDocument()
  })

  it('après validation : où ranger, et le chantier qui n’a plus rien à rendre', async () => {
    rendre()
    await userEvent.click(await screen.findByRole('button', { name: 'Bon' }))
    await userEvent.click(screen.getByRole('button', { name: /^Rendre 1 article/ }))
    expect(await screen.findByText('À ranger : 6 rails en A2')).toBeInTheDocument()
    expect(screen.getByText(`${bilan.installation.nom} : rien à rendre`)).toBeInTheDocument()
  })

  it('abîmé : « Combien sur les 6 ? », la part abîmée part à part', async () => {
    rendre()
    await userEvent.click(await screen.findByRole('button', { name: 'Abîmé' }))
    await userEvent.click(screen.getByRole('button', { name: /^Combien sur les 6 \?/ }))
    const champ = screen.getByRole('textbox', { name: 'Quantité' })
    await userEvent.clear(champ)
    await userEvent.type(champ, '2')
    await userEvent.click(screen.getByRole('button', { name: 'Garder cette quantité' }))
    await userEvent.click(screen.getByRole('button', { name: /^Rendre 1 article/ }))
    await waitFor(() => expect(envois()).toHaveLength(1))
    expect(envois()[0].data.lignes.map((l) => [l.etat, l.quantite])).toEqual([['abime', 2], ['bon', 4]])
  })

  it('il en revient plus : la phrase du serveur, et « Rendre quand même »', async () => {
    const refus = { code: 'depassement', detail: 'x', lignes: [{ produit_id: 12, message: 'Il ne restait que 6 à rendre.' }] }
    api.request.mockImplementationOnce(() => Promise.reject(Object.assign(new Error('409'), { response: { status: 409, data: refus } })))
    rendre()
    await userEvent.click(await screen.findByRole('button', { name: 'Bon' }))
    await userEvent.click(screen.getByRole('button', { name: /^Rendre 1 article/ }))
    expect(await screen.findByText(/Il ne restait que 6 à rendre\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /quand même/ })).toBeInTheDocument()
  })

  it('bilan illisible : « Réessayer », jamais « rien à rendre »', async () => {
    lu.bilan = panne()
    rendre()
    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText(/posé ou déjà rendu|Rien n’a été chargé/)).not.toBeInTheDocument()
  })
})

describe('Mouvements, panneau Charger', () => {
  beforeEach(() => {
    lu['produits/'] = { results: [produit], next: null }
  })

  it('au-delà du dépôt : où est le reste, et « Recevoir une commande »', async () => {
    lu['a-charger'].lignes[0].au_depot = 4
    bureau()
    expect(await screen.findByText('4 au dépôt · 12 camionnette Hamza')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Recevoir une commande' })).toHaveAttribute('href', '/stock/mouvements?geste=recevoir')
  })

  it('déjà chargé par un collègue', async () => {
    lu['a-charger'] = toutCharge()
    bureau()
    expect(await phrase(new RegExp(`^${geste.par.nom} a chargé cette liste .*à ${heure(geste.date)}$`))).toBeInTheDocument()
    expect(screen.queryByText(/Commencé par/)).not.toBeInTheDocument()
  })

  it('« Voir » ouvre le journal sur ce chantier', async () => {
    bureau('/?chantier=41')
    await waitFor(() => expect(api.get.mock.calls.some(([u, c]) => u.includes('journal') && c?.params?.installation === 41)).toBe(true))
  })

  it('liste à charger illisible : « Réessayer », aucune ligne ni zéro', async () => {
    lu['a-charger'] = panne()
    bureau()
    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Quantité de/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /0 article/ })).not.toBeInTheDocument()
  })
})
