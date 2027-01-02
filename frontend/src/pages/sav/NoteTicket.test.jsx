import { it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import NoteTicket from './NoteTicket'

it('PT-35 — une note reste interne ; cochée, le client la lit, et la coche ne dure pas', async () => {
  const onNoter = vi.fn().mockResolvedValue(true)
  render(<NoteTicket texte="Bonjour" onTexte={() => {}} peutGerer onNoter={onNoter} />)
  const champ = screen.getByPlaceholderText('Écrire une note…')
  fireEvent.keyDown(champ, { key: 'Enter' })
  await waitFor(() => expect(onNoter).toHaveBeenLastCalledWith(false))
  const coche = screen.getByLabelText('Le client lit cette note sur sa page de suivi')
  fireEvent.click(coche)
  fireEvent.click(screen.getByRole('button', { name: 'Noter' }))
  await waitFor(() => expect(onNoter).toHaveBeenLastCalledWith(true))
  await waitFor(() => expect(coche).not.toBeChecked())
})
