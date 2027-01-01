// L5F-228 — un champ vide de la fiche a un seul aspect : « + Ajouter », en gris.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import SectionsPane from './SectionsPane'
import { initState } from './draftCore'
import { sectionsPaneBase, nettoyerSectionsPane } from '../../../test/sectionsPaneSetup'

afterEach(nettoyerSectionsPane)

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
