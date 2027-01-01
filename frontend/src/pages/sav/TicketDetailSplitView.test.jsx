import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { Provider } from 'react-redux'

/* VX31 — boîte de réception SAV : sur grand viewport (≥1280px), `TicketDetail`
   rend un panneau latéral PERSISTANT (aside) à côté de la liste au lieu du
   `Sheet` plein-tiroir ; sous ce seuil, le `Sheet` reste le fallback mobile/
   tablette inchangé. On simule `matchMedia` aux deux points de rupture, comme
   `ResponsiveDialog.test.jsx` (M158) le fait déjà pour le même mécanisme. */

vi.mock('../../api/savApi', async () => (await import('./__tests__/ticketDetailTestKit')).savApiDetailMock({
  // AERR25 — le PATCH de « Enregistrer » (thunk updateTicket réel).
  updateTicket: vi.fn((id, data) => Promise.resolve({ data: { id, ...data } })),
}))

vi.mock('../../api/axios', async () => (await import('./__tests__/ticketDetailTestKit')).axiosVideMock())

vi.mock('../../api/installationsApi', async () => (await import('./__tests__/ticketDetailTestKit')).installationsApiVideMock())

import api from '../../api/axios'
import savApi from '../../api/savApi'
import { TicketDetail } from '../../components/sav/TicketDetail'
import { makeTicketStore } from './__tests__/ticketDetailTestKit'
import { mockMatchMedia } from '../../test/matchMedia'
import { isAnyFormDirty } from '../../ui/useDirtyGuard'

afterEach(() => { cleanup(); vi.clearAllMocks() })

// Stub matchMedia déterministe : `desktop=true` fait matcher la requête
// `min-width: 1280px` (chemin panneau latéral) ; `desktop=false` la fait
// échouer (chemin Sheet plein-tiroir).

const baseTicket = {
  id: 1, reference: 'SAV-1', statut: 'en_cours', type: 'correctif',
  priorite: 'normale', sous_garantie: 'non', sous_garantie_effectif: 'non',
  couverture: 'a_determiner', devis_id_ext: null, facture_id_ext: null,
}

function renderDetail(auth) {
  const store = makeTicketStore(auth)
  return render(
    <Provider store={store}>
      <TicketDetail ticket={baseTicket} onClose={() => {}} onSaved={() => {}} />
    </Provider>,
  )
}

describe('TicketDetail — ERR-SAV-TECH-USERS-403 liste des utilisateurs', () => {
  const appelsUsers = () => api.get.mock.calls.filter(([url]) => url === '/users/')

  it("n'appelle pas GET /users/ pour un Technicien (permission servie absente)", async () => {
    mockMatchMedia(true)
    renderDetail({ role: 'normal', role_nom: 'Technicien', permissions: ['sav_voir'] })
    await screen.findByText('SAV-1', { exact: false })
    expect(appelsUsers()).toHaveLength(0)
  })

  it('appelle GET /users/ quand users_gerer est servie', async () => {
    mockMatchMedia(true)
    renderDetail({ role: 'normal', permissions: ['users_gerer'] })
    await screen.findByText('SAV-1', { exact: false })
    expect(appelsUsers()).toHaveLength(1)
  })

  it('appelle GET /users/ pour le palier admin', async () => {
    mockMatchMedia(true)
    renderDetail({ role: 'admin', permissions: [] })
    await screen.findByText('SAV-1', { exact: false })
    expect(appelsUsers()).toHaveLength(1)
  })
})

describe('TicketDetail — VX31 split-view desktop vs Sheet mobile/tablette', () => {
  it('sur grand viewport (≥1280px) rend un panneau latéral persistant (aside), jamais un tiroir', async () => {
    mockMatchMedia(true)
    renderDetail()
    await screen.findByText('SAV-1', { exact: false })
    // Panneau latéral : un <aside> nommé, pas de rôle dialog (aucun tiroir/portail modal).
    const aside = document.querySelector('aside')
    expect(aside).toBeTruthy()
    expect(aside.getAttribute('aria-label')).toMatch(/SAV-1/)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('sous 1280px retombe sur le Sheet plein-tiroir (fallback inchangé)', async () => {
    mockMatchMedia(false)
    renderDetail()
    await screen.findByText('SAV-1', { exact: false })
    // Tiroir Sheet : rôle dialog rendu via portail Radix ; aucun <aside>.
    expect(document.querySelector('[role="dialog"]')).toBeTruthy()
    expect(document.querySelector('aside')).toBeNull()
  })
})

describe('TicketDetail — AERR25 la fiche suit le ticket sélectionné', () => {
  it('rerender A → B puis Enregistrer : PATCH de B avec les champs de B', async () => {
    mockMatchMedia(true)
    const ticketA = {
      ...baseTicket, id: 1, reference: 'SAV-1', priorite: 'urgente', description: 'Onduleur HS',
    }
    const ticketB = {
      ...baseTicket, id: 2, reference: 'SAV-2', priorite: 'normale', description: 'Panneau fissuré',
    }
    const store = makeTicketStore()
    const fiche = (t) => (
      <Provider store={store}>
        <TicketDetail ticket={t} onClose={() => {}} onSaved={() => {}} />
      </Provider>
    )
    const { rerender } = render(fiche(ticketA))
    await screen.findByText('SAV-1', { exact: false })
    rerender(fiche(ticketB))
    await screen.findByText('SAV-2', { exact: false })
    expect(document.querySelector('aside').getAttribute('aria-label')).toMatch(/SAV-2/)
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(savApi.updateTicket).toHaveBeenCalled())
    const [id, data] = savApi.updateTicket.mock.calls[0]
    expect(id).toBe(2)
    // Rien n'a été touché : rien n'est envoyé. Une fiche restée sur A enverrait
    // ses propres priorité et description (≠ celles de B) : le garde AERR25 tient.
    expect(data).toEqual({})
  })

  it('AERR159 — note tapée puis autre ticket : demande d\'abord', async () => {
    mockMatchMedia(true)
    renderDetail()
    const note = await screen.findByPlaceholderText(/Écrire une note/)
    expect(isAnyFormDirty()).toBe(false)
    fireEvent.change(note, { target: { value: 'Pièce remplacée sur site' } })
    // `selectionner` demande par isAnyFormDirty() : la note seule doit le rendre vrai.
    await waitFor(() => expect(isAnyFormDirty()).toBe(true))
    fireEvent.change(note, { target: { value: '' } })
    await waitFor(() => expect(isAnyFormDirty()).toBe(false))
  })

  it('AERR160 — champ modifié puis Fermer : demande', async () => {
    mockMatchMedia(true)
    const onClose = vi.fn()
    render(
      <Provider store={makeTicketStore()}><ConfirmProvider>
        <TicketDetail ticket={{ ...baseTicket, description: 'Onduleur HS' }} onClose={onClose} onSaved={() => {}} />
      </ConfirmProvider></Provider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1)) // rien saisi : fermeture directe
    fireEvent.change(await screen.findByDisplayValue('Onduleur HS'), { target: { value: 'Onduleur HS + fusible' } })
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite.textContent).toContain('Quitter sans enregistrer ?')
    fireEvent.click(within(boite).getByRole('button', { name: 'Rester' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.getByDisplayValue('Onduleur HS + fusible')).toBeInTheDocument()
  })

  it('AERR184 — panneau étroit : note tapée puis Échap demande, Rester garde la note', async () => {
    mockMatchMedia(false)
    const onClose = vi.fn()
    render(
      <Provider store={makeTicketStore()}><ConfirmProvider>
        <TicketDetail ticket={baseTicket} onClose={onClose} onSaved={() => {}} />
      </ConfirmProvider></Provider>,
    )
    const note = await screen.findByPlaceholderText(/Écrire une note/)
    fireEvent.change(note, { target: { value: 'Pièce remplacée sur site' } })
    fireEvent.keyDown(note, { key: 'Escape', code: 'Escape' })
    const boite = await screen.findByRole('alertdialog')
    fireEvent.click(within(boite).getByRole('button', { name: 'Rester' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByDisplayValue('Pièce remplacée sur site')).toBeInTheDocument()
  })

  it('rerender A → B puis Annuler le ticket : la boîte nomme SAV-2', async () => {
    mockMatchMedia(true)
    const store = makeTicketStore()
    const fiche = (t) => (
      <Provider store={store}>
        <TicketDetail ticket={t} onClose={() => {}} onSaved={() => {}} />
      </Provider>
    )
    const { rerender } = render(fiche({ ...baseTicket, id: 1, reference: 'SAV-1' }))
    await screen.findByText('SAV-1', { exact: false })
    rerender(fiche({ ...baseTicket, id: 2, reference: 'SAV-2' }))
    await screen.findByText('SAV-2', { exact: false })
    fireEvent.click(screen.getByRole('button', { name: /Annuler le ticket/ }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite.textContent).toContain('Annuler ce ticket ?')
    expect(boite.textContent).toContain('SAV-2')
  })
})

describe('TicketDetail — XS-S4 en-tête de décision', () => {
  it('statut, priorité, technicien et Enregistrer sont en tête, une seule fois chacun', async () => {
    mockMatchMedia(true)
    renderDetail()
    await screen.findByText('SAV-1', { exact: false })
    const decision = screen.getByRole('region', { name: 'Décision' })
    for (const nom of ['Statut', 'Priorité', 'Technicien responsable']) {
      expect(within(decision).getByRole('combobox', { name: nom })).toBeInTheDocument()
    }
    expect(within(decision).getByRole('button', { name: 'Enregistrer' })).toBeInTheDocument()
    // Pas de doublon dans le corps : un seul de chaque dans toute la fiche.
    expect(screen.getAllByRole('combobox').filter((c) => c.textContent === 'Normale')).toHaveLength(1)
    expect(screen.getAllByRole('combobox').filter((c) => c.textContent === 'En cours')).toHaveLength(1)
    expect(screen.getAllByRole('combobox').filter((c) => c.textContent === '— Non assigné —')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Mettre à jour/ })).not.toBeInTheDocument()
  })
})
