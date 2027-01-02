import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import GrilleAgenda from './GrilleAgenda'

describe('PT-12 — Ramadan dans la grille de l\'Agenda', () => {
  const jour = exempleContrat('taches', 'agenda').jours[0]
  const voiles = (container) => [...container.querySelectorAll('.ag-hors-appels')]

  it('grise avant et après la fenêtre d\'appels servie, et laisse ajouter dans le gris', () => {
    const onCreneau = vi.fn()
    const { container } = render(<GrilleAgenda jours={[jour]} aujourdhui="2026-11-16" maintenant={new Date('2026-11-16T10:00:00Z')} onCreneau={onCreneau} />)
    expect(jour.appels_ramadan).toEqual({ debut: '09:00', fin: '15:00' })
    expect(voiles(container)).toHaveLength(2)
    voiles(container).forEach((v) => expect(v).toHaveAttribute('aria-hidden', 'true'))
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter à 17:00' }))
    expect(onCreneau).toHaveBeenCalledWith(jour.jour, '17:00')
  })

  it('hors Ramadan, rien n\'est grisé', () => {
    const { container } = render(<GrilleAgenda jours={[{ ...jour, appels_ramadan: null }]} aujourdhui="2026-11-16" maintenant={new Date('2026-11-16T10:00:00Z')} />)
    expect(voiles(container)).toHaveLength(0)
  })
})
