import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// CH6 — timeline de cycle de vie du chantier (remplace le simple statut) :
// (1) rend chaque étape avec son état de gate + raisons de blocage en
// français ; (2) surface la prochaine action (avancer-etape) et remonte les
// raisons de blocage d'un 400 ; (3) met en avant CH3 (recette) + CH4 (pack de
// remise) ; (4) dégrade proprement quand la société n'a configuré aucune
// étape (comportement historique préservé).

const api = vi.hoisted(() => ({
  getEtapesChantier: vi.fn(),
  avancerEtape: vi.fn(),
  getRecette: vi.fn(),
  ouvrirRecette: vi.fn(),
  getPackRemise: vi.fn(),
  genererPackRemise: vi.fn(),
}))

vi.mock('../../api/installationsApi', () => ({ default: api }))

import ChantierGateTimeline from './ChantierGateTimeline'
import { exempleContrat } from '../../test/fixtures/contractSamples'

const ETAPES_RESPONSE = {
  installation: 1,
  reference: 'CH-001',
  etape_courante: 'montage_mecanique',
  etapes: [
    {
      cle: 'etude_site', libelle: 'Étude de site', ordre: 0, bloquant: false,
      satisfait: true, raisons: [], id: 1, statut_legacy: null, courante: false,
    },
    {
      cle: 'montage_mecanique', libelle: 'Montage mécanique', ordre: 1,
      bloquant: true, satisfait: true, raisons: [], id: 2,
      statut_legacy: 'installe', courante: true,
    },
    {
      cle: 'mise_en_service', libelle: 'Mise en service', ordre: 2,
      bloquant: true, satisfait: false,
      raisons: ["Fiche de recette IEC 62446-1 non passée."],
      id: 3, statut_legacy: 'mise_en_service', courante: false,
    },
  ],
}

beforeEach(() => {
  api.getEtapesChantier.mockResolvedValue({ data: ETAPES_RESPONSE })
  api.getRecette.mockResolvedValue({ data: { installation: 1, record: null } })
  api.getPackRemise.mockResolvedValue({
    data: { installation: 1, reference: 'CH-001', pieces: [], complet: false, persiste: false },
  })
  api.avancerEtape.mockResolvedValue({ data: {} })
  api.ouvrirRecette.mockResolvedValue({ data: { id: 1, record: null } })
  api.genererPackRemise.mockResolvedValue({ data: { complet: true, pieces: [] } })
})

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ChantierGateTimeline (CH6)', () => {
  it('affiche chaque étape du parcours avec son libellé', async () => {
    render(<ChantierGateTimeline installationId={1} />)
    await waitFor(() => expect(api.getEtapesChantier).toHaveBeenCalledWith(1))
    expect(screen.getByText('Étude de site')).toBeInTheDocument()
    expect(screen.getByText('Montage mécanique')).toBeInTheDocument()
    expect(screen.getByText('Mise en service')).toBeInTheDocument()
    // Étape courante marquée explicitement.
    expect(screen.getByText('Étape en cours')).toBeInTheDocument()
  })

  it('surface la prochaine action et les raisons de blocage françaises', async () => {
    render(<ChantierGateTimeline installationId={1} />)
    await waitFor(() => expect(api.getEtapesChantier).toHaveBeenCalled())
    // Prochaine étape après « Montage mécanique » (courante) = « Mise en service ».
    expect(screen.getByText(/Avancer vers/)).toBeInTheDocument()
    // Les raisons de blocage de l'étape non satisfaite sont visibles.
    expect(screen.getByText(/Fiche de recette IEC 62446-1 non passée/)).toBeInTheDocument()
  })

  it("appelle avancer-etape et affiche les raisons d'un 400 bloqué", async () => {
    api.avancerEtape.mockRejectedValue({
      response: { data: { detail: 'Étape bloquée : une condition n’est pas remplie.', raisons: ['Checklist incomplète.'] } },
    })
    render(<ChantierGateTimeline installationId={1} />)
    await waitFor(() => expect(api.getEtapesChantier).toHaveBeenCalled())
    fireEvent.click(await screen.findByTestId('ch6-avancer-btn'))
    await waitFor(() => expect(api.avancerEtape).toHaveBeenCalledWith(1, 'mise_en_service'))
    await waitFor(() =>
      expect(screen.getByTestId('ch6-blocked-reasons')).toHaveTextContent('Checklist incomplète.'))
  })

  // ACHT1432 — décision fondateur 19/12/2026 : le Technicien n'avance pas la
  // fiche (`peutAvancer` servi depuis `peut_modifier`), il voit l'étape suivante.
  it('peutAvancer faux : prochaine étape lisible, aucun bouton « Avancer »', async () => {
    render(<ChantierGateTimeline installationId={1} peutAvancer={false} />)
    await waitFor(() => expect(api.getEtapesChantier).toHaveBeenCalled())
    expect(screen.getByTestId('ch6-next-action')).toHaveTextContent('Mise en service')
    expect(screen.queryByTestId('ch6-avancer-btn')).toBeNull()
    expect(api.avancerEtape).not.toHaveBeenCalled()
  })

  it('met en avant la recette CH3 et le pack de remise CH4', async () => {
    render(<ChantierGateTimeline installationId={1} />)
    await waitFor(() => expect(api.getRecette).toHaveBeenCalledWith(1))
    expect(screen.getByTestId('ch6-recette')).toHaveTextContent('Recette de mise en service')
    expect(screen.getByTestId('ch6-pack-remise')).toHaveTextContent('Pack de remise client')
  })

  it('dégrade proprement quand aucune étape n\'est configurée', async () => {
    api.getEtapesChantier.mockResolvedValue({
      data: { installation: 1, reference: 'CH-001', etape_courante: null, etapes: [] },
    })
    render(<ChantierGateTimeline installationId={1} />)
    await waitFor(() => expect(api.getEtapesChantier).toHaveBeenCalled())
    expect(screen.getByText(/Aucune étape à valider n’est configurée/)).toBeInTheDocument()
    expect(screen.queryByTestId('ch6-gate-timeline')).toBeNull()
  })

  it('sans étape configurée, la recette et le pack de remise restent saisissables (CAD177)', async () => {
    // AUD313 : la lecture n'amorce plus le cycle — une société non amorcée
    // devait quand même pouvoir saisir sa fiche de recette à l'écran.
    api.getEtapesChantier.mockResolvedValue({
      data: { installation: 1, reference: 'CH-001', etape_courante: null, etapes: [] },
    })
    render(<ChantierGateTimeline installationId={1} />)
    await waitFor(() => expect(api.getRecette).toHaveBeenCalledWith(1))
    expect(await screen.findByTestId('ch6-recette')).toHaveTextContent('Recette de mise en service')
    expect(screen.getByRole('button', { name: /fiche de recette/ })).toBeInTheDocument()
    expect(screen.getByTestId('ch6-pack-remise')).toHaveTextContent('Pack de remise client')
  })
})

describe('ChantierGateTimeline — AGR604 hors réseau (contrat parcours_etapes_chantier)', () => {
  const PARCOURS = exempleContrat('installations', 'parcours_etapes_chantier')

  it('rend l’avertissement en style info et grise l’étape sans objet', async () => {
    api.getEtapesChantier.mockResolvedValue({ data: PARCOURS })
    render(<ChantierGateTimeline installationId={214} />)
    await waitFor(() => expect(api.getEtapesChantier).toHaveBeenCalledWith(214))

    const avert = await screen.findByTestId('ch6-avertissements')
    expect(avert).toHaveTextContent(PARCOURS.etapes[0].avertissements[0])
    expect(avert.className).toContain('text-info')
    expect(avert.className).not.toContain('destructive')
    // Jamais présenté comme un blocage.
    expect(screen.queryByTestId('ch6-blocked-reasons')).toBeNull()

    const pto = screen.getAllByTestId('ch6-stage')
      .find((el) => el.dataset.cle === 'inspection_raccordement')
    expect(pto.dataset.sansObjet).toBe('true')
    expect(pto).toHaveTextContent('Sans objet (hors réseau)')
    expect(pto).not.toHaveTextContent('Étape bloquante')
  })

  it('étape ordinaire : aucune mention sans objet', async () => {
    api.getEtapesChantier.mockResolvedValue({ data: PARCOURS })
    render(<ChantierGateTimeline installationId={214} />)
    const stages = await screen.findAllByTestId('ch6-stage')
    const autorisations = stages.find((el) => el.dataset.cle === 'autorisations')
    expect(autorisations.dataset.sansObjet).toBe('false')
    expect(autorisations).not.toHaveTextContent('Sans objet')
  })
})

// rejeu C1 — le jalon « Pose prévue » dit la date de pose servie (intervention
// de pose planifiée, date_de_pose.py), pas la date saisie qui a dérivé.
describe('rejeu C1 — jalon Pose prévue', () => {
  it('affiche la date de l’intervention de pose, pas la saisie', async () => {
    render(
      <ChantierGateTimeline
        installationId={1}
        installation={{
          id: 1, date_pose_prevue: '2026-12-26',
          equipe_pose: { date_debut: '2026-12-19' },
        }}
      />,
    )
    const jalons = await screen.findByTestId('ch6-jalons')
    expect(jalons).toHaveTextContent('19/12/2026')
    expect(jalons).not.toHaveTextContent('26/12/2026')
  })

  it('« Signé » : sans date saisie, celle que la frise sert ; la date saisie prime', async () => {
    const frise = [{ cle: 'signe', etat: 'fait', date: '2026-12-01', mention: null }]
    const { rerender } = render(<ChantierGateTimeline installationId={1} installation={{ id: 1, date_signature: null, frise }} />)
    expect(await screen.findByTestId('ch6-jalons')).toHaveTextContent('01/12/2026')
    rerender(<ChantierGateTimeline installationId={1} installation={{ id: 1, date_signature: '2026-11-30', frise }} />)
    expect(screen.getByTestId('ch6-jalons')).toHaveTextContent('30/11/2026')
  })
})

describe('ChantierGateTimeline — mots de l’écran', () => {
  it('parle d’étapes, jamais de « gate »', async () => {
    render(<MemoryRouter><ChantierGateTimeline installationId={1} /></MemoryRouter>)
    expect(await screen.findByText('Étapes à valider')).toBeInTheDocument()
    expect(screen.getAllByText('Étape bloquante')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Aide — étapes à valider' }))
    expect((await screen.findAllByText('étape indicative')).length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/\bgates?\b/i)
  })
})

describe('ChantierGateTimeline — pack de remise', () => {
  const BOUTON = { name: 'Générer le pack de remise' }
  const rendre = (ecritures) => render(
    <ChantierGateTimeline installationId={1} installation={{ id: 1, ecritures }} />)

  it('génération refusée par le serveur : aucun bouton, l’état du pack reste lisible', async () => {
    api.getPackRemise.mockResolvedValue({
      data: { installation: 1, pieces: [{ present: true }, { present: false }], complet: false, persiste: false },
    })
    rendre({ pack_remise: false })
    const bloc = await screen.findByTestId('ch6-pack-remise')
    await waitFor(() => expect(bloc).toHaveTextContent('1/2 pièce(s)'))
    expect(screen.queryByRole('button', BOUTON)).toBeNull()
  })

  it.each([['permise', { pack_remise: true }], ['non servie', undefined]])('génération %s : bouton présent', async (_cas, ecritures) => {
    rendre(ecritures)
    expect(await screen.findByRole('button', BOUTON)).toBeInTheDocument()
  })

  it('la génération échoue : le motif du serveur s’affiche, puis s’efface à la réussite', async () => {
    api.genererPackRemise.mockRejectedValueOnce({
      response: { status: 409, data: { detail: 'La recette n’est pas passée.' } },
    })
    rendre({ pack_remise: true })
    fireEvent.click(await screen.findByRole('button', BOUTON))
    expect(await screen.findByRole('alert')).toHaveTextContent('La recette n’est pas passée.')
    fireEvent.click(screen.getByRole('button', BOUTON))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('échec sans motif du serveur : l’écran le dit quand même', async () => {
    api.genererPackRemise.mockRejectedValueOnce({ response: { status: 400, data: {} } })
    rendre({ pack_remise: true })
    fireEvent.click(await screen.findByRole('button', BOUTON))
    expect(await screen.findByRole('alert')).toHaveTextContent('Le pack de remise n\'a pas pu être généré.')
  })
})
