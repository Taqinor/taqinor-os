// QG5 — Tests du hook rôle/permission partagé. On vérifie que la règle
// combinée (code de permission ERP + role_nom en liste blanche) matche
// exactement la garde backend HasPermissionAndRole('stock_creer', 'Directeur',
// 'Commercial responsable') utilisée par QG4, dans les deux sens : autorisé
// et refusé.

import { describe, it, expect } from 'vitest'
import { renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import React from 'react'

import authReducer from '../features/auth/store/authSlice'
import useEstDirecteurSansStore from '../features/calepinage/useEstDirecteurSansStore'
import {
  useHasPermission,
  useHasRole,
  useEstDirecteur,
  useEstTechnicien,
  useIsAdmin,
  useIsAdminOrResponsable,
  useCanCreateProduit,
  useCanValiderVente,
  useCanLireInterventions,
  peutLireInterventions,
  useCanListFactures,
  useCanLireParcMonitoring,
  useCanLireEquipesCrm,
  useCanListAssignableUsers,
  useCanLireTableauDeBord,
  PRODUIT_CREATE_ROLES,
  VENTES_VALIDER_PERMISSION,
} from './useHasPermission'

function renderWithAuth({ role = 'normal', role_nom = null, permissions = [], user = { id: 1, portee: 'interne' } } = {}) {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        user,
        role,
        role_nom,
        permissions,
        isAuthenticated: true,
        loading: false,
      },
    },
  })
  const wrapper = ({ children }) => <Provider store={store}>{children}</Provider>
  return wrapper
}

describe('useHasPermission (QG5)', () => {
  it('autorise quand le code de permission ET le role_nom sont présents', () => {
    const wrapper = renderWithAuth({ role_nom: 'Directeur', permissions: ['stock_creer'] })
    const { result } = renderHook(
      () => useHasPermission('stock_creer', ['Directeur', 'Commercial responsable']),
      { wrapper }
    )
    expect(result.current).toBe(true)
  })

  it('refuse si le role_nom n’est pas dans la liste blanche', () => {
    const wrapper = renderWithAuth({ role_nom: 'Magasinier', permissions: ['stock_creer'] })
    const { result } = renderHook(
      () => useHasPermission('stock_creer', ['Directeur', 'Commercial responsable']),
      { wrapper }
    )
    expect(result.current).toBe(false)
  })

  it('refuse si le rôle est bon mais la permission ERP absente', () => {
    const wrapper = renderWithAuth({ role_nom: 'Directeur', permissions: [] })
    const { result } = renderHook(
      () => useHasPermission('stock_creer', ['Directeur', 'Commercial responsable']),
      { wrapper }
    )
    expect(result.current).toBe(false)
  })

  it('sans contrainte de rôle, seule la permission compte', () => {
    const wrapper = renderWithAuth({ role_nom: 'Peu importe', permissions: ['stock_voir'] })
    const { result } = renderHook(() => useHasPermission('stock_voir'), { wrapper })
    expect(result.current).toBe(true)
  })

  it('useCanCreateProduit reflète exactement la garde QG4 (Directeur + Commercial responsable)', () => {
    const directeur = renderWithAuth({ role_nom: 'Directeur', permissions: ['stock_creer'] })
    expect(renderHook(() => useCanCreateProduit(), { wrapper: directeur }).result.current).toBe(true)

    const commercial = renderWithAuth({ role_nom: 'Commercial responsable', permissions: ['stock_creer'] })
    expect(renderHook(() => useCanCreateProduit(), { wrapper: commercial }).result.current).toBe(true)

    const magasinier = renderWithAuth({ role_nom: 'Magasinier', permissions: ['stock_creer'] })
    expect(renderHook(() => useCanCreateProduit(), { wrapper: magasinier }).result.current).toBe(false)

    expect(PRODUIT_CREATE_ROLES).toEqual(['Directeur', 'Commercial responsable'])
  })
})

// VX199 — test d'ALIGNEMENT front↔back : la garde des actions ventes sensibles
// (accepter/refuser un devis, émettre une facture) est le code ERP fin
// `ventes_valider` côté backend (HasPermissionOrLegacy). Le front DOIT cacher
// l'affordance avec exactement ce code. Ce test échoue si la constante front
// diverge du code backend attendu.
describe('useCanValiderVente (VX199)', () => {
  it('la constante front est exactement le code backend ventes_valider', () => {
    expect(VENTES_VALIDER_PERMISSION).toBe('ventes_valider')
  })

  it('un rôle « lecture + une écriture » (sans ventes_valider) ne peut PAS valider', () => {
    // Exactement le compte que la garde grossière laissait passer par erreur :
    // il détient une écriture (crm_creer, ventes_creer) mais pas ventes_valider.
    const commercial = renderWithAuth({
      role_nom: 'Commercial',
      permissions: ['crm_voir', 'crm_creer', 'ventes_voir', 'ventes_creer'],
    })
    expect(renderHook(() => useCanValiderVente(), { wrapper: commercial }).result.current).toBe(false)
  })

  it('un rôle porteur de ventes_valider peut valider', () => {
    const valideur = renderWithAuth({
      role_nom: 'Valideur',
      permissions: ['ventes_voir', 'ventes_valider'],
    })
    expect(renderHook(() => useCanValiderVente(), { wrapper: valideur }).result.current).toBe(true)
  })
})

// ARC47 — le gating par palier machine (state.auth.role) passe désormais par
// useHasRole ; on vérifie la parité stricte avec l'ancien `role === X`.
describe('useHasRole (ARC47)', () => {
  it('autorise quand le palier courant est dans la liste blanche', () => {
    const wrapper = renderWithAuth({ role: 'admin' })
    expect(renderHook(() => useHasRole(['admin']), { wrapper }).result.current).toBe(true)
  })

  it('refuse quand le palier courant est hors liste', () => {
    const wrapper = renderWithAuth({ role: 'normal' })
    expect(renderHook(() => useHasRole(['admin']), { wrapper }).result.current).toBe(false)
  })

  it('gère une liste multi-palier (responsable OU admin)', () => {
    const resp = renderWithAuth({ role: 'responsable' })
    expect(renderHook(() => useHasRole(['responsable', 'admin']), { wrapper: resp }).result.current).toBe(true)
    const norm = renderWithAuth({ role: 'normal' })
    expect(renderHook(() => useHasRole(['responsable', 'admin']), { wrapper: norm }).result.current).toBe(false)
  })

  it('useIsAdmin / useIsAdminOrResponsable reflètent les paliers', () => {
    const admin = renderWithAuth({ role: 'admin' })
    expect(renderHook(() => useIsAdmin(), { wrapper: admin }).result.current).toBe(true)
    expect(renderHook(() => useIsAdminOrResponsable(), { wrapper: admin }).result.current).toBe(true)

    const resp = renderWithAuth({ role: 'responsable' })
    expect(renderHook(() => useIsAdmin(), { wrapper: resp }).result.current).toBe(false)
    expect(renderHook(() => useIsAdminOrResponsable(), { wrapper: resp }).result.current).toBe(true)

    const norm = renderWithAuth({ role: 'normal' })
    expect(renderHook(() => useIsAdmin(), { wrapper: norm }).result.current).toBe(false)
    expect(renderHook(() => useIsAdminOrResponsable(), { wrapper: norm }).result.current).toBe(false)
  })
})

describe('useCanListFactures (ERR-ASEC11-LECTURE-FACTURES)', () => {
  const peut = (auth) => renderHook(() => useCanListFactures(), { wrapper: renderWithAuth(auth) }).result.current

  it('refuse Commercial terrain et Admin RH (aucun ventes_voir)', () => {
    expect(peut({ role_nom: 'Commercial terrain', permissions: ['visites_voir', 'visites_creer'] })).toBe(false)
    expect(peut({ role: 'responsable', role_nom: 'Admin RH', permissions: ['rh_voir', 'paie_gerer'] })).toBe(false)
  })

  it('autorise un rôle portant ventes_voir, le palier admin et le compte hérité', () => {
    expect(peut({ role_nom: 'Commercial', permissions: ['ventes_voir'] })).toBe(true)
    // ADVS23 — `LectureVentes` : un code du module suffit, pas seulement ventes_voir.
    expect(peut({ role_nom: 'Caissier', permissions: ['encaisser'] })).toBe(true)
    expect(peut({ role_nom: 'Rédacteur', permissions: ['ventes_creer'] })).toBe(true)
    expect(peut({ role: 'admin', role_nom: 'Directeur', permissions: [] })).toBe(true)
    expect(peut({ role: 'responsable', role_nom: null, permissions: [] })).toBe(true)
  })
})

// ADRG122 — `LectureDuModule` sur les interventions (`ma-tournee`) : un code du
// module `installations`, sinon 403. Codes des rôles livrés : registre
// (apps/roles/permissions_registre.py).
describe('useCanLireInterventions (ADRG122)', () => {
  const peut = (auth) => renderHook(() => useCanLireInterventions(), { wrapper: renderWithAuth(auth) }).result.current

  it('refuse les rôles sans code du module : Commercial (malgré ventes_voir), Commercial responsable, terrain, Admin Ventes, Admin RH', () => {
    expect(peut({ role_nom: 'Commercial', permissions: ['crm_voir', 'crm_creer', 'ventes_voir', 'sav_voir', 'equipement_voir'] })).toBe(false)
    expect(peut({ role: 'responsable', role_nom: 'Commercial responsable', permissions: ['crm_voir', 'ventes_voir', 'users_voir'] })).toBe(false)
    expect(peut({ role_nom: 'Commercial terrain', permissions: ['visites_voir', 'visites_creer'] })).toBe(false)
    expect(peut({ role: 'responsable', role_nom: 'Admin Ventes', permissions: ['ventes_creer', 'stock_voir', 'users_voir'] })).toBe(false)
    expect(peut({ role: 'responsable', role_nom: 'Admin RH', permissions: ['rh_voir', 'paie_gerer', 'users_voir'] })).toBe(false)
  })

  it('autorise tout code du module, pas seulement installation_voir', () => {
    expect(peut({ role_nom: 'Technicien', permissions: ['installation_voir', 'installation_gerer', 'intervention_gerer', 'sav_voir'] })).toBe(true)
    expect(peut({ role_nom: 'Viewer', permissions: ['crm_voir', 'installation_voir'] })).toBe(true)
    for (const code of ['installation_gerer', 'installation_export', 'intervention_gerer', 'technicien_assign', 'approuver_demande_achat']) {
      expect(peut({ role_nom: 'Rôle sur mesure', permissions: [code] })).toBe(true)
    }
  })

  it('palier admin et compte hérité sans rôle fin passent, comme côté serveur', () => {
    expect(peut({ role: 'admin', role_nom: 'Directeur', permissions: ['roles_gerer'] })).toBe(true)
    expect(peut({ role: 'normal', role_nom: null, permissions: [] })).toBe(true)
    expect(peut({ role: 'responsable', role_nom: null, permissions: [] })).toBe(true)
    // Rôle fin vide de tout code : ni hérité, ni lecteur du module.
    expect(peut({ role_nom: 'Rôle vide', permissions: [] })).toBe(false)
  })

  it('profil pas encore servi par /auth/me/ (état posé par la connexion) : non, même pour un futur Technicien', () => {
    // `setCredentials` après `/token/` : `{ username }`, palier normal, ni rôle fin ni code, pas de `portee`.
    expect(peut({ user: { username: 'tech' } })).toBe(false)
    expect(peut({ user: null })).toBe(false)
    expect(peutLireInterventions(null)).toBe(false)
    expect(peutLireInterventions({ user: { id: 7 } })).toBe(false)
    // Le même compte une fois son profil servi : compte hérité → oui.
    expect(peutLireInterventions({ user: { id: 7, portee: 'interne' } })).toBe(true)
  })

  it('compte portail : non (route interne, `IsAnyRole`)', () => {
    expect(peut({ user: { id: 5, portee: 'portail_client' }, role_nom: null, permissions: [] })).toBe(false)
    expect(peut({ user: { id: 5, portee: 'portail_client' }, role_nom: 'Technicien', permissions: ['installation_voir'] })).toBe(false)
  })
})

// ERR-ACC-ACCUEIL-403-LECTEUR : l'accueil ne monte pas (n'appelle pas) les cartes
// dont l'endpoint est gardé `IsResponsableOrAdmin` pour un rôle qu'il refuse.
describe('useCanLireParcMonitoring / useCanLireEquipesCrm (ERR-ACC-ACCUEIL-403-LECTEUR)', () => {
  const VIEWER = { role: 'normal', role_nom: 'Viewer', permissions: ['crm_voir', 'ventes_voir', 'stock_voir'] }
  const parc = (auth) => renderHook(() => useCanLireParcMonitoring(), { wrapper: renderWithAuth(auth) }).result.current
  const equipes = (auth) => renderHook(() => useCanLireEquipesCrm(), { wrapper: renderWithAuth(auth) }).result.current

  it('useCanListAssignableUsers : Lecteur et Technicien non, Commercial et légacy responsable oui', () => {
    const assignables = (auth) => renderHook(() => useCanListAssignableUsers(),
      { wrapper: renderWithAuth(auth) }).result.current
    expect(assignables(VIEWER)).toBe(false)
    expect(assignables({ role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir', 'sav_gerer'] })).toBe(false)
    expect(assignables({ role: 'normal', role_nom: 'Commercial', permissions: ['crm_voir', 'crm_creer', 'crm_modifier'] })).toBe(true)
    expect(assignables({ role: 'responsable', permissions: [] })).toBe(true)
  })
  it('Lecteur (que des *_voir) : ni parc ni équipes (le serveur répond 403)', () => {
    expect(parc(VIEWER)).toBe(false)
    expect(equipes(VIEWER)).toBe(false)
  })
  // ERR-ACC-SIDEBAR-CO2-403 — co2-fleet relève du module `sav` : le Commercial
  // système porte `sav_voir` (COMMERCIAL_PERMISSIONS), d'où le parc.
  it('Commercial (écriture crm + sav_voir) : parc et équipes', () => {
    const c = { role: 'normal', role_nom: 'Commercial', permissions: ['crm_voir', 'crm_creer', 'sav_voir'] }
    expect(parc(c)).toBe(true)
    expect(equipes(c)).toBe(true)
  })
  it("rôle d'écriture hors modules crm et sav (Commercial terrain) : ni parc ni équipes", () => {
    const t = { role: 'normal', role_nom: 'Commercial terrain', permissions: ['visites_creer'] }
    expect(parc(t)).toBe(false)
    expect(equipes(t)).toBe(false)
  })
  it('palier admin et compte hérité responsable : oui ; hérité normal : non', () => {
    expect(parc({ role: 'admin', role_nom: 'Directeur', permissions: [] })).toBe(true)
    expect(equipes({ role: 'admin', role_nom: 'Directeur', permissions: [] })).toBe(true)
    expect(equipes({ role: 'responsable', role_nom: null, permissions: [] })).toBe(true)
    expect(parc({ role: 'normal', role_nom: null, permissions: [] })).toBe(false)
  })
  it('ERR-ACC-SIDEBAR-CO2-403 — Admin Ventes (responsable, aucun code sav) : pas de parc', () => {
    const av = { role: 'responsable', role_nom: 'Admin Ventes', permissions: ['crm_creer', 'ventes_creer', 'stock_voir'] }
    expect(parc(av)).toBe(false)
    expect(parc({ ...av, permissions: [...av.permissions, 'equipement_voir'] })).toBe(true)
  })
  // ATST59 — `custom_object.<code>.gerer` est hors registre : aucun palier côté serveur (ATST13).
  it('rôle custom_object seul : ni parc ni équipes (le serveur répond 403)', () => {
    const o = { role: 'normal', role_nom: 'Rôle objet', permissions: ['custom_object.chantier_x.gerer', 'crm_voir', 'sav_voir'] }
    expect(parc(o)).toBe(false)
    expect(equipes(o)).toBe(false)
  })
})

// ADRG120 — `reporting/dashboard/` (ADRG70) : responsable + `reporting_*` + lecture des ventes.
describe('useCanLireTableauDeBord (ADRG120)', () => {
  const lire = (auth) => renderHook(() => useCanLireTableauDeBord(), { wrapper: renderWithAuth(auth) }).result.current
  it('useCanLireTableauDeBord : Technicien et Lecteur non, Commercial oui', () => {
    expect(lire({ role: 'normal', role_nom: 'Technicien',
      permissions: ['installation_voir', 'installation_modifier', 'sav_voir', 'sav_creer', 'reporting_voir'] })).toBe(false)
    expect(lire({ role: 'normal', role_nom: 'Viewer',
      permissions: ['crm_voir', 'ventes_voir', 'reporting_voir'] })).toBe(false)
    expect(lire({ role: 'normal', role_nom: 'Commercial',
      permissions: ['crm_voir', 'crm_creer', 'ventes_voir', 'ventes_creer', 'reporting_voir'] })).toBe(true)
  })
  it('palier admin et compte hérité responsable : oui ; hérité normal : non', () => {
    expect(lire({ role: 'admin', role_nom: 'Directeur', permissions: [] })).toBe(true)
    expect(lire({ role: 'responsable' })).toBe(true)
    expect(lire({ role: 'normal' })).toBe(false)
  })
})

// D-CHL5-95 — les deux lectures de l'écran (avec ou sans <Provider>) rendent la MÊME réponse.
describe.each([
  ['useEstDirecteur', useEstDirecteur],
  ['useEstDirecteurSansStore', useEstDirecteurSansStore],
])('%s (APOD2)', (_nom, useLecture) => {
  const lire = (etat) => renderHook(() => useLecture(), { wrapper: renderWithAuth(etat) }).result.current

  it('Directeur : son rôle porte le droit dédié', () => {
    expect(lire({ role: 'admin', role_nom: 'Directeur', permissions: ['roles_gerer', 'passe_outre_directeur'] })).toBe(true)
  })
  it('Administrateur qui lit le journal : non', () => {
    expect(lire({ role: 'admin', role_nom: 'Administrateur', permissions: ['roles_gerer', 'journal_activite_voir'] })).toBe(false)
  })
  it('propriétaire hérité sans rôle fin : oui ; responsable hérité : non', () => {
    expect(lire({ role: 'admin', role_nom: null })).toBe(true)
    expect(lire({ role: 'responsable', role_nom: null })).toBe(false)
  })
  it('superuser : toujours, quel que soit son rôle (règle du serveur)', () => {
    expect(lire({ role: 'admin', role_nom: 'Administrateur', permissions: [], user: { is_superuser: true } })).toBe(true)
    expect(lire({ role: 'normal', role_nom: 'Commercial', permissions: [], user: { is_superuser: true } })).toBe(true)
  })
})

it.each([[false, true], [true, false]])('compte au rôle Technicien, super-administrateur %s : traité en technicien %s', (is_superuser, attendu) => {
  const wrapper = renderWithAuth({ role: is_superuser ? 'admin' : 'normal', role_nom: 'Technicien', user: { is_superuser } })
  expect(renderHook(() => useEstTechnicien(), { wrapper }).result.current).toBe(attendu)
})

it('super-administrateur : crée un produit comme un Directeur, comme au serveur', () => {
  const lire = (user) => renderHook(() => useCanCreateProduit(), {
    wrapper: renderWithAuth({ role: 'admin', role_nom: 'Administrateur', permissions: ['stock_creer'], user }),
  }).result.current
  expect(lire({ is_superuser: true })).toBe(true)
  expect(lire({ is_superuser: false })).toBe(false)
})
