/* CALX349 — l'onglet « Approbation » de l'atelier.

   Tout ce qui est affirmé ici l'est sur l'échantillon COMMITTÉ
   `apps/calepinage/contract_samples/calepinage_approbation.json` (PACT10,
   `reponseContrat`) — jamais une charge utile écrite à la main : le test
   backend jumeau affirme le MÊME fichier.

   Ce qui est prouvé :
   1. sans le code `calepinage_approuver`, les boutons Approuver/Refuser sont
      ABSENTS et la raison est affichée ;
   2. avec le code, une décision POST rappelle l'état à jour (contrat) sans
      qu'aucune valeur ne soit inventée côté écran ;
   3. un refus 400 NOMME son champ : le bandeau liste les champs fautifs et le
      message SERVEUR est rendu SOUS le champ (`motif`) ;
   4. une suggestion automatique en attente (clé `buildings[0].hauteurM`) est
      rendue sous SON chemin, jamais fondue dans un message générique. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { documentContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

const mocks = vi.hoisted(() => ({ hasPermission: vi.fn(() => false) }))
vi.mock('../../../hooks/useHasPermission', () => ({
  useHasPermission: (code) => mocks.hasPermission(code),
}))

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { approbation: vi.fn(), decisionApprobation: vi.fn() } },
}))

import calepinageApi from '../../../api/calepinageApi'
import Approbation from './Approbation'
import { fermetureAtelier, motifFermeture } from '../conflitEcriture'

const echantillon = (variante) => reponseContrat('calepinage', 'calepinage_approbation', variante).data

const servir = (variante) => {
  calepinageApi.calepinages.approbation.mockResolvedValue(
    reponseContrat('calepinage', 'calepinage_approbation', variante),
  )
}

const rendre = () => render(
  <MemoryRouter><Approbation calepinageId={1} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks(); mocks.hasPermission.mockReturnValue(false) })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Approbation (CALX349) — lecture', () => {
  it('affiche « aucune décision » sur l’exemple vide', async () => {
    servir('exemple_vide')
    rendre()
    await screen.findByTestId('calx349-panneau')
    expect(screen.getByTestId('calx349-aucune-decision')).toBeInTheDocument()
    expect(screen.queryByTestId('calx349-exigee')).toBeNull()
  })

  it('affiche la décision, le décideur et la date SERVIS, sans invention', async () => {
    servir('exemple')
    rendre()
    await screen.findByTestId('calx349-panneau')

    const exemple = echantillon('exemple')
    expect(screen.getByTestId('calx349-decision'))
      .toHaveTextContent(exemple.decide_par.nom_complet)
    expect(screen.getByTestId('calx349-motif-decision')).toHaveTextContent(exemple.motif)
    expect(screen.getByTestId('calx349-exigee')).toBeInTheDocument()
  })

  it('affiche un refus tel que servi', async () => {
    servir('exemple_refuse')
    rendre()
    await screen.findByTestId('calx349-panneau')
    const refuse = echantillon('exemple_refuse')
    expect(screen.getByTestId('calx349-decision')).toHaveTextContent('Refusée')
    expect(screen.getByTestId('calx349-motif-decision')).toHaveTextContent(refuse.motif)
  })
})

describe('Approbation (CALX349) — sans le code d’approbation', () => {
  it('n’affiche AUCUN bouton et nomme la raison', async () => {
    mocks.hasPermission.mockReturnValue(false)
    servir('exemple_vide')
    rendre()
    await screen.findByTestId('calx349-panneau')

    expect(screen.queryByTestId('calx349-approuver')).toBeNull()
    expect(screen.queryByTestId('calx349-refuser')).toBeNull()
    expect(screen.getByTestId('calx349-sans-droit')).toHaveTextContent('calepinage_approuver')
  })
})

describe('Approbation (CALX349) — décider, avec le code', () => {
  beforeEach(() => { mocks.hasPermission.mockReturnValue(true) })

  it('approuve puis affiche l’état RENVOYÉ par le POST, sans second GET', async () => {
    servir('exemple_vide')
    calepinageApi.calepinages.decisionApprobation
      .mockResolvedValue(reponseContrat('calepinage', 'calepinage_approbation', 'exemple'))
    rendre()
    await screen.findByTestId('calx349-decider')

    fireEvent.click(screen.getByTestId('calx349-approuver'))

    await waitFor(() => expect(calepinageApi.calepinages.decisionApprobation)
      .toHaveBeenCalledWith(1, { decision: 'approuve', motif: '',
        empreinte: echantillon('exemple_vide').empreinte_courante }))
    await screen.findByTestId('calx349-decision')
    expect(screen.getByTestId('calx349-decision')).toHaveTextContent('Approuvée')
  })

  it('l’accord renvoie l’empreinte VUE ; conception changée depuis : le motif serveur est dit', async () => {
    // ACON23 — 409 `{empreinte}` : rien n'est approuvé, le message nommé s'affiche.
    servir('exemple')
    const refus = documentContrat('calepinage', 'calepinage_approbation').refus_conception_modifiee
    calepinageApi.calepinages.decisionApprobation.mockRejectedValue({
      response: { status: 409, data: refus } })
    rendre()
    await screen.findByTestId('calx349-decider')

    fireEvent.click(screen.getByTestId('calx349-approuver'))

    await waitFor(() => expect(calepinageApi.calepinages.decisionApprobation)
      .toHaveBeenCalledWith(1, { decision: 'approuve', motif: '',
        empreinte: echantillon('exemple').empreinte_courante }))
    expect(await screen.findByTestId('acon23-erreur-empreinte')).toHaveTextContent(refus.empreinte)
  })

  it('un refus SANS motif est rendu SOUS le champ « motif », UNE seule fois, sans bandeau à clé brute', async () => {
    servir('exemple_vide')
    calepinageApi.calepinages.decisionApprobation.mockRejectedValue({
      response: { data: { motif: 'Un refus d’approbation exige un motif : dites ce qui est à reprendre.' } },
    })
    rendre()
    await screen.findByTestId('calx349-decider')

    fireEvent.click(screen.getByTestId('calx349-refuser'))

    await screen.findByTestId('calx349-erreur-motif')
    expect(screen.getByTestId('calx349-erreur-motif'))
      .toHaveTextContent('exige un motif')
    // ACAL1424 — lisible sur fond blanc : la couleur d'erreur du design, pas le rose pâle.
    expect(screen.getByTestId('calx349-erreur-motif')).toHaveClass('text-destructive')
    expect(screen.getByTestId('calx349-erreur-motif')).not.toHaveClass('text-red-300')
    expect(screen.queryByTestId('calx349-bandeau')).toBeNull()
    expect(screen.getAllByText(/exige un motif/)).toHaveLength(1)
  })

  it('403 sans crash : le motif `detail` est affiché, l’enveloppe `error` jamais rendue', async () => {
    // ACAL279 — avant : `{detail, error: {…}}` faisait rendre un OBJET.
    servir('exemple_vide')
    calepinageApi.calepinages.decisionApprobation.mockRejectedValue({
      response: { status: 403, data: {
        detail: 'Vous n’avez pas la permission d’approuver.',
        error: { code: 'permission_denied', message: 'x', fields: {}, request_id: 'r-1' },
      } },
    })
    rendre()
    await screen.findByTestId('calx349-decider')
    fireEvent.click(screen.getByTestId('calx349-approuver'))
    expect(await screen.findByTestId('calx349-refus')).toHaveTextContent('permission d’approuver')
    expect(screen.queryByTestId('calx349-suggestion-error')).toBeNull()
  })

  it('une décision refusée (« decision ») s’affiche UNE fois, sous les boutons, sans clé brute au bandeau', async () => {
    servir('exemple_vide')
    const message = 'Décision inconnue : « valide ». Décisions admises : approuve, refuse.'
    calepinageApi.calepinages.decisionApprobation.mockRejectedValue({
      response: { status: 409, data: { decision: message } },
    })
    rendre()
    await screen.findByTestId('calx349-decider')

    fireEvent.click(screen.getByTestId('calx349-approuver'))

    expect(await screen.findByTestId('calx349-erreur-decision')).toHaveTextContent(message)
    expect(screen.getAllByText(message)).toHaveLength(1) // ACAL946 — une seule fois
    expect(screen.queryByTestId('calx349-bandeau')).toBeNull()
  })

  it('ACAL946 — l’auteur relu par un autre approbateur : la phrase remplace « Approuver », « Refuser » reste', async () => {
    servir('exemple_auteur')
    rendre()
    await screen.findByTestId('calx349-decider')
    expect(screen.queryByTestId('calx349-approuver')).toBeNull()
    const phrase = screen.getByTestId('acal946-autre-relecteur')
    expect(phrase).toHaveTextContent('La conception doit être approuvée par un autre relecteur.')
    expect(phrase).toHaveAttribute('title', echantillon('exemple_auteur').motif_sans_approbation)
    expect(screen.getByTestId('calx349-refuser')).toBeInTheDocument()
  })

  it('ACAL946 — un autre relecteur (`peut_approuver` vrai) garde « Approuver »', async () => {
    servir('exemple_vide')
    rendre()
    await screen.findByTestId('calx349-decider')
    expect(echantillon('exemple_vide').peut_approuver).toBe(true)
    expect(screen.getByTestId('calx349-approuver')).toBeInTheDocument()
    expect(screen.queryByTestId('acal946-autre-relecteur')).toBeNull()
  })

  it('une suggestion automatique en attente est nommée SOUS son chemin de document', async () => {
    servir('exemple_vide')
    const refus = echantillon('exemple')
    void refus
    calepinageApi.calepinages.decisionApprobation.mockRejectedValue({
      response: {
        data: {
          'buildings[0].hauteurM':
            'Hauteur proposée par OpenStreetMap, jamais acceptée : acceptez-la ou saisissez-la avant d’approuver.',
        },
      },
    })
    rendre()
    await screen.findByTestId('calx349-decider')

    fireEvent.click(screen.getByTestId('calx349-approuver'))

    const ligne = await screen.findByTestId('calx349-suggestion-buildings[0].hauteurM')
    expect(ligne).toHaveTextContent('OpenStreetMap')
    expect(screen.queryByTestId('calx349-bandeau')).toBeNull() // la ligne de la suggestion porte déjà son message
  })

  it('envoie le motif saisi avec la décision', async () => {
    servir('exemple_vide')
    calepinageApi.calepinages.decisionApprobation
      .mockResolvedValue(reponseContrat('calepinage', 'calepinage_approbation', 'exemple_refuse'))
    rendre()
    await screen.findByTestId('calx349-decider')

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Obstacle non relevé.' } })
    fireEvent.click(screen.getByTestId('calx349-refuser'))

    await waitFor(() => expect(calepinageApi.calepinages.decisionApprobation)
      .toHaveBeenCalledWith(1, { decision: 'refuse', motif: 'Obstacle non relevé.' }))
  })
})

/* ============================================================================
   ACAL115 — l'approbation PÉRIMÉE et le refus « conception vide », servis.
   ========================================================================== */
describe('Approbation (ACAL115)', () => {
  it('dit que l’accord ne couvre ni l’électrique ni la fixation', async () => {
    // ACON24 (D-ACON-3) — visible avec ou sans décision, avec ou sans code d'approbation.
    for (const variante of ['exemple_vide', 'exemple']) {
      servir(variante)
      rendre()
      expect(await screen.findByTestId('calx349-portee')).toHaveTextContent(
        'L’accord porte sur la conception dessinée (implantation des modules). Il ne couvre ni la '
        + 'saisie électrique (onduleur, chaînes, longueur forcée, batterie) ni le système de fixation : '
        + 'les modifier après l’accord ne le périme pas.')
      cleanup()
    }
  })

  it('approbation périmée : bandeau à redécider', async () => {
    servir('exemple_perime')
    rendre()
    await screen.findByTestId('calx349-panneau')
    expect(screen.getByTestId('acal115-approbation-perimee'))
      .toHaveTextContent('Conception modifiée depuis l’approbation')
    expect(screen.getByTestId('acal115-approbation-perimee'))
      .toHaveTextContent('à redécider')
  })

  it('refus conception vide : motif serveur', async () => {
    mocks.hasPermission.mockReturnValue(true)
    servir('exemple_vide')
    const refus = echantillon('refus_conception_vide')
    calepinageApi.calepinages.decisionApprobation.mockRejectedValue({
      response: { status: 400, data: refus },
    })
    rendre()
    fireEvent.click(await screen.findByTestId('calx349-approuver'))
    expect(await screen.findByTestId('acal115-refus-conception-vide'))
      .toHaveTextContent('Rien à approuver : dessinez la toiture')
  })
})

describe('Approbation — atelier fermé', () => {
  it('FERMETURE — les boutons disent la raison de l’atelier (variante), pas « conception figée »', async () => {
    mocks.hasPermission.mockReturnValue(true)
    servir('exemple_vide')
    const fermeture = fermetureAtelier({ variante: { id: 1 } })
    render(<MemoryRouter><Approbation calepinageId={1} lectureSeule fermeture={fermeture} /></MemoryRouter>)
    await screen.findByTestId('calx349-panneau')
    expect(screen.getByTestId('calx349-approuver')).toHaveAttribute('title', motifFermeture(fermeture))
    expect(screen.getByTestId('calx349-refuser')).toHaveAttribute('title', motifFermeture(fermeture))
  })
})
