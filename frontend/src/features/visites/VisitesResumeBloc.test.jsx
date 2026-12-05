// AVIS335 — blocs « Visites techniques » partagés (fiche client, chantier, devis).
// Nouveau fichier car : aucun module de test n'importe ces composants (le test
// de la fiche client n'en vérifie que la présence). Charge utile = le contrat
// COMMITTÉ `apps/visites/contract_samples/visite_resume.json`.
import {
  describe, it, expect, vi, afterEach,
} from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ReactReduxContext } from 'react-redux'
import { documentContrat } from '../../test/fixtures/contractSamples'
import VisitesResumeBloc, { VisiteChantierBloc, VisiteDevisLien } from './VisitesResumeBloc'

vi.mock('../../api/visitesApi', () => ({
  default: { getVisitesResume: vi.fn(), getVisite: vi.fn() },
}))
import visitesApi from '../../api/visitesApi'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const resume = () => documentContrat('visites', 'visite_resume').exemple

function monter(ui) {
  const store = { getState: () => ({ auth: { permissions: ['visites_voir'] } }) }
  return render(
    <ReactReduxContext.Provider value={{ store }}>
      <MemoryRouter>{ui}</MemoryRouter>
    </ReactReduxContext.Provider>,
  )
}

describe('AVIS335 blocs visites partagés', () => {
  it('une ligne ne déborde pas : min-w-0, retour à la ligne, « Ouvrir » reste dans la carte', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: resume() })
    monter(<VisitesResumeBloc filtre={{ client: 3 }} />)
    const lignes = await screen.findAllByTestId('visite-resume-ligne')
    expect(lignes[0].className).toMatch(/min-w-0/)
    expect(lignes[0].querySelector('span.break-words')).not.toBeNull()
    const ouvrir = screen.getAllByRole('link', { name: 'Ouvrir' })[0]
    expect(ouvrir.className).toMatch(/shrink-0/)
  })

  it('chantier sans visite : carte à cadre + icône, état vide qui propose « Voir les visites du lead »', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: { count: 0, results: [] } })
    monter(<VisiteChantierBloc installationId={9} leadId={41} />)
    expect(await screen.findByText('Aucune visite technique pour ce chantier.')).toBeInTheDocument()
    const section = screen.getByRole('region', { name: 'Visite technique' })
    expect(section.className).toMatch(/rounded-lg border/)
    expect(section.querySelector('svg')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Voir les visites du lead' }))
      .toHaveAttribute('href', '/crm/leads?lead=41')
  })

  it('devis : « Visite technique : … » est directement un lien /visites/<id>, aucun bouton à déplier', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: resume() })
    monter(<VisiteDevisLien leadId={5} />)
    const lien = await screen.findByRole('link', { name: /Visite technique : Validée \(feu vert\)/ })
    expect(lien).toHaveAttribute('href', '/visites/7')
    expect(lien).toHaveTextContent('à 09:30')
    expect(screen.queryByRole('button', { name: 'Visite technique' })).toBeNull()
  })
})
