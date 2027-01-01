// Nouveau fichier car : dessin des barres d'étape (L5F-230) ; StageControl.test.jsx garde le contrat de LW16.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { initState } from './draftCore'
import StageControl from './StageControl'
import {
  PIPELINE_STAGES, STAGE_LABELS, CONVERSION_STAGE, COLD_STAGE,
} from '../stages'

/* L5F-230 — le parcours : un titre d'étape et des barres venues de la liste des
   étapes (stages.js, miroir de STAGES.py). Aucune date n'est inventée. */

afterEach(() => { cleanup() })

const PARCOURS = PIPELINE_STAGES.filter((k) => k !== COLD_STAGE)
const [PREMIERE, DEUXIEME, TROISIEME, QUATRIEME] = PARCOURS

const passage = (id, de, vers, quand) => ({
  id, kind: 'modification', field: 'stage',
  old_value: STAGE_LABELS[de], new_value: STAGE_LABELS[vers], created_at: quand,
})

const HISTO = [passage(1, PREMIERE, DEUXIEME, '2026-12-28T10:00:00Z')]

const rendre = (lead = {}, props = {}) => render(
  <StageControl
    state={initState({
      lead: {
        id: 3, stage: DEUXIEME, stage_since_days: 0,
        date_creation: '2026-12-22T09:00:00Z', ...lead,
      },
      mode: 'edit',
    })}
    onChangeStage={vi.fn()}
    onSigne={vi.fn()}
    {...props}
  />,
)

const pas = (c) => [...c.querySelectorAll('.lw-etapes__pas')]
const barre = (c, cle) => c.querySelector(`.lw-etapes__pas[data-etape="${cle}"]`)
const detail = (c, cle) => barre(c, cle).querySelector('small').textContent

describe('L5F-230 — les barres d’étape', () => {
  it('cinq barres du parcours, dans l’ordre de la liste, avec leur nom ; Froid à part', () => {
    const { container } = rendre()
    expect(pas(container).map((p) => p.dataset.etape)).toEqual([...PARCOURS, COLD_STAGE])
    for (const cle of PIPELINE_STAGES) expect(barre(container, cle)).toHaveTextContent(STAGE_LABELS[cle])
    expect(barre(container, COLD_STAGE)).toHaveClass('lw-etapes__pas--froid')
    expect(detail(container, COLD_STAGE)).toBe('à part du parcours')
  })

  it('titre : nom de l’étape, « étape 2 sur 5 · depuis aujourd’hui »', () => {
    const { container } = rendre()
    expect(screen.getByRole('heading', { name: STAGE_LABELS[DEUXIEME] })).toBeInTheDocument()
    expect(container.querySelector('.lw-etapes__rang'))
      .toHaveTextContent(`étape 2 sur ${PARCOURS.length} · depuis aujourd'hui`)
  })

  it('le nom lu de chaque barre commence par son texte visible, puis dit son état', () => {
    const { container } = rendre({ stage: TROISIEME })
    for (const b of pas(container)) {
      const visible = [...b.children].filter((e) => !e.classList.contains('sr-only')).map((e) => e.textContent).filter(Boolean)
      expect(b).not.toHaveAttribute('aria-label')
      expect(b).toHaveAccessibleName(new RegExp(`^${visible.join('\\W+')}`))
    }
    expect(barre(container, PREMIERE)).toHaveAccessibleName(/, passée$/)
    expect(barre(container, CONVERSION_STAGE)).toHaveAccessibleName(/, pas encore atteinte$/)
  })

  it('passée en vert avec sa date, en cours « Vous êtes ici », à venir en gris et sans date', () => {
    const { container } = rendre({}, { historique: HISTO })
    expect(barre(container, PREMIERE)).toHaveClass('lw-etapes__pas--fait')
    expect(detail(container, PREMIERE)).toBe('22 déc.')
    expect(barre(container, DEUXIEME)).toHaveClass('lw-etapes__pas--ici')
    expect(barre(container, DEUXIEME)).toHaveAttribute('aria-current', 'step')
    expect(detail(container, DEUXIEME)).toBe('Vous êtes ici')
    for (const cle of PARCOURS.slice(2)) {
      expect(barre(container, cle)).toHaveClass('lw-etapes__pas--avenir')
      expect(detail(container, cle)).toBe('')
    }
  })

  it('la date vient de la dernière entrée dans l’étape, lue au besoin dans chatter_recent', () => {
    const { container } = rendre({
      stage: TROISIEME,
      chatter_recent: [
        passage(2, DEUXIEME, TROISIEME, '2026-12-30T10:00:00Z'),
        passage(1, PREMIERE, DEUXIEME, '2026-12-28T10:00:00Z'),
      ],
    })
    expect(detail(container, DEUXIEME)).toBe('28 déc.')
  })

  it('sans historique, aucune date inventée (étape sautée comprise)', () => {
    const { container } = rendre({ stage: QUATRIEME })
    for (const cle of PARCOURS.slice(0, 3)) {
      expect(barre(container, cle)).toHaveClass('lw-etapes__pas--fait')
      expect(detail(container, cle)).toBe('')
    }
  })

  it('un lead Froid ne montre comme passées que les étapes franchies, jamais « Signé »', () => {
    const { container } = rendre({ stage: COLD_STAGE }, {
      historique: [
        ...HISTO,
        passage(2, DEUXIEME, CONVERSION_STAGE, '2026-12-29T10:00:00Z'),
        passage(3, CONVERSION_STAGE, COLD_STAGE, '2026-12-30T10:00:00Z'),
      ],
    })
    expect(barre(container, COLD_STAGE)).toHaveClass('lw-etapes__pas--ici')
    expect(barre(container, PREMIERE)).toHaveClass('lw-etapes__pas--fait')
    expect(barre(container, DEUXIEME)).toHaveClass('lw-etapes__pas--fait')
    expect(barre(container, CONVERSION_STAGE)).toHaveClass('lw-etapes__pas--avenir')
    expect(detail(container, CONVERSION_STAGE)).toBe('')
    expect(barre(container, TROISIEME)).toHaveClass('lw-etapes__pas--avenir')
    expect(container.querySelector('.lw-etapes__rang')).toHaveTextContent('à part du parcours')
  })

  it('feuille : vert, bleu nuit, gris et Froid en pointillé, par les jetons', () => {
    const css = readFileSync('src/styles/lead/102-fiche-etapes.css', 'utf8')
    for (const jeton of ['--ok', '--nuit', '--a-venir']) expect(css).toContain(`var(${jeton})`)
    expect(css).toMatch(/--froid::before\s*\{[^}]*dashed/)
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i)
  })
})
