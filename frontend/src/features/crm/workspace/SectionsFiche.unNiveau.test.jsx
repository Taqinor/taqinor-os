// L5F-226 — un seul niveau de repli : le groupe. Ses en-têtes de section replient le groupe.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import SectionsPane from './SectionsPane'
import { initState } from './draftCore'
import { sectionsPaneBase, nettoyerSectionsPane } from '../../../test/sectionsPaneSetup'

afterEach(nettoyerSectionsPane)

describe('L5F-226 — un seul niveau', () => {
  it('l’en-tête d’une section replie tout son groupe, jamais la section seule', () => {
    const { container } = render(
      <SectionsPane
        {...sectionsPaneBase('edit')}
        state={initState({ lead: { id: 1, nom: 'Test', type_installation: 'residentiel' }, mode: 'edit' })}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Tout ouvrir' }))
    // Un groupe qui porte plusieurs sections : elles se replient ensemble.
    const groupes = [...container.querySelectorAll('.lw-section')].map((s) => s.parentElement)
    const freres = [...(groupes.find((g) => g.querySelectorAll(':scope > .lw-section').length > 1)
      ?.querySelectorAll(':scope > .lw-section') ?? [])]
    expect(freres.length).toBeGreaterThan(1)
    fireEvent.click(freres[0].querySelector('.lw-section-head'))
    for (const section of freres) expect(section.querySelector('.lw-section-body').hidden).toBe(true)
    expect(container.querySelector('.lw-section-chevron')).toBeNull()
  })
})
