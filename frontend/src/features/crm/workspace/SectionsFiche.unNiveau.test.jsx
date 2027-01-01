// L5F-226 — un seul niveau de repli : le groupe. Ses sections sont des titres.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import SectionsPane from './SectionsPane'
import { initState } from './draftCore'
import { sectionsPaneBase, nettoyerSectionsPane } from '../../../test/sectionsPaneSetup'

afterEach(nettoyerSectionsPane)

describe('L5F-226 — un seul niveau', () => {
  it('un groupe ouvert montre ses sections sans second repli', () => {
    const { container } = render(
      <SectionsPane
        {...sectionsPaneBase('edit')}
        state={initState({ lead: { id: 1, nom: 'Test', type_installation: 'residentiel' }, mode: 'edit' })}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Tout ouvrir' }))
    expect(container.querySelectorAll('.lw-section').length).toBeGreaterThan(3)
    expect(container.querySelector('button.lw-section-head')).toBeNull()
    expect(container.querySelector('.lw-section-chevron')).toBeNull()
  })
})
