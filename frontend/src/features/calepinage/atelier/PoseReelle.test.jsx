/* CALX367 — l'onglet « Pose réelle » de l'atelier.

   Tout ce qui est affirmé ici l'est sur l'échantillon COMMITTÉ
   `apps/calepinage/contract_samples/calepinage_asbuilt_ecarts.json` (CALX337,
   `reponseContrat`) — jamais une charge utile écrite à la main : le test
   backend jumeau (`tests/test_calx366_pose_reelle.py`) rejoue le MÊME
   fichier, les deux moitiés ne peuvent donc pas diverger.

   Ce qui est prouvé :
   1. la grille rend un pan par ligne : prévu, posé saisissable, écart du
      SERVEUR, écarts de position ;
   2. un pan SANS saisie affiche un écart VIDE et la mention — jamais `0` ;
   3. « Enregistrer » envoie la saisie du pan ; la réponse remplace la grille ;
   4. un refus 400 s'affiche SOUS le champ du pan fautif et le bandeau NOMME le
      pan et le champ (`pan`, puis `modules_poses`, les deux refus du contrat) ;
   5. « Créer une version depuis les écarts » appelle la porte et affiche la
      version gelée ; un refus `creer_version` s'affiche sous le bouton. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { StrictMode } from 'react'
import { render, screen, cleanup, fireEvent, within, waitFor, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      poseReelle: vi.fn(),
      enregistrerPoseReelle: vi.fn(),
      creerVersionPoseReelle: vi.fn(),
    },
  },
}))

import calepinageApi from '../../../api/calepinageApi'
import PoseReelle from './PoseReelle'

const NOM = 'calepinage_asbuilt_ecarts'
const echantillon = (variante) => exempleContrat('calepinage', NOM, variante)

const servir = (variante) => {
  calepinageApi.calepinages.poseReelle
    .mockResolvedValue(reponseContrat('calepinage', NOM, variante))
}

const rendre = () => render(
  <MemoryRouter><PoseReelle calepinageId={1} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PoseReelle (CALX367) — la grille des pans', () => {
  it('rend un pan par ligne avec son prévu, son posé et l’écart du serveur', async () => {
    servir('exemple')
    rendre()
    const grille = await screen.findByTestId('cal-pose-grille')

    const exemple = echantillon('exemple')
    const lignes = within(grille).getAllByRole('row').slice(1)
    expect(lignes).toHaveLength(exemple.lignes.length)
    const panB = within(grille).getByTestId('cal-pose-ligne-z2')
    expect(within(panB).getByTestId('cal-pose-prevu-z2')).toHaveTextContent('4')
    expect(within(panB).getByTestId('cal-pose-modules-z2')).toHaveValue('3')
    expect(within(panB).getByTestId('cal-pose-ecart-z2')).toHaveTextContent('-1')
    expect(within(panB).getByTestId('cal-pose-position-z2'))
      .toHaveValue(exemple.lignes[1].ecarts_position)
    expect(screen.getByTestId('cal-pose-source')).toHaveTextContent('total posé 11')
  })

  it('un pan SANS saisie affiche un écart VIDE et la mention — jamais 0', async () => {
    servir('exemple')
    rendre()
    const grille = await screen.findByTestId('cal-pose-grille')
    const panC = within(grille).getByTestId('cal-pose-ligne-z3')
    expect(within(panC).getByTestId('cal-pose-ecart-z3').textContent).toBe('')
    expect(within(panC).getByTestId('cal-pose-modules-z3')).toHaveValue('')
    expect(within(panC).getByTestId('cal-pose-mention-z3'))
      .toHaveTextContent(echantillon('exemple').lignes[2].mention)
  })

  it('aucun pan relevé : le total posé n’est pas un zéro', async () => {
    servir('exemple_vide')
    rendre()
    expect(await screen.findByTestId('cal-pose-source')).toHaveTextContent('aucun pan relevé')
    for (const ligne of echantillon('exemple_vide').lignes) {
      expect(screen.getByTestId(`cal-pose-ecart-${ligne.zone_id}`).textContent).toBe('')
    }
  })

  it('une réponse sans pan dit ce qui manque', async () => {
    calepinageApi.calepinages.poseReelle.mockResolvedValue({ data: {} })
    rendre()
    expect(await screen.findByTestId('cal-pose-vide')).toHaveTextContent('Aucun pan prévu')
  })
})

describe('PoseReelle (CALX367) — saisir un pan', () => {
  it('« Enregistrer » envoie la saisie du pan, la réponse remplace la grille', async () => {
    servir('exemple_vide')
    calepinageApi.calepinages.enregistrerPoseReelle
      .mockResolvedValue(reponseContrat('calepinage', NOM, 'exemple'))
    rendre()
    const grille = await screen.findByTestId('cal-pose-grille')
    const corps = echantillon('corps_saisie')

    fireEvent.change(within(grille).getByTestId('cal-pose-modules-z2'),
      { target: { value: String(corps.modules_poses) } })
    fireEvent.change(within(grille).getByTestId('cal-pose-position-z2'),
      { target: { value: corps.ecarts_position } })
    fireEvent.change(within(grille).getByTestId('cal-pose-date-z2'),
      { target: { value: corps.releve_le } })
    fireEvent.click(within(grille).getByTestId('cal-pose-enregistrer-z2'))

    expect(await screen.findByTestId('cal-pose-message')).toHaveTextContent('PAN-B')
    expect(calepinageApi.calepinages.enregistrerPoseReelle).toHaveBeenCalledWith(1, {
      pan: 'z2', // ACAL268 — l'identifiant STABLE du pan, plus son libellé
      modules_poses: String(corps.modules_poses),
      ecarts_position: corps.ecarts_position,
      releve_le: corps.releve_le,
    })
    expect(screen.getByTestId('cal-pose-ecart-z2')).toHaveTextContent('-1')
  })

  // Lot 22 (reprise 74ec38028) — un `type="number"` laissait un Chrome en anglais avaler la virgule : « 1,5 » partait
  // en 15 modules, sans un mot. La saisie reste affichée telle quelle et part en 1.5 — jamais 15 ; le serveur la juge.
  it('« 1,5 » tapé n’est jamais lu 15 : affiché tel quel, envoyé en 1.5', async () => {
    servir('exemple_vide')
    calepinageApi.calepinages.enregistrerPoseReelle
      .mockResolvedValue(reponseContrat('calepinage', NOM, 'exemple'))
    rendre()
    const grille = await screen.findByTestId('cal-pose-grille')
    fireEvent.change(within(grille).getByTestId('cal-pose-modules-z2'), { target: { value: '1,5' } })
    expect(within(grille).getByTestId('cal-pose-modules-z2')).toHaveValue('1,5')
    fireEvent.click(within(grille).getByTestId('cal-pose-enregistrer-z2'))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerPoseReelle).toHaveBeenCalled())
    expect(calepinageApi.calepinages.enregistrerPoseReelle.mock.calls[0][1].modules_poses).toBe('1.5')
  })

  // ACHT1524 — la panne rare « 1,5 » lu « 1.5 » (tombée une fois en file) n'était pas une affaire de langue du
  // poste : c'était une COURSE. Si la frappe arrive avant que React ait joué l'effet de montage du champ, l'ancien
  // champ prenait sa prop vide pour une valeur venue d'ailleurs, vidait « 1,5 », puis l'écho l'écrivait « 1.5 ».
  // Les deux tests voisins ne tombaient dessus que par hasard d'horloge. Ici l'ordre est FORCÉ : la frappe part
  // dans le rappel d'observation du DOM, c'est-à-dire dans le tour même où la ligne apparaît, avant tout effet.
  it('une frappe partie dans le tour où la ligne apparaît garde « 1,5 » (ordre forcé, sans hasard d’horloge)', async () => {
    servir('exemple_vide')
    calepinageApi.calepinages.enregistrerPoseReelle
      .mockResolvedValue(reponseContrat('calepinage', NOM, 'exemple'))
    let champ = null
    const guet = new MutationObserver(() => {
      const trouve = document.querySelector('[data-testid="cal-pose-modules-z2"]')
      if (!trouve || champ) return
      champ = trouve
      fireEvent.change(champ, { target: { value: '1,5' } })
    })
    guet.observe(document.body, { childList: true, subtree: true })
    try {
      rendre()
      await waitFor(() => expect(champ).not.toBeNull())
    } finally {
      guet.disconnect()
    }
    expect(champ).toHaveValue('1,5')
    fireEvent.click(screen.getByTestId('cal-pose-enregistrer-z2'))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerPoseReelle).toHaveBeenCalled())
    expect(calepinageApi.calepinages.enregistrerPoseReelle.mock.calls[0][1].modules_poses).toBe('1.5')
  })

  // Lot 69 — un chargement qui arrive APRÈS le début de la saisie (réseau lent ; ici le second
  // chargement du montage en mode strict) ne réécrit pas le pan touché ; les autres pans le prennent.
  it('un chargement tardif ne réécrit pas « 1,5 » déjà tapé ; il remplit les pans non touchés', async () => {
    let livrerTard
    calepinageApi.calepinages.poseReelle
      .mockResolvedValueOnce(reponseContrat('calepinage', NOM, 'exemple_vide'))
      .mockReturnValueOnce(new Promise((resoudre) => { livrerTard = resoudre }))
    calepinageApi.calepinages.enregistrerPoseReelle
      .mockResolvedValue(reponseContrat('calepinage', NOM, 'exemple'))
    render(<StrictMode><MemoryRouter><PoseReelle calepinageId={1} /></MemoryRouter></StrictMode>)
    const grille = await screen.findByTestId('cal-pose-grille')
    expect(calepinageApi.calepinages.poseReelle).toHaveBeenCalledTimes(2)
    fireEvent.change(within(grille).getByTestId('cal-pose-modules-z2'), { target: { value: '1,5' } })
    await act(async () => { livrerTard(reponseContrat('calepinage', NOM, 'exemple')) })
    expect(within(grille).getByTestId('cal-pose-modules-z2')).toHaveValue('1,5')
    expect(within(grille).getByTestId('cal-pose-modules-z1'))
      .toHaveValue(String(echantillon('exemple').lignes[0].modules_poses))
    fireEvent.click(within(grille).getByTestId('cal-pose-enregistrer-z2'))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerPoseReelle).toHaveBeenCalled())
    expect(calepinageApi.calepinages.enregistrerPoseReelle.mock.calls[0][1].modules_poses).toBe('1.5')
  })

  it('refus `modules_poses` : SOUS le champ du pan fautif, le bandeau nomme pan et champ', async () => {
    servir('exemple')
    const refus = echantillon('refus_modules_poses')
    calepinageApi.calepinages.enregistrerPoseReelle
      .mockRejectedValue({ response: { status: 400, data: refus } })
    rendre()
    const grille = await screen.findByTestId('cal-pose-grille')
    fireEvent.click(within(grille).getByTestId('cal-pose-enregistrer-z1'))

    const erreur = await screen.findByTestId('cal-pose-erreur-modules-z1')
    expect(erreur).toHaveTextContent(refus.modules_poses)
    expect(within(within(grille).getByTestId('cal-pose-ligne-z1'))
      .getByTestId('cal-pose-erreur-modules-z1')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-pose-erreur-modules-z2')).toBeNull()
    const bandeau = screen.getByTestId('cal-pose-bandeau')
    expect(bandeau).toHaveTextContent('PAN-A')
    expect(bandeau).toHaveTextContent('modules posés')
    expect(bandeau.textContent).not.toMatch(/modules_poses/)
    expect(bandeau.textContent).not.toMatch(/non enregistré/i)
  })

  it('refus `pan` : sous la cellule du pan fautif', async () => {
    servir('exemple')
    const refus = echantillon('refus_pan_inconnu')
    calepinageApi.calepinages.enregistrerPoseReelle
      .mockRejectedValue({ response: { status: 400, data: refus } })
    rendre()
    const grille = await screen.findByTestId('cal-pose-grille')
    fireEvent.click(within(grille).getByTestId('cal-pose-enregistrer-z3'))

    expect(await screen.findByTestId('cal-pose-erreur-pan-z3')).toHaveTextContent(refus.pan)
    expect(screen.getByTestId('cal-pose-bandeau')).toHaveTextContent('pan')
  })
})

describe('PoseReelle (ACAL246) — brouillons, date par ligne, message de version', () => {
  it('garde les brouillons des autres pans après un enregistrement', async () => {
    servir('exemple_vide')
    calepinageApi.calepinages.enregistrerPoseReelle
      .mockResolvedValue(reponseContrat('calepinage', NOM, 'exemple'))
    rendre()
    const grille = await screen.findByTestId('cal-pose-grille')
    fireEvent.change(within(grille).getByTestId('cal-pose-modules-z1'), { target: { value: '5' } })
    fireEvent.change(within(grille).getByTestId('cal-pose-modules-z2'), { target: { value: '6' } })
    expect(screen.getByTestId('cal-pose-brouillon-z2')).toBeInTheDocument()
    fireEvent.click(within(grille).getByTestId('cal-pose-enregistrer-z1'))
    await screen.findByTestId('cal-pose-message')
    expect(screen.getByTestId('cal-pose-modules-z2')).toHaveValue('6')
  })

  it('préremplit la date par ligne et ne l’envoie pas si inchangée', async () => {
    servir('exemple')
    calepinageApi.calepinages.enregistrerPoseReelle
      .mockResolvedValue(reponseContrat('calepinage', NOM, 'exemple'))
    rendre()
    const grille = await screen.findByTestId('cal-pose-grille')
    const date = echantillon('exemple').lignes[0].releve_le
    expect(within(grille).getByTestId('cal-pose-date-z1')).toHaveValue(date)
    fireEvent.click(within(grille).getByTestId('cal-pose-enregistrer-z1'))
    await screen.findByTestId('cal-pose-message')
    const corps = calepinageApi.calepinages.enregistrerPoseReelle.mock.calls[0][1]
    expect(corps).not.toHaveProperty('releve_le')
  })

  it('message « déjà gelée » quand le serveur répond 200', async () => {
    servir('exemple')
    calepinageApi.calepinages.creerVersionPoseReelle.mockResolvedValue({
      ...reponseContrat('calepinage', NOM, 'exemple_version_creee'), status: 200,
    })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-pose-creer-version'))
    expect(await screen.findByTestId('cal-pose-message')).toHaveTextContent('déjà gelée')
  })
})

describe('PoseReelle (CALX367) — créer une version depuis les écarts', () => {
  it('appelle la porte et affiche la version gelée', async () => {
    servir('exemple')
    calepinageApi.calepinages.creerVersionPoseReelle
      .mockResolvedValue(reponseContrat('calepinage', NOM, 'exemple_version_creee'))
    rendre()
    fireEvent.click(await screen.findByTestId('cal-pose-creer-version'))

    const version = echantillon('exemple_version_creee').version_creee
    expect(await screen.findByTestId('cal-pose-version')).toHaveTextContent(`n° ${version}`)
    expect(screen.getByTestId('cal-pose-message')).toHaveTextContent(`Version n° ${version}`)
    expect(calepinageApi.calepinages.creerVersionPoseReelle).toHaveBeenCalledWith(1)
  })

  it('un refus `creer_version` s’affiche sous le bouton, le bandeau le nomme', async () => {
    servir('exemple_vide')
    const message = 'Aucun pan n’a été relevé sur le chantier : il n’y a aucun écart à figer en version.'
    calepinageApi.calepinages.creerVersionPoseReelle
      .mockRejectedValue({ response: { status: 400, data: { creer_version: message } } })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-pose-creer-version'))

    expect(await screen.findByTestId('cal-pose-erreur-creer_version')).toHaveTextContent(message)
    expect(screen.getByTestId('cal-pose-bandeau')).toHaveTextContent('Version refusée')
    expect(screen.getByTestId('cal-pose-bandeau').textContent).not.toMatch(/creer_version/)
  })

  it('lot 22 — un refus rangé sous une AUTRE clé s’affiche en clair (texte seul, jamais la clé ni l’enveloppe `error`)', async () => {
    servir('exemple')
    const enveloppe = { code: 'validation_error', message: 'Requête invalide.', fields: {}, request_id: 'r-9' }
    calepinageApi.calepinages.enregistrerPoseReelle.mockRejectedValue({ response: { status: 400, data: {
      ecarts_position: ['Un écart de position est illisible.'], error: enveloppe,
    } } })
    rendre()
    const grille = await screen.findByTestId('cal-pose-grille')
    fireEvent.click(within(grille).getByTestId('cal-pose-enregistrer-z1'))

    expect(await screen.findByTestId('cal-pose-erreur-autre')).toHaveTextContent('Un écart de position est illisible.')
    const bandeau = screen.getByTestId('cal-pose-bandeau')
    expect(bandeau).toHaveTextContent('Saisie refusée — pan PAN-A')
    expect(bandeau.textContent).not.toMatch(/ecarts_position|error/)
    expect(screen.getByTestId('cal-pose-reelle').textContent).not.toMatch(/\[object Object\]|request_id|ecarts_position/)
  })

  it('lot 22 — un refus qui ne porte que l’enveloppe `error` : la phrase de repli, jamais l’objet', async () => {
    servir('exemple_vide')
    calepinageApi.calepinages.creerVersionPoseReelle.mockRejectedValue({ response: { status: 400, data: {
      error: { code: 'validation_error', message: 'Requête invalide.', fields: {}, request_id: 'r-10' },
    } } })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-pose-creer-version'))

    expect(await screen.findByTestId('cal-pose-erreur-detail')).toHaveTextContent('La version a été refusée par le serveur.')
    expect(screen.getByTestId('cal-pose-bandeau')).toHaveTextContent('Version refusée')
  })
})

describe('PoseReelle — écriture restée sans réponse', () => {
  const EXPIRE = { code: 'ECONNABORTED' }
  const saisir = async () => {
    rendre()
    const grille = await screen.findByTestId('cal-pose-grille')
    fireEvent.change(within(grille).getByTestId('cal-pose-position-z2'), { target: { value: 'Décalé de 10 cm' } })
    fireEvent.click(within(grille).getByTestId('cal-pose-enregistrer-z2'))
  }

  it('la relecture porte la saisie du pan : dit enregistrée', async () => {
    const avant = reponseContrat('calepinage', NOM, 'exemple_vide')
    let corps = null
    calepinageApi.calepinages.poseReelle.mockImplementation(async () => (corps ? {
      data: {
        ...avant.data,
        lignes: avant.data.lignes.map((l) => (String(l.zone_id ?? l.pan) === corps.pan
          ? { ...l, ecarts_position: corps.ecarts_position } : l)),
      },
    } : avant))
    calepinageApi.calepinages.enregistrerPoseReelle
      .mockImplementation(async (id, envoye) => { corps = envoye; throw EXPIRE })
    await saisir()
    expect(await screen.findByTestId('cal-pose-message')).toHaveTextContent('enregistrée')
    expect(screen.queryByText(/refusée par le serveur/)).toBeNull()
  })

  it('la relecture montre l’ancien état : l’échec est dit en clair, jamais un refus', async () => {
    servir('exemple_vide')
    calepinageApi.calepinages.enregistrerPoseReelle.mockRejectedValue(EXPIRE)
    await saisir()
    expect(await screen.findByTestId('cal-pose-erreur-detail', {}, { timeout: 4500 }))
      .toHaveTextContent('n’est pas confirmé')
    expect(screen.queryByText(/refusée/)).toBeNull()
    expect(screen.queryByTestId('cal-pose-message')).toBeNull()
  })
})

describe('PoseReelle — version restée sans réponse', () => {
  const creer = async () => {
    calepinageApi.calepinages.creerVersionPoseReelle.mockRejectedValue({ code: 'ECONNABORTED' })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-pose-creer-version'))
  }

  it('la relecture porte une version nouvelle : dit gelée, pas « déjà gelée »', async () => {
    const creee = echantillon('exemple_version_creee').version_creee
    calepinageApi.calepinages.poseReelle
      .mockResolvedValueOnce(reponseContrat('calepinage', NOM, 'exemple'))
      .mockResolvedValue({ ...reponseContrat('calepinage', NOM, 'exemple_version_creee'), status: 200 })
    await creer()
    expect(await screen.findByTestId('cal-pose-message')).toHaveTextContent(`Version n° ${creee} gelée depuis`)
    expect(screen.queryByTestId('cal-pose-bandeau')).toBeNull()
  })

  it('la relecture porte la même version qu’avant : non confirmée, jamais « refusée »', async () => {
    servir('exemple')
    await creer()
    expect(await screen.findByTestId('cal-pose-erreur-detail', {}, { timeout: 4500 }))
      .toHaveTextContent('la version n’est pas confirmée')
    expect(screen.getByTestId('cal-pose-bandeau')).toHaveTextContent('Version non confirmée')
    expect(screen.queryByTestId('cal-pose-message')).toBeNull()
  }, 15000)
})
