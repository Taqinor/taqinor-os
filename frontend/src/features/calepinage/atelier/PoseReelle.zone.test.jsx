/* ACAL268 — l'écran Pose réelle est indexé par `zone_id`.

   Deux pans de même libellé (« Pan A ») sont deux lignes INDÉPENDANTES (clé
   React et état des saisies par identifiant stable du pan, plus par
   `ligne.pan`), et une ligne ORPHELINE (pan supprimé du document) est montrée
   hors totaux avec « Retirer » (DELETE pose-reelle/<zone_id>/).

   Réponses au format COMMITTÉ `calepinage_asbuilt_ecarts.json` : l'exemple du
   contrat, dont deux lignes reçoivent le même libellé. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'

// La porte pose-reelle/ (lecture, saisie, version) + le DELETE d'ACAL268.
const PORTES_POSE = vi.hoisted(() => ['poseReelle', 'enregistrerPoseReelle',
  'creerVersionPoseReelle', 'supprimerPoseReelle'])
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: Object.fromEntries(PORTES_POSE.map((nom) => [nom, vi.fn()])) },
}))

import calepinageApi from '../../../api/calepinageApi'
import PoseReelle from './PoseReelle'

/** L'exemple du contrat, où les pans z1 et z2 portent le libellé « Pan A ». */
const avecLibellesDupliques = () => {
  const reponse = reponseContrat('calepinage', 'calepinage_asbuilt_ecarts', 'exemple')
  const donnees = JSON.parse(JSON.stringify(reponse.data))
  donnees.lignes = donnees.lignes.map((ligne) => (
    ['z1', 'z2'].includes(ligne.zone_id)
      ? { ...ligne, pan: 'Pan A', libelle: 'Pan A' }
      : ligne
  ))
  return { data: donnees }
}

const rendre = () => render(
  <ConfirmProvider><MemoryRouter><PoseReelle calepinageId={1} /></MemoryRouter></ConfirmProvider>,
)

beforeEach(() => {
  vi.clearAllMocks()
  calepinageApi.calepinages.poseReelle.mockResolvedValue(avecLibellesDupliques())
  calepinageApi.calepinages.enregistrerPoseReelle.mockResolvedValue(avecLibellesDupliques())
  calepinageApi.calepinages.supprimerPoseReelle.mockResolvedValue({ status: 204 })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PoseReelle — indexée par zone_id (ACAL268)', () => {
  it('libellés dupliqués indépendants et orphelin retirable', async () => {
    rendre()
    await screen.findByTestId('cal-pose-grille')

    // Deux « Pan A » : deux lignes, deux saisies indépendantes.
    expect(screen.getByTestId('cal-pose-ligne-z1')).toHaveTextContent('Pan A')
    expect(screen.getByTestId('cal-pose-ligne-z2')).toHaveTextContent('Pan A')
    fireEvent.change(screen.getByTestId('cal-pose-modules-z1'), { target: { value: '7' } })
    expect(screen.getByTestId('cal-pose-modules-z1')).toHaveValue('7')
    expect(screen.getByTestId('cal-pose-modules-z2')).toHaveValue('3')

    fireEvent.click(screen.getByTestId('cal-pose-enregistrer-z1'))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerPoseReelle).toHaveBeenCalled())
    const [, corps] = calepinageApi.calepinages.enregistrerPoseReelle.mock.calls[0]
    expect(corps.pan).toBe('z1')
    expect(corps.modules_poses).toBe('7')

    // L'orphelin (z9) est signalé hors totaux et se RETIRE par DELETE.
    expect(screen.getByTestId('cal-pose-orphelin-z9')).toHaveTextContent('hors totaux')
    expect(screen.queryByTestId('cal-pose-enregistrer-z9')).toBeNull()
    fireEvent.click(screen.getByTestId('cal-pose-retirer-z9'))
    // AERR114 — boîte maison nommée ; Annuler ⇒ aucun DELETE, Retirer ⇒ DELETE.
    let boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('Retirer le relevé du pan')
    fireEvent.click(within(boite).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(calepinageApi.calepinages.supprimerPoseReelle).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('cal-pose-retirer-z9'))
    boite = await screen.findByRole('alertdialog')
    fireEvent.click(within(boite).getByRole('button', { name: 'Retirer' }))
    await waitFor(() => expect(calepinageApi.calepinages.supprimerPoseReelle)
      .toHaveBeenCalledWith(1, 'z9'))
    await waitFor(() => expect(calepinageApi.calepinages.poseReelle).toHaveBeenCalledTimes(2))
  })
})

describe('PoseReelle — retrait resté sans réponse', () => {
  const retirer = async () => {
    calepinageApi.calepinages.supprimerPoseReelle.mockRejectedValue({ code: 'ECONNABORTED' })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-pose-retirer-z9'))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Retirer' }))
  }

  it('la relecture ne porte plus la ligne : dit retiré', async () => {
    const sans = avecLibellesDupliques()
    sans.data.lignes = sans.data.lignes.filter((l) => l.zone_id !== 'z9')
    calepinageApi.calepinages.poseReelle.mockResolvedValueOnce(avecLibellesDupliques()).mockResolvedValue(sans)
    await retirer()
    expect(await screen.findByTestId('cal-pose-message')).toHaveTextContent('retiré')
    expect(screen.queryByTestId('cal-pose-bandeau')).toBeNull()
    expect(screen.queryByTestId('cal-pose-ligne-z9')).toBeNull()
  })

  it('la relecture porte encore la ligne : non confirmé, jamais « refusé »', async () => {
    await retirer()
    expect(await screen.findByTestId('cal-pose-bandeau', {}, { timeout: 4500 })).toHaveTextContent('Retrait non confirmé')
    expect(screen.getByTestId('cal-pose-reelle')).toHaveTextContent('le retrait n’est pas confirmé')
    expect(screen.getByTestId('cal-pose-reelle').textContent).not.toMatch(/refusée?/)
    expect(screen.queryByTestId('cal-pose-message')).toBeNull()
  }, 15000)
})
