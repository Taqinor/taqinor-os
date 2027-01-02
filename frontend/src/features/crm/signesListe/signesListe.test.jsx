// Nouveau fichier car : les marques propres à la liste des leads (traits d'étape, annulation
// d'un changement d'étape) quittent les signes communs ; leurs tests les suivent.
import { describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import TraitsEtape from './TraitsEtape'
import { PIPELINE_STAGES, STAGE_LABELS, NEW_STAGE, CONTACTED_STAGE, COLD_STAGE } from '../stages'
import annulerEtape, { DUREE_ANNULER_MS } from './annulerEtape'
import { toastWithUndo } from '../../../lib/toast'
import { Toaster, toast } from '../../../ui/Toaster'
import { ThemeProvider } from '../../../design/ThemeProvider'

describe('TraitsEtape', () => {
  const parcours = PIPELINE_STAGES.filter((etape) => etape !== COLD_STAGE)

  it.each(parcours.map((etape, i) => [etape, i + 1]))('%s : %s traits remplis sur cinq, puis le nom', (etape, rang) => {
    const { container } = render(<TraitsEtape etape={etape} />)
    const traits = container.querySelector('[aria-hidden="true"]')
    expect(traits.querySelectorAll('u')).toHaveLength(5)
    expect(traits.querySelectorAll('u.sg-et-plein')).toHaveLength(rang)
    expect(traits).toHaveTextContent('')
    expect(screen.getByText(STAGE_LABELS[etape])).toBeInTheDocument()
  })

  it('Froid : un trait en pointillé à part, et son nom', () => {
    const { container } = render(<TraitsEtape etape={COLD_STAGE} />)
    expect(container.querySelector('[aria-hidden="true"]')).toHaveClass('sg-et-froid')
    expect(container.querySelectorAll('u')).toHaveLength(0)
    expect(screen.getByText(STAGE_LABELS[COLD_STAGE])).toBeInTheDocument()
  })

  it('une étape inconnue ne montre rien', () => {
    const { container } = render(<TraitsEtape etape="INCONNUE" />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('annulerEtape', () => {
  it('dit le changement, reste 10 s, et « Annuler » est un bouton au clavier', async () => {
    const succes = vi.spyOn(toast, 'success')
    const onUndo = vi.fn()
    render(<ThemeProvider><Toaster /></ThemeProvider>)
    act(() => { annulerEtape({ de: NEW_STAGE, vers: CONTACTED_STAGE, onUndo }) })
    const message = await screen.findByText('Passée de Nouveau à Contacté')
    expect(message.closest('[aria-live="polite"]')).not.toBeNull()
    expect(message.closest('[data-sonner-toast]')).toHaveClass('sg-annule', 'crm-jetons')
    expect(succes.mock.lastCall[1]).toMatchObject({ duration: DUREE_ANNULER_MS, position: 'bottom-center' })
    expect(DUREE_ANNULER_MS).toBeGreaterThanOrEqual(10000)
    const bouton = screen.getByRole('button', { name: 'Annuler' })
    fireEvent.click(bouton)
    expect(onUndo).toHaveBeenCalledTimes(1)
    succes.mockRestore()
  })

  // Essai 4 — « Annuler » du PREMIER de deux déplacements répondait 409 : le serveur ne défait que le dernier.
  it('deux déplacements de suite : le message du premier est retiré, seul le dernier s’annule', () => {
    const retire = vi.spyOn(toast, 'dismiss')
    const premier = annulerEtape({ de: NEW_STAGE, vers: CONTACTED_STAGE, onUndo: vi.fn() })
    const second = annulerEtape({ de: CONTACTED_STAGE, vers: COLD_STAGE, onUndo: vi.fn() })
    expect(retire).toHaveBeenLastCalledWith(premier)
    expect(second).not.toBe(premier)
    retire.mockRestore()
  })

  it('les autres écrans gardent leur message', () => {
    const succes = vi.spyOn(toast, 'success')
    toastWithUndo({ message: 'Ligne supprimée.' })
    expect(Object.keys(succes.mock.lastCall[1]).sort()).toEqual(['action', 'description', 'duration'])
    succes.mockRestore()
  })
})
