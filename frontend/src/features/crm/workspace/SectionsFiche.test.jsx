// Nouveau fichier car : repli et champs vides des groupes de la fiche ; SectionsPane.leadChange.test.jsx ne porte que
// le changement de lead.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import SectionsPane from './SectionsPane'
import { initState } from './draftCore'
import { sectionsPaneBase, nettoyerSectionsPane } from '../../../test/sectionsPaneSetup'

afterEach(nettoyerSectionsPane)

// L5F-226 — un seul niveau de repli : le groupe. Ses en-têtes de section replient le groupe.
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

// L5F-228 — un champ vide de la fiche a un seul aspect : « + Ajouter », en gris.
const HORS = ['checkbox', 'radio', 'hidden', 'date', 'month']
const saisies = (c) => [...c.querySelectorAll('.lw-section-body :is(input, textarea)')]
  .filter((e) => !HORS.includes(e.type) && !e.readOnly && !e.disabled)
const videsDesListes = (c) => [...c.querySelectorAll('.lw-section-body option[value=""]')]
  .map((o) => o.textContent)

function monter(mode, lead) {
  return render(
    <SectionsPane {...sectionsPaneBase(mode)} state={initState({ lead, mode })} />,
  )
}

describe('L5F-228 — un seul aspect du vide', () => {
  it.each(['residentiel', 'industriel', 'agricole'])('%s : listes et saisies disent « + Ajouter »', async (type) => {
    const { container } = monter('edit', { id: 1, nom: 'Test', type_installation: type })
    fireEvent.click(screen.getByRole('button', { name: 'Tout ouvrir' }))
    await waitFor(() => expect(new Set(videsDesListes(container))).toEqual(new Set(['+ Ajouter'])))
    expect(saisies(container).length).toBeGreaterThan(5)
    expect(new Set(saisies(container).map((e) => e.placeholder))).toEqual(new Set(['+ Ajouter']))
    // La consigne d'une saisie reste lisible au survol.
    expect(container.querySelector('#lf-lien-maps')?.title).toMatch(/Google Maps/)
  })

  it('en CRÉATION, les exemples de saisie restent', () => {
    const { container } = monter('create', null)
    expect(saisies(container).some((e) => e.placeholder === '+ Ajouter')).toBe(false)
  })
})
