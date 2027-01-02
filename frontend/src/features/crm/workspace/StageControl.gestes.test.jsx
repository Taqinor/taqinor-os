// Nouveau fichier car : gestes à la souris et au téléphone sur les étapes ; StageControl.test.jsx garde le contrat de
// LW16.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import {
  render, screen, cleanup, fireEvent, waitFor, within,
} from '@testing-library/react'
import { initState } from './draftCore'
import StageControl from './StageControl'
import {
  PIPELINE_STAGES, STAGE_LABELS, CONVERSION_STAGE, COLD_STAGE,
} from '../stages'

/* L5F-231 — changer l'étape : deux gestes (ouvrir, choisir), rien ne change à
   l'ouverture ; Signé et Froid gardent leurs appels (leurs fenêtres sont en
   aval) ; au téléphone, une feuille monte du bas. */

const PARCOURS = PIPELINE_STAGES.filter((k) => k !== COLD_STAGE)
const [, DEUXIEME, TROISIEME] = PARCOURS

const telephone = (oui) => {
  window.matchMedia = vi.fn((requete) => ({
    matches: oui && requete === '(max-width: 767px)',
    media: requete,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }))
}

const origine = window.matchMedia
beforeEach(() => { telephone(false) })
afterEach(() => { cleanup(); window.matchMedia = origine })

const rendre = () => {
  const onChangeStage = vi.fn()
  const onSigne = vi.fn()
  const vue = render(
    <StageControl
      state={initState({ lead: { id: 3, stage: DEUXIEME, stage_since_days: 0 }, mode: 'edit' })}
      onChangeStage={onChangeStage}
      onSigne={onSigne}
    />,
  )
  return { ...vue, onChangeStage, onSigne }
}

const barre = (c, cle) => c.querySelector(`.lw-etapes__pas[data-etape="${cle}"]`)
const ouvrir = (el) => fireEvent.keyDown(el, { key: 'Enter' })
const boutonChanger = () => screen.getByRole('button', { name: /Changer l.étape/ })
const choix = (cle) => screen.findByRole('menuitem', { name: STAGE_LABELS[cle] })

describe('L5F-231 — à la souris', () => {
  it.each([
    ['le bouton « Changer l’étape »', () => boutonChanger()],
    ['une barre', (c) => barre(c, TROISIEME)],
  ])('%s ouvre le menu sous ce qui a été touché, sans rien changer ; Échap le ferme', async (_, cible) => {
    const { container, onChangeStage, onSigne } = rendre()
    const touche = cible(container)
    ouvrir(touche)
    const menu = await screen.findByRole('menu')
    expect(menu).toHaveAttribute('aria-labelledby', touche.id)
    expect(onChangeStage).not.toHaveBeenCalled()
    expect(onSigne).not.toHaveBeenCalled()
    fireEvent.keyDown(menu, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  })

  it('deux gestes : une barre puis l’étape', async () => {
    const { container, onChangeStage } = rendre()
    ouvrir(barre(container, TROISIEME))
    fireEvent.click(await choix(TROISIEME))
    expect(onChangeStage).toHaveBeenCalledExactlyOnceWith(TROISIEME)
  })

  it('« Signé… » ouvre la signature, « Froid… » passe par le même appel qu’avant', async () => {
    const { onChangeStage, onSigne } = rendre()
    ouvrir(boutonChanger())
    const signe = await choix(CONVERSION_STAGE)
    expect(signe).toHaveTextContent(`${STAGE_LABELS[CONVERSION_STAGE]}…`)
    fireEvent.click(signe)
    expect(onSigne).toHaveBeenCalledTimes(1)
    expect(onChangeStage).not.toHaveBeenCalled()
    ouvrir(boutonChanger())
    const froid = await choix(COLD_STAGE)
    expect(froid).toHaveTextContent(`${STAGE_LABELS[COLD_STAGE]}…`)
    fireEvent.click(froid)
    expect(onChangeStage).toHaveBeenCalledExactlyOnceWith(COLD_STAGE)
  })
})

describe('L5F-231 — au téléphone', () => {
  beforeEach(() => { telephone(true) })

  const ligne = (c) => c.querySelector('.lw-etapes__ligne')

  it('cinq traits et une ligne « étape 2 sur 5 · depuis aujourd’hui »', () => {
    const { container } = rendre()
    expect(container.querySelectorAll('.lw-etapes__trait')).toHaveLength(PARCOURS.length)
    expect(container.querySelector('.lw-etapes__pas')).toBeNull()
    expect(ligne(container)).toHaveTextContent(
      `${STAGE_LABELS[DEUXIEME]} · étape 2 sur ${PARCOURS.length} · depuis aujourd'hui`,
    )
  })

  it('toucher la ligne fait monter une feuille du bas, sans rien changer ; choisir la referme', async () => {
    const { container, onChangeStage, onSigne } = rendre()
    fireEvent.click(ligne(container))
    const feuille = await screen.findByRole('dialog')
    expect(feuille).toHaveClass('bottom-0')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(onChangeStage).not.toHaveBeenCalled()
    expect(onSigne).not.toHaveBeenCalled()
    fireEvent.click(within(feuille).getByRole('button', { name: STAGE_LABELS[TROISIEME] }))
    expect(onChangeStage).toHaveBeenCalledExactlyOnceWith(TROISIEME)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('« Signé… » dans la feuille ouvre la signature', async () => {
    const { container, onChangeStage, onSigne } = rendre()
    fireEvent.click(ligne(container))
    fireEvent.click(await screen.findByRole('button', { name: STAGE_LABELS[CONVERSION_STAGE] }))
    expect(onSigne).toHaveBeenCalledTimes(1)
    expect(onChangeStage).not.toHaveBeenCalled()
  })

  it('Échap ferme la feuille', async () => {
    const { container } = rendre()
    fireEvent.click(ligne(container))
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

// Défaut 6 (troisième verdict) — le serveur refuse Signé vers Froid : le choix reste listé mais inactif, la raison dite.
describe('lead signé : « Froid » n’est plus proposé', () => {
  const RAISON = `sortir de « ${STAGE_LABELS[CONVERSION_STAGE]} » d’abord`
  const rendreSigne = (oui) => {
    telephone(oui)
    const onChangeStage = vi.fn()
    render(
      <StageControl
        state={initState({ lead: { id: 3, stage: CONVERSION_STAGE, stage_since_days: 1 }, mode: 'edit' })}
        onChangeStage={onChangeStage}
        onSigne={vi.fn()}
      />,
    )
    return onChangeStage
  }

  it('à la souris : ligne du menu inactive, raison écrite', async () => {
    const onChangeStage = rendreSigne(false)
    ouvrir(boutonChanger())
    const froid = await screen.findByRole('menuitem', { name: `${STAGE_LABELS[COLD_STAGE]}, ${RAISON}` })
    expect(froid).toHaveAttribute('aria-disabled', 'true')
    expect(froid).toHaveTextContent(RAISON)
    fireEvent.click(froid)
    expect(onChangeStage).not.toHaveBeenCalled()
  })

  it('au téléphone : choix de la feuille inactif, raison écrite', () => {
    const onChangeStage = rendreSigne(true)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(STAGE_LABELS[CONVERSION_STAGE]) }))
    const froid = within(screen.getByRole('dialog'))
      .getByRole('button', { name: `${STAGE_LABELS[COLD_STAGE]}, ${RAISON}` })
    expect(froid).toBeDisabled()
    expect(froid).toHaveTextContent(RAISON)
    fireEvent.click(froid)
    expect(onChangeStage).not.toHaveBeenCalled()
  })
})
