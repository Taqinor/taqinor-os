import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, render, cleanup, act } from '@testing-library/react'
import useCardPaste from './useCardPaste'
import { initState } from './draftCore'
import { sectionsPaneBase } from '../../../test/sectionsPaneSetup'
import SectionEnergie, { SectionEquipements } from './sections/SectionEnergie'
import SectionPipeline from './sections/SectionPipeline'
import SectionSite from './sections/SectionSite'

// Les `<option>` d'énumération viennent d'UN module : on y ajoute un témoin,
// visible à l'écran seulement si la section passe par lui.
vi.mock('./sections/enumOptions', async (importOriginal) => {
  const reel = await importOriginal()
  const enumOptions = (labels, desactives) => [
    ...reel.enumOptions(labels, desactives),
    <option key="temoin" value="__temoin__">témoin</option>,
  ]
  return { enumOptions, default: enumOptions }
})
vi.mock('../useCanaux', () => ({ default: () => ({ labels: { walk_in: 'Visite/Walk-in' } }) }))
vi.mock('../../../components/AssigneePicker', () => ({ default: () => null }))
vi.mock('../../../components/CustomFieldsInput', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/AppointmentBooker', () => ({ default: () => null }))

afterEach(cleanup)

const evt = (text) => ({ clipboardData: { getData: () => text } })

describe('useCardPaste (QJR638)', () => {
  it('coller une carte propose, appliquer écrit nom + téléphone puis efface', () => {
    const appliquer = vi.fn()
    const { result } = renderHook(() => useCardPaste(appliquer))
    act(() => result.current.onNomPaste(evt('Jean Dupont 0661234567')))
    expect(result.current.cardPaste).toBeTruthy()
    expect(appliquer).not.toHaveBeenCalled()
    act(() => result.current.applyCardPaste())
    expect(appliquer).toHaveBeenCalledTimes(1)
    const arg = appliquer.mock.calls[0][0]
    expect(arg.nom).toBeTruthy()
    expect(arg.telephone).toBeTruthy()
    expect(result.current.cardPaste).toBeNull()
  })

  it('annuler efface la proposition sans rien appliquer', () => {
    const appliquer = vi.fn()
    const { result } = renderHook(() => useCardPaste(appliquer))
    act(() => result.current.onNomPaste(evt('Jean Dupont 0661234567')))
    act(() => result.current.annuler())
    expect(result.current.cardPaste).toBeNull()
    expect(appliquer).not.toHaveBeenCalled()
  })
})

describe('QJR638 — une seule définition des options d’énumération', () => {
  it.each([
    ['Énergie', SectionEnergie, ['lf-raccordement', 'lf-distributeur']],
    ['Équipements', SectionEquipements, ['lf-occupation-jour']],
    ['Suivi commercial', SectionPipeline, ['lf-type-installation', 'lf-priorite', 'lf-civilite']],
    ['Toiture', SectionSite, ['lf-type-toiture', 'lf-orientation']],
  ])('section %s : ses listes passent par le module partagé', (_, Section, ids) => {
    const state = initState({ lead: { id: 1, nom: 'Exemple' }, mode: 'edit' })
    render(<Section state={state} {...sectionsPaneBase('edit')} />)
    for (const id of ids) {
      const valeurs = [...document.querySelector(`#${id}`).options].map((o) => o.value)
      expect(valeurs[0], id).toBe('')
      expect(valeurs.at(-1), id).toBe('__temoin__')
    }
  })
})
