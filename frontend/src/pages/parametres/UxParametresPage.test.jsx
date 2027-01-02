import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* NTUX27 — écran /parametres/ux : moitié frontend d'un backend
   `apps.uxviews.UxParametres` déjà complet (singleton société, GET/PATCH
   `/uxviews/parametres/`). Couvre : chargement + pré-remplissage, bascule du
   partage d'équipe, retrait d'un rôle autorisé pré-sélectionné (MultiSelect),
   et le PATCH des seuls champs changés. */

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }))
vi.mock('../../api/axios', () => ({ default: api }))

const getRoles = vi.hoisted(() => vi.fn())
vi.mock('../../api/rolesApi', () => ({ default: { getRoles: (...a) => getRoles(...a) } }))

const toastError = vi.hoisted(() => vi.fn())
const toastSuccess = vi.hoisted(() => vi.fn())
vi.mock('../../ui/confirm', async (importOriginal) => ({
  ...(await importOriginal()),
  toast: { success: (...a) => toastSuccess(...a), error: (...a) => toastError(...a) },
}))

import { renderAvecAuth } from '../../test/renderAvecAuth'
import UxParametresPage from './UxParametresPage'
import config from '../../features/parametres/module.config.jsx'

const PARAMS = {
  duree_hover_peek_ms: 400, duree_undo_toast_s: 10,
  permettre_vues_partagees_equipe: true,
  roles_autorises_definir_defaut: [1],
  max_vues_par_utilisateur: 50, max_favoris_par_utilisateur: 30,
}
const ROLES = [{ id: 1, nom: 'Directeur' }, { id: 2, nom: 'Commercial' }]

const rendre = (auth = { role: 'admin', role_nom: 'Directeur', permissions: ['parametres_modifier'] }) =>
  renderAvecAuth(<UxParametresPage />, auth)

beforeEach(() => {
  api.get.mockReset().mockResolvedValue({ data: PARAMS })
  api.patch.mockReset().mockResolvedValue({ data: PARAMS })
  getRoles.mockReset().mockResolvedValue({ data: ROLES })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('UxParametresPage — NTUX27', () => {
  it('est routée sous /parametres ET présente dans la nav (Directeur/Admin)', () => {
    const route = config.routes.find((r) => r.path === '/parametres/ux')
    expect(route).toBeTruthy()
    expect(route.roles).toEqual(['responsable', 'admin'])
    const nav = config.nav.items.find((i) => i.to === '/parametres/ux')
    expect(nav).toBeTruthy()
    expect(nav.roles).toEqual(['responsable', 'admin'])
  })

  it('charge et pré-remplit les réglages + le rôle déjà autorisé', async () => {
    rendre()
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/uxviews/parametres/'))
    expect(await screen.findByDisplayValue('400')).toBeInTheDocument()
    expect(screen.getByDisplayValue('10')).toBeInTheDocument()
    expect(screen.getByDisplayValue('50')).toBeInTheDocument()
    expect(screen.getByDisplayValue('30')).toBeInTheDocument()
    // MultiSelect affiche le jeton du rôle pré-sélectionné SANS ouvrir le popover.
    expect(screen.getByText('Directeur')).toBeInTheDocument()
  })

  it('sans `parametres_modifier` : les valeurs se lisent, rien ne se change ni ne s’enregistre', async () => {
    rendre({ role: 'responsable', role_nom: 'Commercial responsable', permissions: ['crm_voir'] })
    expect(await screen.findByDisplayValue('400')).toBeDisabled()
    expect(screen.getByRole('switch', { name: /vues partagées/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    expect(screen.getByTestId('section-lecture-seule')).toBeInTheDocument()
  })

  it('enregistrer envoie un PATCH du seul champ changé', async () => {
    const user = userEvent.setup()
    rendre()
    await screen.findByDisplayValue('400')
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    await user.type(screen.getByDisplayValue('400'), '0')
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/uxviews/parametres/', { duree_hover_peek_ms: '4000' }))
    expect(toastSuccess).toHaveBeenCalled()
  })

  it('désactiver le partage d\'équipe puis enregistrer envoie false', async () => {
    const user = userEvent.setup()
    rendre()
    await screen.findByDisplayValue('400')
    await user.click(screen.getByLabelText("Autoriser les vues partagées d'équipe"))
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(api.patch).toHaveBeenLastCalledWith('/uxviews/parametres/', {
      permettre_vues_partagees_equipe: false,
    }))
  })

  it('retirer le rôle pré-sélectionné (jeton MultiSelect) vide la liste au PATCH', async () => {
    const user = userEvent.setup()
    rendre()
    await screen.findByDisplayValue('400')
    await user.click(screen.getByRole('button', { name: 'Retirer Directeur' }))
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(api.patch).toHaveBeenLastCalledWith('/uxviews/parametres/', {
      roles_autorises_definir_defaut: [],
    }))
  })

  it('modifier le seuil de vues max avant enregistrement', async () => {
    const user = userEvent.setup()
    rendre()
    await screen.findByDisplayValue('400')
    const champ = screen.getByLabelText('Nombre maximum de vues personnelles par utilisateur')
    await user.clear(champ)
    await user.type(champ, '75')
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(api.patch).toHaveBeenLastCalledWith('/uxviews/parametres/', {
      max_vues_par_utilisateur: '75',
    }))
  })

  it('échec du chargement : toast, jamais un crash', async () => {
    api.get.mockRejectedValue(new Error('boom'))
    rendre()
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Chargement des réglages UX impossible.'))
  })
})

describe('UxParametresPage — AERR56', () => {
  it('lecture des rôles rejetée : formulaire non proposé, aucun PATCH', async () => {
    const user = userEvent.setup()
    getRoles.mockReset().mockRejectedValueOnce(new Error('boom'))
    rendre()
    expect(await screen.findByText(/Réglages non chargés/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    expect(api.patch).not.toHaveBeenCalled()
    getRoles.mockResolvedValue({ data: ROLES })
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByDisplayValue('400')).toBeInTheDocument()
  })
})

describe('TP-39 UX : le résultat reste près du bouton', () => {
  it('succès puis réseau coupé', async () => {
    const user = userEvent.setup()
    rendre()
    await screen.findByDisplayValue('400')
    const partage = () => screen.getByLabelText("Autoriser les vues partagées d'équipe")
    await user.click(partage())
    api.patch.mockResolvedValueOnce({ data: { ...PARAMS, permettre_vues_partagees_equipe: false } })
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    expect(await screen.findByRole('button', { name: 'Enregistré !' })).toBeInTheDocument()
    await new Promise(r => setTimeout(r, 450)) // le bouton maison ignore un 2e clic
    api.patch.mockRejectedValue(new Error('Network Error'))
    await user.click(partage())
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Non enregistré, votre saisie est gardée.')
    expect(screen.getByDisplayValue('400')).toBeInTheDocument()
  })
})
