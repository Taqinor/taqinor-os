import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

/* AERR117 — un 400 `{motif_perte: […]}` s'affiche SOUS le champ du motif ; la
   popover reste ouverte avec la saisie (le toast générique est celui de
   l'intercepteur global, jamais doublé ici). */

vi.mock('../../../api/crmApi', () => ({
  default: {
    getMotifsPerte: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    updateLead: vi.fn(),
    patchLead: vi.fn(),
  },
}))

import crmApi from '../../../api/crmApi'
import PerduPopover from './PerduPopover'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PerduPopover — AERR117', () => {
  it('400 motif_perte : message sous le motif, popover ouverte', async () => {
    const onMarkPerdu = vi.fn(() => Promise.reject({ motif_perte: ['Motif requis.'] }))
    render(<PerduPopover lead={{ id: 5 }} onMarkPerdu={onMarkPerdu} open onOpenChange={() => {}} anchor={<span />} />)
    fireEvent.change(screen.getByPlaceholderText('Motif de perte'), { target: { value: 'Trop cher' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByText('Motif requis.')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Motif de perte')).toHaveValue('Trop cher')
    expect(screen.getByPlaceholderText('Motif de perte')).toHaveAttribute('aria-invalid', 'true')
    fireEvent.change(screen.getByPlaceholderText('Motif de perte'), { target: { value: 'Autre' } })
    await waitFor(() => expect(screen.queryByText('Motif requis.')).not.toBeInTheDocument())
  })
})

describe('PerduPopover — une seule écriture, celle de l\'appelant', () => {
  const champ = () => screen.getByPlaceholderText('Motif de perte')
  const declencheur = () => screen.getByRole('button', { name: 'Perdu ?' })
  const monter = (onMarkPerdu = vi.fn(() => Promise.resolve())) => {
    render(<PerduPopover lead={{ id: 5 }} onMarkPerdu={onMarkPerdu}
      trigger={<button type="button">Perdu ?</button>} />)
    return onMarkPerdu
  }

  it('autonome : ouvre au clic, envoie le motif sans espaces, puis se ferme', async () => {
    const onMarkPerdu = monter()
    expect(screen.queryByPlaceholderText('Motif de perte')).toBeNull()
    fireEvent.click(declencheur())
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    fireEvent.change(champ(), { target: { value: '  Trop cher  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(screen.queryByPlaceholderText('Motif de perte')).toBeNull())
    expect(onMarkPerdu.mock.calls).toEqual([[{ id: 5 }, 'Trop cher']])
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    expect(crmApi.patchLead).not.toHaveBeenCalled()
  })

  it('motifs lus à la première ouverture seulement, toutes les pages, sans les archivés', async () => {
    const pages = {
      1: { count: 3, results: [{ id: 1, nom: 'Prix' }] },
      2: { count: 3, results: [{ id: 2, nom: 'Ancien', archived: true }] },
      3: { count: 3, results: [{ id: 3, nom: 'Délai' }] },
    }
    crmApi.getMotifsPerte.mockImplementation(({ page }) => Promise.resolve({ data: pages[page] }))
    monter()
    expect(crmApi.getMotifsPerte).not.toHaveBeenCalled()
    fireEvent.click(declencheur())
    const propositions = () => [...document.querySelectorAll('datalist option')].map((o) => o.value)
    await waitFor(() => expect(propositions()).toEqual(['Prix', 'Délai']))
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    fireEvent.click(declencheur())
    expect(propositions()).toEqual(['Prix', 'Délai'])
    expect(crmApi.getMotifsPerte).toHaveBeenCalledTimes(3)
  })

  it('refermée, la saisie et le refus sont oubliés', async () => {
    monter(vi.fn(() => Promise.reject({ motif_perte: ['Motif requis.'] })))
    fireEvent.click(declencheur())
    fireEvent.change(champ(), { target: { value: 'Trop cher' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await screen.findByText('Motif requis.')
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    fireEvent.click(declencheur())
    expect(champ()).toHaveValue('')
    expect(screen.queryByText('Motif requis.')).toBeNull()
  })

  it('pilotée par l\'appelant : suit `open` et demande la fermeture par `onOpenChange`', async () => {
    const onOpenChange = vi.fn()
    const rendu = (open) => (
      <PerduPopover lead={{ id: 5 }} onMarkPerdu={() => Promise.resolve()}
        open={open} onOpenChange={onOpenChange} anchor={<span>ancre</span>} />
    )
    const vue = render(rendu(false))
    expect(screen.getByText('ancre')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Motif de perte')).toBeNull()
    vue.rerender(rendu(true))
    fireEvent.change(champ(), { target: { value: 'Prix' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(champ()).toBeInTheDocument()
  })
})
