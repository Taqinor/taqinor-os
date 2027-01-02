import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '../../test/relancesWidgetHarness'
import { screen, cleanup, waitFor, fireEvent, within, act } from '@testing-library/react'

/* CAD99 — « cadences échues à clore » (moitié écran de CAD75) : la liste des
   dossiers dont la dernière touche est en retard et que PERSONNE n'a clos,
   servie par `GET relance-etapes/cadences-echues/?jours=` (sélecteur
   `cadences_echues_a_clore`). Lecture seule : aucun geste de cet écran ne clôt
   une cadence. Charge utile = l'exemple COMMITTÉ
   (`apps/crm/contract_samples/cadences_echues.json`, PACT10). */
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

const ECHUES = exempleContrat('crm', 'cadences_echues')
const LIGNE = ECHUES.results[0]

const naviguer = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => naviguer,
}))

vi.mock('../../api/crmApi', async () => (await import('../../test/cadenceFriseMocks')).crmApiFrise({
    getRelanceEtapesDues: vi.fn(() => Promise.resolve({ data: { count: 0, results: [] } })),
    getCadencesEchues: vi.fn(),
    marquerRelanceEtapeFait: vi.fn(),
    marquerRelanceEtapeSautee: vi.fn(),
    reporterRelanceEtape: vi.fn(),
    annulerRelanceEtape: vi.fn(),
    arreterCadence: vi.fn(),
}))

import crmApi from '../../api/crmApi'

beforeEach(() => {
  crmApi.getCadencesEchues.mockResolvedValue(reponseContrat('crm', 'cadences_echues'))
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('RelancesDuJourWidget — CAD99 « cadences échues à clore »', () => {
  it('la section apparaît dès que le sélecteur renvoie au moins un lead (seuil affiché, envoyé)', async () => {
    mount()
    await waitFor(() => expect(crmApi.getCadencesEchues).toHaveBeenCalledWith({ jours: 7 }))
    expect(await screen.findByTestId('cad99-cadences-echues')).toBeInTheDocument()
    fireEvent.click(screen.getByText('1 suivi en retard à clore'))
    expect(await screen.findByText(LIGNE.lead)).toBeInTheDocument()
    expect(screen.getByLabelText('Retard de plus de (jours)')).toHaveValue(7)
    expect(screen.getByText(new RegExp(`en retard de ${LIGNE.jours_de_retard} j`))).toBeInTheDocument()
  })

  it('aucun geste de cet écran ne clôt une cadence : une ligne ouvre la fiche, rien d’autre', async () => {
    mount()
    fireEvent.click(await screen.findByText('1 suivi en retard à clore'))
    fireEvent.click(await screen.findByText(LIGNE.lead))
    expect(naviguer).toHaveBeenCalledWith(`/crm/leads?lead=${LIGNE.lead_id}`)
    // Les SEULS boutons de la section : le compteur (déplier) et la ligne
    // (ouvrir la fiche) — aucun geste de clôture.
    const section = screen.getByTestId('cad99-cadences-echues')
    const boutons = within(section).getAllByRole('button')
    expect(boutons).toHaveLength(2)
    expect(within(section).queryByRole('button', { name: /^(clore|clôturer|arrêter|passer au froid)/i }))
      .not.toBeInTheDocument()
    expect(crmApi.arreterCadence).not.toHaveBeenCalled()
    expect(crmApi.marquerRelanceEtapeFait).not.toHaveBeenCalled()
    expect(crmApi.marquerRelanceEtapeSautee).not.toHaveBeenCalled()
  })

  it('changer le seuil relit la liste avec le seuil AFFICHÉ', async () => {
    mount()
    fireEvent.click(await screen.findByText('1 suivi en retard à clore'))
    fireEvent.change(screen.getByLabelText('Retard de plus de (jours)'), { target: { value: '14' } })
    await waitFor(() => expect(crmApi.getCadencesEchues).toHaveBeenCalledWith({ jours: 14 }))
  })

  it('aucune cadence échue : aucune section', async () => {
    crmApi.getCadencesEchues.mockResolvedValue(reponseContrat('crm', 'cadences_echues', 'exemple_vide'))
    mount()
    await waitFor(() => expect(crmApi.getCadencesEchues).toHaveBeenCalled())
    expect(screen.queryByTestId('cad99-cadences-echues')).not.toBeInTheDocument()
  })

  it('panne à la relecture : les lignes servies restent, la panne se dit avec leur heure', async () => {
    mount()
    fireEvent.click(await screen.findByText('1 suivi en retard à clore'))
    const section = screen.getByTestId('cad99-cadences-echues')
    expect(within(section).getAllByRole('listitem')).toHaveLength(ECHUES.results.length)
    crmApi.getCadencesEchues.mockRejectedValueOnce(new Error('réseau'))
    fireEvent.change(screen.getByLabelText('Retard de plus de (jours)'), { target: { value: '14' } })
    const panne = await screen.findByTestId('echues-panne')
    expect(panne).toHaveTextContent(/à jour à \d{2} h \d{2}, en retard de plus de 7 j\./)
    // Le bloc est relu APRÈS la panne : le nœud saisi avant, détaché, garderait ses lignes.
    expect(within(screen.getByTestId('cad99-cadences-echues')).getAllByRole('listitem'))
      .toHaveLength(ECHUES.results.length)
    fireEvent.click(within(panne).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('echues-panne')).not.toBeInTheDocument())
    expect(crmApi.getCadencesEchues).toHaveBeenLastCalledWith({ jours: 14 })
  })

  it('panne à la première lecture : bloc « Réessayer », le clic affiche la liste', async () => {
    crmApi.getCadencesEchues.mockRejectedValueOnce(new Error('réseau'))
    mount()
    const panne = await screen.findByTestId('echues-panne')
    expect(panne).toHaveTextContent('La liste des suivis à clore n’a pas pu être chargée.')
    fireEvent.click(within(panne).getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('1 suivi en retard à clore')).toBeInTheDocument()
    expect(screen.queryByTestId('echues-panne')).not.toBeInTheDocument()
  })

  it('F6 — le compte « à clore » ne se dit que sur une file chargée : ni en chargement, ni en panne', async () => {
    let refuser = () => {}
    crmApi.getRelanceEtapesDues.mockReturnValueOnce(new Promise((_, r) => { refuser = r }))
    mount()
    await waitFor(() => expect(crmApi.getCadencesEchues).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.queryByText(/en retard à clore/)).not.toBeInTheDocument()
    await act(async () => { refuser(new Error('réseau')) })
    expect(screen.queryByText(/en retard à clore/)).not.toBeInTheDocument()
  })
})
