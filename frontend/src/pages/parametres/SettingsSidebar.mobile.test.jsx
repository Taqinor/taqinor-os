import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import SettingsSidebar from './SettingsSidebar'

/* TP-02 — au téléphone, la liste des sections est derrière un bouton : le
   contenu passe d'abord, le choix referme la liste. Au bureau rien ne change
   (le bouton est `md:hidden`, le panneau `md:block`). */

const GROUPES = [{ key: 'g', label: 'Entreprise', tabs: [
  { key: 'societe', label: 'Société' },
  { key: 'devis', label: 'Devis' },
] }]

function Banc() {
  const [tab, setTab] = useState('societe')
  return (
    <SettingsSidebar
      groups={GROUPES} activeTab={tab} onSelect={setTab}
      searchSlot={<button type="button" data-resultat-reglage>Résultat courant</button>}
    />
  )
}

const bouton = () => screen.getByRole('button', { name: /^Menu des sections/ })
const panneau = () => document.getElementById(bouton().getAttribute('aria-controls'))

describe('TP-02 — liste des sections au téléphone', () => {
  afterEach(cleanup)

  it('fermée à l’ouverture, le bouton nomme la section courante', () => {
    render(<Banc />)
    expect(bouton()).toHaveTextContent('Société')
    expect(bouton()).toHaveAttribute('aria-expanded', 'false')
    expect(bouton().className).toContain('md:hidden')
    expect(bouton().className).toContain('min-h-11')
    expect(panneau().className).toContain('max-md:hidden')
  })

  it('le bouton ouvre la liste (recherche comprise), le choix la referme', () => {
    const defile = vi.fn()
    window.HTMLElement.prototype.scrollIntoView = defile
    render(<Banc />)
    fireEvent.click(bouton())
    expect(bouton()).toHaveAttribute('aria-expanded', 'true')
    expect(panneau().className).not.toContain('max-md:hidden')
    expect(panneau()).toContainElement(screen.getByRole('button', { name: 'Résultat courant' }))
    fireEvent.click(screen.getByRole('button', { name: 'Devis' }))
    expect(bouton()).toHaveAttribute('aria-expanded', 'false')
    expect(bouton()).toHaveTextContent('Devis')
    expect(document.activeElement).toBe(bouton())
    expect(defile).toHaveBeenCalled()
    delete window.HTMLElement.prototype.scrollIntoView
  })

  it('un résultat de recherche referme la liste, même sur la section courante', () => {
    render(<Banc />)
    fireEvent.click(bouton())
    fireEvent.click(screen.getByRole('button', { name: 'Résultat courant' }))
    expect(bouton()).toHaveAttribute('aria-expanded', 'false')
    expect(document.activeElement).toBe(bouton())
  })

  it('Échap referme et rend le focus au bouton', () => {
    render(<Banc />)
    fireEvent.click(bouton())
    const item = screen.getByRole('button', { name: 'Devis' })
    item.focus()
    fireEvent.keyDown(item, { key: 'Escape' })
    expect(bouton()).toHaveAttribute('aria-expanded', 'false')
    expect(document.activeElement).toBe(bouton())
  })
})
