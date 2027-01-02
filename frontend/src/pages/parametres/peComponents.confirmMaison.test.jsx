import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

/* APAR41 — la suppression d'un référentiel (Catégories / Fournisseurs) passe
   par la confirmation MAISON : le dialogue s'ouvre, Annuler n'appelle rien,
   Supprimer appelle `onDelete`. Oracle = dialogue rendu + appel, jamais un
   espion sur window.confirm. */

vi.mock('../../lib/monitoring', () => ({
  isMonitoringEnabled: () => false,
  initMonitoring: () => Promise.resolve(false),
  captureException: () => {},
  bindCompany: () => {},
}))

beforeAll(polyfillResizeObserver)

import { ReferentielBlock } from './peComponents'
import { polyfillResizeObserver } from '../../test/selectNatif'

function rendre(onDelete, props = {}) {
  return render(
    <ConfirmProvider>
      <ReferentielBlock title="Catégories" icon={null}
        items={[{ id: 3, nom: 'Onduleurs' }]}
        onCreate={vi.fn()} onUpdate={vi.fn()} onDelete={onDelete} {...props} />
    </ConfirmProvider>,
  )
}

describe('APAR41 — ReferentielBlock : confirmation maison', () => {
  afterEach(cleanup)

  it('Annuler : aucune suppression', async () => {
    const onDelete = vi.fn(() => Promise.resolve())
    const user = userEvent.setup()
    rendre(onDelete)
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    const dialogue = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'))
    await user.click(within(dialogue).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('Supprimer : la suppression part', async () => {
    const onDelete = vi.fn(() => Promise.resolve())
    const user = userEvent.setup()
    rendre(onDelete)
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    const dialogue = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'))
    await user.click(within(dialogue).getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith(3))
  })
})

describe('ReferentielBlock : renommer', () => {
  afterEach(cleanup)
  const renommer = async (user, nom) => {
    await user.click(screen.getByRole('button', { name: 'Renommer' }))
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
    const champ = screen.getByLabelText('Nouveau nom de « Onduleurs »')
    await user.clear(champ)
    await user.type(champ, nom)
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
  }

  it('un refus se lit sous la ligne, à la place d’un échec muet', async () => {
    const user = userEvent.setup()
    rendre(vi.fn(), { onUpdate: vi.fn().mockRejectedValue({ nom: ['Ce nom existe déjà.'] }) })
    await renommer(user, 'Panneaux')
    expect(await screen.findByTestId('erreur-nom-3')).toHaveTextContent('Ce nom existe déjà.')
  })

  it('un nom changé entre-temps par quelqu’un d’autre est demandé', async () => {
    const user = userEvent.setup()
    const onUpdate = vi.fn().mockResolvedValue({})
    rendre(vi.fn(), { onUpdate, onRead: async () => [{ id: 3, nom: 'Onduleurs hybrides' }] })
    await renommer(user, 'Panneaux')
    expect(await screen.findByText(/Nom « Onduleurs hybrides »/)).toBeInTheDocument()
    expect(onUpdate).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(3, 'Panneaux'))
  })
})
