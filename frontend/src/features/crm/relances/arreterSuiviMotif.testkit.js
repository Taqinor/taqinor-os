import { expect } from 'vitest'
import { screen, waitFor, fireEvent } from '@testing-library/react'

/* CAD50 — parcours « Arrêter le suivi » commun au widget et à la page de
   suivi : le motif est exigé, `crmApi.arreterCadence(leadId, {motif})`
   est appelé, puis la saisie se referme sur succès. */
export async function arreterSuiviAvecMotif(crmApi, leadId) {
  // Dans la file, « Arrêter » est rangé sous « ⋯ ».
  screen.queryAllByRole('button', { name: /^Plus de gestes pour/ }).forEach((b) => fireEvent.click(b))
  fireEvent.click(screen.getByRole('button', { name: 'Arrêter le suivi' }))
  expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
  fireEvent.change(screen.getByTestId('cad50-arreter-motif'), { target: { value: 'Client injoignable' } })
  fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
  await waitFor(() => expect(crmApi.arreterCadence).toHaveBeenCalledWith(leadId, { motif: 'Client injoignable' }))
  await waitFor(() => expect(screen.queryByTestId('cad50-arreter-motif')).not.toBeInTheDocument())
}
