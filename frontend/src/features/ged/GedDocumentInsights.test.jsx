import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

/* WIR70 — le panneau Détails charge la timeline et le rapport ACL d'un
   document, et exporte l'ACL en CSV. */

const H = vi.hoisted(() => ({
  getTimeline: vi.fn(() => Promise.resolve({
    data: [{ evenement: 'creation', message: 'Document créé', utilisateur: 'reda', created_at: '2026-07-18T09:00:00Z' }],
  })),
  // ERR-QAH-GED-DETAILS-CRASH-PERMISSIONS — le backend réel renvoie
  // `{"lignes":[…]}` (ni tableau, ni paginé), pas un tableau brut.
  getPermissionsEffectives: vi.fn(() => Promise.resolve({
    data: { lignes: [{ type: 'utilisateur', id: 5, label: 'Sami', niveau: 'lecture', source: 'heritage_dossier', voit: true },
      { type: 'utilisateur', id: 6, label: 'Nora', niveau: null, source: 'aucune', voit: true },
      { type: 'utilisateur', id: 7, label: 'Omar', niveau: null, source: 'aucune', voit: false }] },
  })),
  exportCsv: vi.fn(() => Promise.resolve({ data: 'csv,content' })),
  toggleFavori: vi.fn(() => Promise.resolve({ data: { favori: true } })),
  // WIR163 — gestion des droits AclGed (accorder/révoquer).
  getAcls: vi.fn(() => Promise.resolve({
    data: [{ id: 7, utilisateur_nom: 'sami', role_nom: null, niveau: 'lecture' }],
  })),
  createAcl: vi.fn(() => Promise.resolve({ data: { id: 8 } })),
  deleteAcl: vi.fn(() => Promise.resolve({ data: null })),
  getUsers: vi.fn(() => Promise.resolve({
    data: [{ id: 5, username: 'sami' }, { id: 6, username: 'reda' }],
  })),
  getRoles: vi.fn(() => Promise.resolve({ data: [{ id: 1, nom: 'RH' }] })),
  // XGED15 — chatter générique (FG7), consommé via ChatterWidget/recordsApi.
  getComments: vi.fn(() => Promise.resolve({ data: [] })),
}))
vi.mock('../../api/gedApi', () => ({
  default: {
    getTimeline: H.getTimeline,
    getPermissionsEffectives: H.getPermissionsEffectives,
    exportPermissionsEffectivesCsv: H.exportCsv,
    toggleFavoriDocument: H.toggleFavori,
    getAcls: H.getAcls,
    createAcl: H.createAcl,
    deleteAcl: H.deleteAcl,
    getUsers: H.getUsers,
  },
}))
vi.mock('../../api/rolesApi', () => ({
  default: { getRoles: H.getRoles },
}))
vi.mock('../../api/recordsApi', () => ({
  default: { getComments: H.getComments, createComment: vi.fn(), deleteComment: vi.fn() },
}))

import GedDocumentInsights from './GedDocumentInsights'

const doc = { id: 42, nom: 'Contrat.pdf', favori: false }
// ADRG80 — écrire une ACL suit `ged_gouvernance` : compte hérité au palier
// admin par défaut (repli `HasPermissionOrLegacy`), Commercial à la demande.
const AUTH_ADMIN = { user: { username: 'reda', role: 'admin' }, role: 'admin' }
const renderPanel = (auth = AUTH_ADMIN) => {
  const store = configureStore({ reducer: { auth: () => auth } })
  return render(
    <Provider store={store}>
      <ThemeProvider>
        <ConfirmProvider>
          <GedDocumentInsights document={doc} onClose={() => {}} />
        </ConfirmProvider>
      </ThemeProvider>
    </Provider>,
  )
}

beforeEach(() => Object.values(H).forEach((f) => f.mockClear()))
afterEach(() => cleanup())

describe('WIR70 GedDocumentInsights', () => {
  it('DT-25 — « Détails » en français : ni code technique, ni mot anglais', async () => {
    H.getTimeline.mockResolvedValueOnce({ data: [
      { evenement: 'nouvelle_version', message: 'Version 2', created_at: '2026-07-18T09:00:00Z' },
      { evenement: 'verrou_avertissement_pose', message: '', created_at: '2026-07-18T09:00:00Z' },
    ] })
    renderPanel()
    expect(await screen.findByText('Nouvelle version')).toBeInTheDocument()
    expect(screen.getByText('Avertissement posé')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Historique' })).toBeInTheDocument()
    expect(screen.queryByText(/timeline|[a-z]_[a-z]/i)).not.toBeInTheDocument()
  })

  it('étoile pleine pour un favori à la réouverture', async () => {
    H.toggleFavori.mockResolvedValueOnce({ data: { favori: false } })
    const store = configureStore({ reducer: { auth: () => ({ user: { username: 'reda', role: 'admin' } }) } })
    render(
      <Provider store={store}>
        <ThemeProvider>
          <GedDocumentInsights document={{ ...doc, favori: true }} onClose={() => {}} />
        </ThemeProvider>
      </Provider>,
    )
    const etoile = await screen.findByRole('button', { name: 'Retirer des favoris' })
    await userEvent.click(etoile)
    expect(H.toggleFavori).toHaveBeenCalledWith(42, false)
    expect(await screen.findByRole('button', { name: 'Ajouter aux favoris' })).toBeInTheDocument()
  })

  it('charge la timeline du document', async () => {
    renderPanel()
    await waitFor(() => expect(H.getTimeline).toHaveBeenCalledWith(42))
    expect(await screen.findByText('Document créé')).toBeInTheDocument()
  })

  it('affiche le rapport ACL et exporte en CSV', async () => {
    const user = userEvent.setup()
    // jsdom : stub des API de téléchargement.
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
    globalThis.URL.revokeObjectURL = vi.fn()
    renderPanel()
    await waitFor(() => expect(H.getPermissionsEffectives).toHaveBeenCalledWith(42))
    await user.click(screen.getByRole('tab', { name: /Accès/ }))
    expect(await screen.findByText('Sami')).toBeInTheDocument()
    expect(screen.getByText('Hérité du dossier')).toBeInTheDocument()
    fireEvent.click(screen.getByText('CSV'))
    await waitFor(() => expect(H.exportCsv).toHaveBeenCalledWith(42))
  })

  it('liste les droits directs et retire une entrée (WIR163)', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('tab', { name: /Accès/ }))
    expect(await screen.findByText('sami')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Retirer ce droit/ }))
    // AERR185 — confirmation nommée ; Confirmer ⇒ un appel.
    const boite = await screen.findByRole('alertdialog')
    expect(within(boite).getByText(/sami/)).toBeInTheDocument()
    await user.click(within(boite).getByRole('button', { name: 'Retirer' }))
    await waitFor(() => expect(H.deleteAcl).toHaveBeenCalledWith(7))
    await waitFor(() => expect(H.getAcls).toHaveBeenCalledTimes(2))
  })

  it('AERR185 — Annuler le retrait d’un droit n’appelle pas deleteAcl', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('tab', { name: /Accès/ }))
    await screen.findByText('sami')
    await user.click(screen.getByRole('button', { name: /Retirer ce droit/ }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Annuler' }))
    expect(H.deleteAcl).not.toHaveBeenCalled()
  })

  it('accorde un nouveau droit depuis le formulaire de gestion (WIR163)', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('tab', { name: /Accès/ }))
    await screen.findByText('sami')
    await user.click(screen.getByRole('combobox', { name: /Choisir un utilisateur/ }))
    await user.click(await screen.findByText('reda'))
    // Nom exact : le regex /Ajouter/ matchait AUSSI le bouton favori
    // (aria-label « Ajouter aux favoris » quand `doc.favori` est faux).
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))
    await waitFor(() => expect(H.createAcl).toHaveBeenCalledWith({
      document: 42, utilisateur: 6, niveau: 'lecture', herite: true,
    }))
  })

  it.each([['Annuler', 0], ['Réserver', 1]])('le premier droit ferme le document aux autres : dit avant, avec les noms (%s)', async (choix, ajouts) => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('tab', { name: /Accès/ }))
    await screen.findByText('Nora')
    await user.click(screen.getByRole('combobox', { name: /Choisir un utilisateur/ }))
    await user.click(await screen.findByRole('option', { name: 'sami' }))
    const avant = H.createAcl.mock.calls.length
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))
    const avis = await screen.findByRole('alertdialog', { name: 'Réserver ce document ?' })
    expect(avis).toHaveTextContent('ces personnes ne le verront plus : Nora.')
    await user.click(within(avis).getByRole('button', { name: choix }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(H.createAcl.mock.calls.length - avant).toBe(ajouts)
  })

  it('ADRG80 — sans ged_gouvernance : ni « Ajouter » ni « Retirer ce droit »', async () => {
    const user = userEvent.setup()
    renderPanel({ role: 'responsable', role_nom: 'Commercial', permissions: ['ged_voir', 'ged_gerer'] })
    await user.click(screen.getByRole('tab', { name: /Accès/ }))
    expect(await screen.findByText('sami')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Retirer ce droit/ })).toBeNull()
  })

  it('Viewer (ged_voir seul) : aucun GET permissions-effectives, pas de CSV (ADRG153)', async () => {
    const user = userEvent.setup()
    renderPanel({ role: 'normal', role_nom: 'Viewer', permissions: ['ged_voir'] })
    await user.click(screen.getByRole('tab', { name: /Accès/ }))
    // Les droits directs (`ged/acls/`, lecture ouverte) restent affichés.
    expect(await screen.findByText('sami')).toBeInTheDocument()
    expect(H.getPermissionsEffectives).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /CSV/ })).toBeNull()
    expect(screen.queryByTestId('ged-acl')).toBeNull()
    expect(screen.getByText(/réservé aux gestionnaires/)).toBeInTheDocument()
  })

  it('Commercial responsable (ged_gerer) : rapport chargé et CSV présent (ADRG153)', async () => {
    const user = userEvent.setup()
    renderPanel({ role: 'responsable', role_nom: 'Commercial', permissions: ['ged_voir', 'ged_gerer'] })
    await waitFor(() => expect(H.getPermissionsEffectives).toHaveBeenCalledWith(42))
    await user.click(screen.getByRole('tab', { name: /Accès/ }))
    expect(await screen.findByText('Sami')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /CSV/ })).toBeInTheDocument()
  })

  it('ERR-QAH-GED-DETAILS-CRASH-PERMISSIONS — {"lignes":[…]} ne fait jamais planter le panneau', async () => {
    const user = userEvent.setup()
    renderPanel()
    await waitFor(() => expect(H.getPermissionsEffectives).toHaveBeenCalledWith(42))
    await user.click(screen.getByRole('tab', { name: /Accès/ }))
    // Rendu correct des lignes ACL issues de `{lignes:[…]}`, pas de crash.
    expect(await screen.findByText('Sami')).toBeInTheDocument()
    expect(within(screen.getByTestId('ged-acl')).getByText('Lecture')).toBeInTheDocument()
    // Sans règle posée, on dit ce que la personne voit vraiment, pas « Aucun accès » à tous.
    expect(within(screen.getByText('Nora').closest('li')).getByText('Peut l’ouvrir')).toBeInTheDocument()
    expect(within(screen.getByText('Omar').closest('li')).getByText('Aucun accès')).toBeInTheDocument()
    expect(screen.queryByText(/Une erreur est survenue/)).not.toBeInTheDocument()
  })

  it('lit TOUTES les pages des droits directs (51 objets ⇒ 51 lignes)', async () => {
    const tout = Array.from({ length: 51 }, (_, i) => ({
      id: 100 + i, utilisateur_nom: `u${i + 1}`, role_nom: null, niveau: 'lecture',
    }))
    H.getAcls.mockImplementation(({ page = 1 } = {}) => Promise.resolve({
      data: {
        count: 51,
        next: page === 1 ? 'http://x/?page=2' : null,
        results: page === 1 ? tout.slice(0, 50) : tout.slice(50),
      },
    }))
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('tab', { name: /Accès/ }))
    const liste = await screen.findByTestId('ged-acl-entries')
    await waitFor(() => expect(within(liste).getAllByRole('listitem')).toHaveLength(51))
    H.getAcls.mockImplementation(() => Promise.resolve({
      data: [{ id: 7, utilisateur_nom: 'sami', role_nom: null, niveau: 'lecture' }],
    }))
  })

  it('tolère un objet non-tableau (repli défensif) sans planter', async () => {
    H.getPermissionsEffectives.mockResolvedValueOnce({ data: { inattendu: true } })
    renderPanel()
    await waitFor(() => expect(H.getPermissionsEffectives).toHaveBeenCalledWith(42))
    await userEvent.setup().click(screen.getByRole('tab', { name: /Accès/ }))
    expect(await screen.findByText("Aucune règle d'accès")).toBeInTheDocument()
  })

  it('XGED15 — onglet Notes affiche le chatter générique (@mentions) du document', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('tab', { name: /Notes/ }))
    await waitFor(() => expect(H.getComments).toHaveBeenCalledWith('ged.document', 42))
  })
})

describe('ADRG143 — listes de l\'éditeur selon ged_gouvernance', () => {
  it('Commercial (sans ged_gouvernance) : aucun appel users/ ni roles/', async () => {
    renderPanel({ role: 'responsable', role_nom: 'Commercial', permissions: ['ged_voir', 'ged_gerer'] })
    await waitFor(() => expect(H.getTimeline).toHaveBeenCalledWith(42))
    expect(H.getUsers).not.toHaveBeenCalled()
    expect(H.getRoles).not.toHaveBeenCalled()
  })

  it('Directeur (ged_gouvernance) : utilisateurs et rôles chargés', async () => {
    renderPanel({ role: 'responsable', role_nom: 'Directeur', permissions: ['ged_voir', 'ged_gerer', 'ged_gouvernance'] })
    await waitFor(() => expect(H.getUsers).toHaveBeenCalled())
    await waitFor(() => expect(H.getRoles).toHaveBeenCalled())
  })
})
