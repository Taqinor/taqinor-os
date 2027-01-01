// Nouveau fichier car : monte BarrePouce seule : clavier du téléphone ouvert, le champ saisi reste visible.
// L5F-241 — clavier ouvert (l'écran rétrécit), le champ en cours de saisie est ramené en entier à l'écran.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import BarrePouce from './BarrePouce'

afterEach(cleanup)

const monter = () => render(
  <div className="lw-root">
    <div className="lw-body"><textarea aria-label="Note" /><input aria-label="Case" type="checkbox" /></div>
    <BarrePouce leadId={1} />
  </div>,
)

describe('BarrePouce — clavier ouvert', () => {
  it('au rétrécissement de l’écran, le champ saisi défile jusqu’à être visible', async () => {
    monter()
    const champ = screen.getByLabelText('Note')
    champ.scrollIntoView = vi.fn()
    champ.focus()
    window.dispatchEvent(new Event('resize'))
    await waitFor(() => expect(champ.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' }))
  })

  it('une case à cocher ne fait rien défiler', async () => {
    monter()
    const coche = screen.getByLabelText('Case')
    coche.scrollIntoView = vi.fn()
    coche.focus()
    window.dispatchEvent(new Event('resize'))
    await new Promise((r) => { setTimeout(r, 50) })
    expect(coche.scrollIntoView).not.toHaveBeenCalled()
  })
})
