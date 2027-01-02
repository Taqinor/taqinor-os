import { vi } from 'vitest'
import { render } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router-dom'
import ConfirmProvider from '../providers/ConfirmProvider'

/* Harnais PARTAGÉ des tests de l'écran Paramètres › profil société
   (APAR16 diff, APAR38 droit d'écrire, APAR39 valeurs tapées) : les doubles de
   module et le rendu vivent ici une seule fois au lieu d'être recopiés dans
   chaque fichier de test (check_duplicats_litteraux).

   À importer AVANT tout autre module applicatif dans le fichier de test : les
   `vi.mock` ci-dessous sont enregistrés à l'évaluation de ce module. Toute API
   appelée au montage répond vide ; seul le profil (`definirProfil`) est réel,
   et `updateProfile` est un `vi.fn` dont chaque test fixe l'implémentation. */

const h = vi.hoisted(() => {
  const etat = { profil: {} }
  const updateProfile = vi.fn()
  const vide = () => Promise.resolve({ data: [] })
  // Un `vi.fn` par méthode, mémorisé : les tests peuvent espionner un appel.
  const apiProxy = (overrides = {}) => new Proxy(overrides, {
    get: (t, k) => {
      if (k in t) return t[k]
      if (k === 'then') return undefined
      if (typeof k === 'string') t[k] = vi.fn(vide)
      return t[k]
    },
  })
  return { etat, updateProfile, apiProxy }
})

vi.mock('../lib/monitoring', () => ({
  isMonitoringEnabled: () => false,
  initMonitoring: () => Promise.resolve(false),
  captureException: () => {},
  bindCompany: () => {},
}))
vi.mock('../api/parametresApi', () => ({
  default: h.apiProxy({
    getProfile: () => (h.etat.echecProfil
      ? Promise.reject({ response: { status: h.etat.echecProfil, data: { detail: 'Erreur interne.' } } })
      : Promise.resolve({ data: h.etat.profil })),
    updateProfile: (d) => h.updateProfile(d),
  }),
}))
vi.mock('../api/crmApi', () => ({ default: h.apiProxy() }))
vi.mock('../api/ventesApi', () => ({ default: h.apiProxy() }))
vi.mock('../api/installationsApi', () => ({ default: h.apiProxy() }))
vi.mock('../api/stockApi', () => ({ default: h.apiProxy() }))
vi.mock('../api/customFieldsApi', () => ({ default: h.apiProxy() }))
vi.mock('../features/stock/store/stockSlice', () => ({
  fetchCategories: () => ({ type: 'noop' }),
  fetchFournisseurs: () => ({ type: 'noop' }),
}))

import parametresReducer from '../features/parametres/store/parametresSlice'
import ParametresEntreprise from '../pages/parametres/ParametresEntreprise'

export const updateProfile = h.updateProfile

// Statut HTTP de la prochaine lecture du profil (null = lecture réussie).
export function echouerProfil(statut) {
  h.etat.echecProfil = statut
}

export function definirProfil(profil) {
  h.etat.profil = profil
}

// `auth` : tranche auth du store (rôle, role_nom, permissions) ; par défaut un
// admin hérité (palier admin, aucune permission fine servie).
// `route` : URL initiale du MemoryRouter (CCAT101 — `?onglet=devis`).
function creerStore(auth) {
  return configureStore({
    reducer: {
      parametres: parametresReducer,
      stock: (s = { categories: [], fournisseurs: [] }) => s,
      auth: (s = { user: { company_est_demo: false }, ...auth }) => s,
    },
  })
}

export function rendreParametresEntreprise(auth = { role: 'admin', permissions: [] }, route = '/?onglet=societe') {
  return render(
    <Provider store={creerStore(auth)}><MemoryRouter initialEntries={[route]}><ParametresEntreprise /></MemoryRouter></Provider>,
  )
}

// TP-19 — même écran derrière un routeur « data » (comme en production) : la
// garde de navigation y est active et le test pilote Retour / Avancer.
export function rendreParametresAvecRouteur(route = '/parametres?onglet=societe', auth = { role: 'admin', permissions: [] }) {
  const router = createMemoryRouter([
    { path: '/parametres', element: <ParametresEntreprise /> },
    { path: '/ailleurs', element: <p>Autre page</p> },
  ], { initialEntries: [route] })
  const rendu = render(
    <Provider store={creerStore(auth)}>
      <ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>
    </Provider>,
  )
  return { ...rendu, router }
}
