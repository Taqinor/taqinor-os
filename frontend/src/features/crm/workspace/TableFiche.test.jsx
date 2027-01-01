// L5F-263 — « Le reste de la fiche » : une table des matières qui déplie sous la ligne.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import TableFiche from './TableFiche'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'

const GROUPES = [
  { cle: 'contact', nom: 'Contact et adresse', compte: { remplis: 4, total: 9 }, contenu: <input id="lf-nom" aria-label="Nom" /> },
  { cle: 'documents', nom: 'Documents', compte: { nombre: 1 }, contenu: <p>Un document</p> },
  { cle: 'type', nom: 'Détails résidentiels', compte: { remplis: 0, total: 11 }, contenu: <p>Détails</p> },
]
const ligne = (nom) => screen.getByRole('button', { name: new RegExp(nom) })
const panneau = (b) => document.getElementById(b.getAttribute('aria-controls'))
afterEach(cleanup)

describe('TableFiche', () => {
  it('une ligne par groupe : nom et compte', () => {
    render(<TableFiche groupes={GROUPES} />)
    expect(screen.getByText('Le reste de la fiche')).toBeTruthy()
    expect(screen.getByText('La fiche')).toBeTruthy()
    expect(ligne('Contact').textContent).toContain('4 / 9')
    // L5F-226 — au téléphone (et au lecteur d’écran) : « N remplis ».
    expect(ligne('Contact').textContent).toContain('4 remplis')
    expect(ligne('Détails').textContent).toContain('0 rempli')
    expect(ligne('Documents').textContent).toBe('Documents1')
    expect(document.querySelector('progress, [role="progressbar"]')).toBeNull()
  })

  it('aria-expanded et aria-controls disent l’état ; le contenu suit sa ligne', () => {
    const onBasculer = vi.fn()
    const { rerender } = render(<TableFiche groupes={GROUPES} ouverts={new Set()} onBasculer={onBasculer} />)
    const b = ligne('Documents')
    expect(b.getAttribute('aria-expanded')).toBe('false')
    expect(panneau(b).hidden).toBe(true)
    expect(b.nextElementSibling).toBe(panneau(b))
    fireEvent.click(b)
    expect(onBasculer).toHaveBeenCalledWith('documents')
    rerender(<TableFiche groupes={GROUPES} ouverts={new Set(['documents'])} onBasculer={onBasculer} />)
    expect(b.getAttribute('aria-expanded')).toBe('true')
    expect(panneau(b).hidden).toBe(false)
    expect(panneau(ligne('Contact')).hidden).toBe(true)
  })

  it('les champs d’un groupe fermé restent dans la page', () => {
    render(<TableFiche groupes={GROUPES} />)
    expect(document.getElementById('lf-nom')).toBeTruthy()
  })

  it('un groupe en erreur s’ouvre tout seul et le dit', () => {
    render(<TableFiche groupes={[{ ...GROUPES[0], enErreur: true }]} />)
    const b = ligne('Contact')
    expect(b.getAttribute('aria-expanded')).toBe('true')
    expect(panneau(b).hidden).toBe(false)
    expect(b.textContent).toContain('à corriger')
  })

  it('« Tout ouvrir »', () => {
    const onToutOuvrir = vi.fn()
    render(<TableFiche groupes={GROUPES} onToutOuvrir={onToutOuvrir} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tout ouvrir' }))
    expect(onToutOuvrir).toHaveBeenCalled()
  })
})

describe('L5F-226 — un nom de groupe se lit en entier', () => {
  it('« Devis et conception » passe à la ligne, il n’est pas coupé', () => {
    const css = readFileSync(resolve(cwd(), 'src/styles/lead/97-fiche-table.css'), 'utf8')
    const regle = css.match(/\.lw-table-nom \{([^}]*)\}/)[1]
    expect(regle).not.toMatch(/ellipsis|nowrap|hidden/)
    expect(regle).toMatch(/white-space: normal/)
  })
})
