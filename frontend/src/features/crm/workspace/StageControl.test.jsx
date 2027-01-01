import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { initState } from './draftCore'
import StageControl from './StageControl'
import { PIPELINE_STAGES, STAGE_LABELS, CONVERSION_STAGE, COLD_STAGE } from '../stages'

/* LW16 — StageControl : étape, rotting, SIGNED gardé.
   LWC1 — la forme a changé (UNE pilule + menu ▾ au lieu des 6 pastilles en
   rangée) ; le CONTRAT ne change pas : onChangeStage(key) / onSigne(). On lit
   les clés/labels depuis stages.js (règle #2), jamais de littéral local. */

// Le contrôle ne patche jamais : le moindre appel réseau d'écriture le prouverait.
vi.mock('../../../api/crmApi', () => ({ default: { updateLead: vi.fn() } }))
import crmApi from '../../../api/crmApi'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const CONTACTED = PIPELINE_STAGES[1]
const QUOTE_SENT = PIPELINE_STAGES[2]

const makeState = (over = {}) => initState({
  lead: { id: 3, stage: CONTACTED, stage_since_days: 8, ...over },
  mode: 'edit',
})

// Le déclencheur est la pilule entière (cible tactile ≥44 px). Radix ouvre le
// menu au clavier (Entrée) comme au pointeur — le clavier est le chemin stable
// en jsdom.
const ouvrirMenu = (container) => {
  const trigger = container.querySelector('.lw-stagepill')
  fireEvent.keyDown(trigger, { key: 'Enter' })
  return trigger
}

describe('LW16 — StageControl', () => {
  it('CONTACTED à 8 j affiche l\'ancienneté en classe/rotting warning', () => {
    // LW33 — le compteur de jours vit dans un <span className="num"> (échelle
    // numérique dédiée) : le texte « depuis 8 jours » est désormais scindé sur
    // plusieurs nœuds, hors de portée du matcher texte par défaut de RTL
    // (qui ne concatène pas le texte de plusieurs éléments). On requête le
    // conteneur par classe puis on vérifie son textContent complet.
    const { container } = render(<StageControl state={makeState()} onChangeStage={vi.fn()} onSigne={vi.fn()} />)
    const since = container.querySelector('.lw-stage-since')
    expect(since).toHaveTextContent('depuis 8 jours')
    expect(since).toHaveAttribute('data-rotting', 'warning')
    expect(since.className).toMatch(/lw-stage-since--warning/)
  })

  it('à 2 j sur NEW, aucune teinte d\'alerte (rotting ok)', () => {
    const NEW = PIPELINE_STAGES[0]
    const { container } = render(<StageControl
      state={makeState({ stage: NEW, stage_since_days: 2 })}
      onChangeStage={vi.fn()}
      onSigne={vi.fn()}
    />)
    const since = container.querySelector('.lw-stage-since')
    expect(since).toHaveTextContent('depuis 2 jours')
    expect(since).toHaveAttribute('data-rotting', 'ok')
  })

  // L5F-230 — au repos : le titre de l'étape courante et les barres, menu fermé.
  it('au repos, un seul bouton « Changer l\'étape » et aucun menu ouvert', () => {
    const { container } = render(<StageControl state={makeState()} onChangeStage={vi.fn()} onSigne={vi.fn()} />)
    expect(container.querySelectorAll('.lw-stagepill')).toHaveLength(1)
    expect(screen.getByRole('heading', { name: STAGE_LABELS[CONTACTED] })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem')).toBeNull()
  })

  it('le groupe garde son étiquette aria « Étape du lead »', () => {
    render(<StageControl state={makeState()} onChangeStage={vi.fn()} onSigne={vi.fn()} />)
    expect(screen.getByRole('group', { name: 'Étape du lead' })).toBeInTheDocument()
  })

  it('le menu liste les étapes, la courante marquée « en cours » et jamais choisissable', async () => {
    const { container } = render(<StageControl state={makeState()} onChangeStage={vi.fn()} onSigne={vi.fn()} />)
    ouvrirMenu(container)
    const items = await screen.findAllByRole('menuitem')
    expect(items).toHaveLength(PIPELINE_STAGES.length)
    const ici = screen.getByRole('menuitem', { name: `${STAGE_LABELS[CONTACTED]}, en cours` })
    expect(ici).toHaveAttribute('aria-disabled', 'true')
    expect(ici).toHaveTextContent('en cours')
  })

  it('choisir l\'étape signée ouvre la signature (onSigne), jamais un PATCH direct', async () => {
    const onChangeStage = vi.fn()
    const onSigne = vi.fn()
    const { container } = render(<StageControl state={makeState()} onChangeStage={onChangeStage} onSigne={onSigne} />)
    ouvrirMenu(container)
    fireEvent.click(await screen.findByRole('menuitem', { name: STAGE_LABELS[CONVERSION_STAGE] }))
    expect(onSigne).toHaveBeenCalledTimes(1)
    expect(onChangeStage).not.toHaveBeenCalled()
  })

  it('choisir une autre étape appelle onChangeStage(key)', async () => {
    const onChangeStage = vi.fn()
    const { container } = render(<StageControl state={makeState()} onChangeStage={onChangeStage} onSigne={vi.fn()} />)
    ouvrirMenu(container)
    fireEvent.click(await screen.findByRole('menuitem', { name: STAGE_LABELS[QUOTE_SENT] }))
    expect(onChangeStage).toHaveBeenCalledWith(QUOTE_SENT)
  })

  it('reste un DÉCLENCHEUR : un RECUL est transmis tel quel (un seul argument), sans jugement ni écriture', async () => {
    // Le sens (avancée/recul) et la confirmation se décident dans LeadWorkspace
    // (LW16/LW23, reculer d'étape) ; ici aucun marqueur n'est ajouté, rien n'est patché.
    const onChangeStage = vi.fn()
    const { container } = render(
      <StageControl state={makeState({ stage: QUOTE_SENT })} onChangeStage={onChangeStage} onSigne={vi.fn()} />,
    )
    ouvrirMenu(container)
    fireEvent.click(await screen.findByRole('menuitem', { name: STAGE_LABELS[CONTACTED] }))
    expect(onChangeStage).toHaveBeenCalledTimes(1)
    expect(onChangeStage).toHaveBeenCalledWith(CONTACTED)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('n\'utilise aucun <select> d\'étape (StatusPill uniquement)', () => {
    const { container } = render(<StageControl state={makeState()} onChangeStage={vi.fn()} onSigne={vi.fn()} />)
    expect(container.querySelector('select')).toBeNull()
  })
})

// Maquette : un titre, de petites barres par étape (pointillé pour Froid), et
// « Froid » jamais montré comme une étape passée du parcours.
describe('menu et rangée des étapes, comme la maquette', () => {
  const rendre = (over) => render(
    <StageControl state={makeState(over)} onChangeStage={vi.fn()} onSigne={vi.fn()} />,
  )

  it('le menu porte un titre et des barres, pas de pastilles', async () => {
    const { container } = rendre()
    ouvrirMenu(container)
    const items = await screen.findAllByRole('menuitem')
    const menu = screen.getByRole('menu')
    expect(menu).toHaveTextContent('Changer l\'étape')
    const parcours = PIPELINE_STAGES.filter((key) => key !== COLD_STAGE)
    items.forEach((item, i) => {
      const key = PIPELINE_STAGES[i]
      if (key === COLD_STAGE) {
        expect(item.querySelectorAll('.lw-barres--froid')).toHaveLength(1)
        expect(item.querySelectorAll('.lw-barres u')).toHaveLength(0)
        return
      }
      expect(item.querySelectorAll('.lw-barres u')).toHaveLength(parcours.length)
      expect(item.querySelectorAll('.lw-barres u.lw-barres__plein')).toHaveLength(parcours.indexOf(key) + 1)
    })
  })

  it('hors du Froid, la barre « Froid » n\'est jamais « passée »', () => {
    const { container } = rendre({ stage: CONVERSION_STAGE })
    const froid = container.querySelector(`[data-etape="${COLD_STAGE}"]`)
    expect(froid).not.toHaveClass('lw-etapes__pas--fait')
    expect(froid).toHaveClass('lw-etapes__pas--avenir')
    expect(froid).not.toHaveTextContent('pas encore atteinte')
  })
})
