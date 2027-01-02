import { describe, expect, it } from 'vitest'
import { useState } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button, Dialog, DialogTitle, DropdownMenuItem, Input } from '../../ui'
import MenuActionsLigne from '../../ui/MenuActionsLigne'
import ContenuFenetre from './ContenuFenetre'

function Ecran() {
  const [ouverte, setOuverte] = useState(false)
  return (
    <>
      <Button onClick={() => setOuverte(true)}>Partager</Button>
      <MenuActionsLigne declencheur={<Button>Plus</Button>}>
        <DropdownMenuItem onSelect={() => setOuverte(true)}>Déplacer</DropdownMenuItem>
      </MenuActionsLigne>
      {ouverte && (
        <Dialog open onOpenChange={setOuverte}>
          <ContenuFenetre aria-describedby={undefined}><DialogTitle>Fenêtre</DialogTitle><Input aria-label="Nom" autoFocus /></ContenuFenetre>
        </Dialog>
      )}
    </>
  )
}

describe('ACC-2 — la fenêtre fermée rend la main', () => {
  it.each([
    ['au bouton qui l’a ouverte', 'Partager', async () => userEvent.keyboard('{Enter}')],
    ['au bouton du menu, pour un geste de menu', 'Plus', async () => {
      await userEvent.keyboard('{Enter}')
      await screen.findByRole('menuitem', { name: 'Déplacer' })
      await userEvent.keyboard('{Enter}')
    }],
  ])('%s', async (_cas, nom, ouvrir) => {
    render(<Ecran />)
    const bouton = screen.getByRole('button', { name: nom })
    bouton.focus()
    await ouvrir()
    await waitFor(() => expect(screen.getByLabelText('Nom')).toHaveFocus())
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(bouton).toHaveFocus())
  })
})
