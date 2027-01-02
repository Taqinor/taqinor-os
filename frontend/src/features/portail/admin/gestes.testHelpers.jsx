// Aides de TEST partagées des écrans d'administration portail : rendu et confirmation.
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'

// DataTable lit la densité via useDensity → <ThemeProvider> et persiste ses
// filtres via useSearchParams → <Router>.
export function renderPage(ui) {
  return render(<MemoryRouter><ThemeProvider><ConfirmProvider>{ui}</ConfirmProvider></ThemeProvider></MemoryRouter>)
}

// Un geste se confirme : premier appui, rien ne part ; la confirmation le fait partir.
export async function confirmer(nom) {
  const dialogue = await screen.findByRole('alertdialog')
  fireEvent.click(within(dialogue).getByRole('button', { name: nom }))
  return dialogue
}
