// Nouveau fichier car : monte NoteComposer seul, la fenêtre d'appel simulée : aucun fichier n'éprouve ce composant à
// part.
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import NoteComposer from './NoteComposer'

vi.mock('../CallLogPopover', () => ({ default: ({ trigger }) => trigger }))

function Essai() {
  const [composer, set] = useState({ note: '', file: null, envoi: false })
  return (
    <NoteComposer
      leadId={1} composer={composer} setComposer={(p) => set((c) => ({ ...c, ...p }))}
      resetComposer={() => {}}
    />
  )
}

describe('L5F-220 — une note de plus d’une ligne prend toute la largeur', () => {
  it('marque le champ dès la deuxième ligne, et le libère quand il est vidé', () => {
    render(<Essai />)
    const champ = screen.getByRole('textbox', { name: 'Écrire une note' })
    fireEvent.change(champ, { target: { value: 'un' } })
    expect(champ).not.toHaveAttribute('data-longue')
    fireEvent.change(champ, { target: { value: 'un\ndeux' } })
    expect(champ).toHaveAttribute('data-longue')
    fireEvent.change(champ, { target: { value: '' } })
    expect(champ).not.toHaveAttribute('data-longue')
  })
})
