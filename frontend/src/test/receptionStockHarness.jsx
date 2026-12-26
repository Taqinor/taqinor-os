/* eslint-disable react-refresh/only-export-components -- banc de test, jamais rechargé à chaud. */
/* Le banc commun des tests de Réception. Seul le transport est simulé (chaque fichier de test pose ses `vi.mock`) ;
   la file d'envoi, le magasin et les écrans sont réels. `banc` porte ce que le serveur simulé rend. */
import { useEffect } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { vi } from 'vitest'
import { documentContrat } from './fixtures/contractSamples'
import { ContexteStock } from '../features/stock/coque/contexteCoque'
import Reception from '../features/stock/ecrans/Reception'

export const PANNE = Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
export const COMMANDE = {
  id: 31, reference: 'CF-0031', fournisseur_nom: 'Atlas Solaire', statut: 'envoye', date_livraison_prevue: '2026-12-28',
  emplacement_destination: null,
  lignes: [{ id: 311, produit: 1, produit_nom: 'Panneau 710', produit_sku: 'PAN-710', quantite: 72, quantite_recue: 0 }],
}
export const BROUILLON = {
  id: 77, reference: 'REC-0077', statut: 'brouillon', date_creation: '2026-12-28T08:52:00Z',
  lignes: [{ id: 901, ligne_commande: 311, quantite: 70 }], abimes: [],
}
// Le trop reçu tel que le serveur le rend (échantillon) ; `reception` s'ajoute à la réponse de « recevoir ».
const SERVI = documentContrat('stock', 'envoi_fournisseur').reception_confirmer.cle_neuve
export const CONTRAT = documentContrat('stock', 'reception_abimes')
export const LU = CONTRAT.corps.modifiee_le_lu
export const PLUS_TARD = LU.replace('08:54', '08:57')
export const REFUS_409 = CONTRAT.correction.reponse_409.detail
const refus = () => Object.assign(new Error('409'), { response: { status: 409, data: { detail: REFUS_409 } } })

export const banc = {}
let personne = 100

function repartir(request, get) {
  localStorage.clear()
  Object.assign(banc, {
    commande: COMMANDE, receptions: [], reponseRecevoir: { brouillon_annule: true, abimes: [] }, articleEnPanne: false,
    enLigne: true, reseau: 'ok' /* 'perdu' : le serveur écrit, la réponse se perd ; 'coupe' */, inscrireRecue: false,
  })
  personne += 1
  request.mockReset()
  get.mockReset()
}

/* Le serveur simple : toute écriture réussit et rend `reponseRecevoir`. */
export function preparerBureau(request, get, toastError) {
  repartir(request, get)
  toastError.mockReset()
  request.mockImplementation((c) => Promise.resolve({ data: {
    id: 31, reception: { id: 90, reference: 'REC-0090' }, ...banc.reponseRecevoir,
    trop_recu: banc.reponseRecevoir.trop_recu ?? (c.data.receptions?.[0].quantite > 72 ? SERVI.trop_recu : []),
  } }))
  get.mockImplementation((url) => {
    const fiche = /receptions-fournisseur\/(\d+)\/$/.exec(url)
    if (fiche) return Promise.resolve({ data: banc.receptions.find((r) => r.id === Number(fiche[1])) })
    if (url.includes('/receptions-fournisseur/')) return Promise.resolve({ data: { results: banc.receptions } })
    if (url.includes('/bons-commande-fournisseur/32/')) return Promise.resolve({ data: { ...banc.commande, id: 32, reference: 'CF-0032' } })
    if (url.includes('/bons-commande-fournisseur/31/')) return Promise.resolve({ data: banc.commande })
    if (url.includes('/bons-commande-fournisseur/')) return Promise.resolve({ data: { results: [banc.commande] } })
    if (url.includes('/produits/?') || url.endsWith('/produits/')) return Promise.resolve({ data: { results: [{ id: 9, nom: 'Câble 6 mm²' }] } })
    if (banc.articleEnPanne) return Promise.reject(PANNE)
    return Promise.resolve({ data: { id: 1, nom: 'Panneau 710', quantite_stock: 148, quantite_disponible: 52, quantite_en_route: 72, stock_par_emplacement: [] } })
  })
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
}

export function brouillon(quantite, champs = {}) {
  return {
    id: 77, reference: 'REC-0077', statut: 'brouillon', created_by_username: 'omar', date_creation: LU, modifiee_le: LU,
    numero_bon: '', abimes: [], autres: [], lignes: [{ id: 901, ligne_commande: 311, quantite }], ...champs,
  }
}

const fiche = (id) => banc.receptions.find((r) => r.id === id)
/* Le serveur du contrat : créer, corriger (409 si la version lue n'est plus la sienne), recevoir. */
function servir({ method, url, data }) {
  if (banc.reseau === 'coupe') return Promise.reject(PANNE)
  const rendre = (d) => (banc.reseau === 'perdu' ? Promise.reject(PANNE) : Promise.resolve({ data: d }))
  const lignes = (l) => l.map((x, i) => ({ ...x, id: 900 + i }))
  if (method === 'patch') {
    const r = fiche(Number(/(\d+)\/$/.exec(url)[1]))
    if (data.modifiee_le_lu && data.modifiee_le_lu !== r.modifiee_le) return Promise.reject(refus())
    Object.assign(r, { lignes: lignes(data.lignes), numero_bon: data.numero_bon, autres: data.autres, modifiee_le: PLUS_TARD })
    return rendre({ ...r })
  }
  if (url.endsWith('/receptions-fournisseur/')) {
    const r = brouillon(data.lignes[0].quantite, { id: 80 + banc.receptions.length, modifiee_le: LU })
    banc.receptions.push(r)
    return rendre({ ...r })
  }
  if (url.endsWith('/recevoir/')) {
    const r = data.brouillon && fiche(data.brouillon)
    if (r && data.modifiee_le_lu !== r.modifiee_le) return Promise.reject(refus())
    if (banc.inscrireRecue) {
      banc.receptions.push(brouillon(data.receptions[0].quantite, { id: 200, reference: 'REC-0200', statut: 'confirme', date_creation: PLUS_TARD }))
    }
    return rendre({ reception: CONTRAT.exemple.reception, trop_recu: [], brouillon_annule: true, abimes: [] })
  }
  return rendre({})
}

export function preparerContrat(request, get, { inscrireRecue = false } = {}) {
  repartir(request, get)
  banc.inscrireRecue = inscrireRecue
  request.mockImplementation(servir)
  get.mockImplementation((url) => {
    const f = /receptions-fournisseur\/(\d+)\/$/.exec(url)
    if (f) return Promise.resolve({ data: structuredClone(fiche(Number(f[1]))) })
    if (url.includes('/receptions-fournisseur/')) return Promise.resolve({ data: { results: structuredClone(banc.receptions) } })
    if (url.includes('/bons-commande-fournisseur/31/')) return Promise.resolve({ data: COMMANDE })
    if (url.includes('/produits/?') || url.endsWith('/produits/')) return Promise.resolve({ data: { results: [{ id: 1, nom: 'Panneau 710' }, { id: 9, nom: 'Câble 6 mm²' }] } })
    return Promise.resolve({ data: { id: Number(/(\d+)\/$/.exec(url)?.[1] ?? 1), nom: 'Panneau 710', prix_achat: 'SECRET', stock_par_emplacement: [] } })
  })
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => banc.enLigne)
}

export async function ranger() {
  await act(async () => { window.dispatchEvent(new Event('taqinor:auth-logout')) })
  cleanup()
  vi.restoreAllMocks()
}

function Aller() {
  const navigate = useNavigate()
  useEffect(() => { banc.aller = navigate }, [navigate])
  return null
}
export function monter(Ecran = Reception, { url = '/stock/recevoir?commande=31', permissions = ['achats_receptionner'] } = {}) {
  const Vue = Ecran
  const user = { id: personne, username: 'omar', active_company_id: 1 }
  const store = configureStore({ reducer: { auth: () => ({ user, role: 'normal', permissions }) } })
  const sous = document.body.appendChild(document.createElement('div'))
  return render(
    <Provider store={store}><MemoryRouter initialEntries={[url]}>
      <ContexteStock.Provider value={{ placeSousTitre: sous, poserTitre: () => {} }}><Vue /><Aller /></ContexteStock.Provider>
    </MemoryRouter></Provider>,
  )
}

export const champBon = () => screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
export const ecrireBon = async (n) => { const c = await champBon(); await userEvent.clear(c); await userEvent.type(c, String(n)) }
export const bouton = (nom) => screen.getByRole('button', { name: nom })
export const boutonValider = () => bouton(/^Valider/)
export const boutonGarder = () => bouton('Garder en brouillon')
export const garder = () => userEvent.click(boutonGarder())
export const valider = () => userEvent.click(boutonValider())
export const tout = () => userEvent.click(bouton(/Tout est arrivé comme commandé/))
export const pasSurLaCommande = () => screen.findByText(/pas encore sur la commande\./)
export const retour = async () => {
  Object.assign(banc, { enLigne: true, reseau: 'ok' })
  await act(async () => { window.dispatchEvent(new Event('online')) })
}
