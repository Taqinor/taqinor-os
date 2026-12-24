// LOT69 (D-ACAL-120) — même instant, même texte sur tous les écrans, quel que soit le fuseau du poste.
// À jouer sous TZ=UTC, TZ=Africa/Casablanca, TZ=Europe/Paris et TZ=America/New_York.
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import FactureKanbanBoard from '../FactureKanbanBoard'
import HistoriqueActivitesListe from '../HistoriqueActivitesListe'
import BandeauxEdition from '../generator/BandeauxEdition'
import { dateValiditeParDefaut } from '../../../features/ventes/quote/ecranDefauts'

const INSTANT = '2026-12-24T23:30:00Z' // 24/12 23:30 au Maroc ; déjà le 25 à Paris

describe('heures affichées à l’heure du Maroc', () => {
  it('date pure : l’échéance ne recule ni n’avance d’un jour', () => {
    render(<FactureKanbanBoard today="2026-12-01" factures={[
      { id: 1, reference: 'FAC-1', statut: 'emise', date_echeance: '2026-12-24', client_nom: 'Démo' },
    ]} />)
    expect(screen.getByTitle('Échéance').textContent).toBe('24/12/2026')
  })

  it('date-heure d’API : l’historique dit l’heure du Maroc', () => {
    render(<HistoriqueActivitesListe activites={[{ id: 1, created_at: INSTANT, body: 'Note' }]} />)
    expect(screen.getByText('24/12/2026 23:30')).toBeTruthy()
  })

  it('brouillon et envoi : bandeaux du générateur à l’heure du Maroc', () => {
    render(
      <MemoryRouter>
        <BandeauxEdition editDevis={{ statut: 'envoye', date_envoi: INSTANT }} brouillonProposable
                         restored={{ savedAt: INSTANT }} savedAt={INSTANT} loadFailed={[]} saleWarnings={[]} />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('draft-saved-indicator').textContent).toBe('Brouillon enregistré à 23:30')
    expect(screen.getByTestId('draft-restore-banner').textContent).toContain('24/12/2026 23:30')
    expect(screen.getByTestId('devis-envoye-banner').textContent).toContain('Devis envoyé le 24/12/2026 :')
  })

  it('validité par défaut : le jour de départ est celui du Maroc', () => {
    expect(dateValiditeParDefaut(INSTANT, 10)).toBe('2027-01-03')
    expect(dateValiditeParDefaut('2026-12-24', 10)).toBe('2027-01-03')
  })
})
