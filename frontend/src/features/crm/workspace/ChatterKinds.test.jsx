import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import ChatterTimeline from '../../../components/ChatterTimeline'
import { readFileSync } from 'node:fs'

/* LW37 — sémantiques MIGRÉES de LeadFormChatterActivities.test.mjs,
   LeadFormUnifiedTimeline.test.mjs et LeadFormNTMKT11ChatterMarketing.test.jsx.
   Le rendu des GENRES de chatter (OUTCOME_LABELS appel/e-mail, cycle de vie
   devis, touche marketing + lien cliquable, pièce jointe de note VX111) vit
   désormais dans `components/ChatterTimeline` — la seule source de rendu du
   chatter, exercée par l'onglet Historique du workspace (TimelineTab). Les
   anciens tests grattaient la SOURCE de LeadForm.jsx (disparue en LW13) ; on
   teste ici le RENDU réel, plus robuste. */

const base = { user_nom: 'Karim', created_at: '2026-07-19T10:00:00Z' }

afterEach(cleanup)

describe('LW37 — genres de chatter (ChatterTimeline)', () => {
  it('appel journalisé : 📞 + libellé de résultat (OUTCOME_LABELS) + corps', () => {
    render(<ChatterTimeline entries={[{ ...base, id: 1, kind: 'appel', outcome: 'joint', body: 'RAS visite prévue' }]} />)
    const item = document.querySelector('.chatter-appel')
    expect(item.textContent).toContain('📞')
    expect(item.textContent).toContain('Joint') // OUTCOME_LABELS.joint
    expect(item.textContent).toContain('RAS visite prévue')
  })

  it('e-mail journalisé : ✉️ + libellé de résultat + corps', () => {
    render(<ChatterTimeline entries={[{ ...base, id: 2, kind: 'email', outcome: 'interesse', body: 'devis demandé' }]} />)
    const item = document.querySelector('.chatter-email')
    expect(item.textContent).toContain('✉️')
    expect(item.textContent).toContain('Intéressé') // OUTCOME_LABELS.interesse
    expect(item.textContent).toContain('devis demandé')
  })

  it('cycle de vie devis : les 5 genres portent 5 icônes distinctes', () => {
    const kinds = ['devis_sent', 'devis_opened', 'devis_signed', 'devis_refused', 'devis_engagement']
    render(<ChatterTimeline entries={kinds.map((k, i) => ({ ...base, id: 10 + i, kind: k }))} />)
    const icons = ['📤', '👁️', '✅', '❌', '📊']
    const txt = document.querySelector('.chatter-timeline').textContent
    icons.forEach((ic) => expect(txt).toContain(ic))
    expect(new Set(icons).size).toBe(5)
  })

  it('note manuelle : 📝 + corps', () => {
    render(<ChatterTimeline entries={[{ ...base, id: 3, kind: 'note', body: 'appelé, absent' }]} />)
    const item = document.querySelector('.chatter-note')
    expect(item.textContent).toContain('📝')
    expect(item.textContent).toContain('appelé, absent')
  })

  it('VX111 — une note avec pièce jointe rend le lien via le proxy Django (attachment_url)', () => {
    render(<ChatterTimeline entries={[{
      ...base, id: 6, kind: 'note', body: 'photo toiture',
      attachment_url: '/media/leads/1/toit.png', attachment_filename: 'toit.png',
    }]}
    />)
    const link = screen.getByRole('link', { name: /toit\.png/ })
    expect(link).toHaveAttribute('href', '/media/leads/1/toit.png')
  })
})

describe('LW37 — NTMKT11 : touches marketing (campagne/séquence)', () => {
  it('une touche marketing reconnue est taguée + lien cliquable quand résolue', () => {
    render(
      <ChatterTimeline
        entries={[{ ...base, id: 4, kind: 'note', body: 'Campagne « Réveil été » envoyée' }]}
        resolveMarketingLink={(type, nom) => (
          type === 'campagne' && nom === 'Réveil été' ? '/marketing/campagnes/7' : null
        )}
      />,
    )
    expect(document.querySelector('.chatter-item-marketing')).toBeTruthy()
    const link = screen.getByRole('link', { name: /Voir la campagne/ })
    expect(link).toHaveAttribute('href', '/marketing/campagnes/7')
  })

  it('touche marketing NON résolue : reste taguée mais sans lien (jamais de lien inventé)', () => {
    render(
      <ChatterTimeline
        entries={[{ ...base, id: 5, kind: 'note', body: 'Séquence « Ambiguë » cliquée' }]}
        resolveMarketingLink={() => null}
      />,
    )
    expect(document.querySelector('.chatter-item-marketing')).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Voir la séquence/ })).toBeNull()
  })
})

/* E6 (release-verify, 31/12/2026) — le rond à initiales du fil du lead portait du blanc
   sur la teinte dérivée du nom (3,55:1 sur #ea580c, 10 px gras). Le fil du lead impose
   une paire de jetons de thème, quelle que soit la teinte : 4,5:1 dans les trois thèmes. */
const SELECTEUR_ROND = '.lw-context-timeline .chatter-item > span[title]'
const lireSource = (rel) => readFileSync(`${globalThis.process.cwd()}/src/${rel}`, 'utf8')

// Couleur de jeton (hex ou oklch) → sRGB linéaire → luminance relative.
function luminance(valeur) {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(valeur)
  let rvb
  if (hex) {
    rvb = hex.slice(1).map((h) => parseInt(h, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  } else {
    const [, L, C, H] = /^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/.exec(valeur)
    const a = C * Math.cos((H * Math.PI) / 180)
    const b = C * Math.sin((H * Math.PI) / 180)
    const l = (L / 100 + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (L / 100 - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const z = (L / 100 - 0.0894841775 * a - 1.291485548 * b) ** 3
    rvb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * z,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * z,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * z,
    ].map((v) => Math.min(1, Math.max(0, v)))
  }
  return 0.2126 * rvb[0] + 0.7152 * rvb[1] + 0.0722 * rvb[2]
}

describe('E6 — contraste du rond à initiales dans le fil du lead', () => {
  const regle = () => {
    const css = lireSource('styles/lead/14-chatter.css')
    const debut = css.indexOf(`${SELECTEUR_ROND} {`)
    expect(debut, 'règle du rond du fil attendue dans 14-chatter.css').toBeGreaterThan(-1)
    return css.slice(debut, css.indexOf('}', debut))
  }

  it('le sélecteur atteint chaque rond du fil (toutes les teintes, pièce jointe sans auteur comprise)', () => {
    const noms = Array.from({ length: 120 }, (_, i) => `Personne ${String.fromCharCode(65 + (i % 26))}${i} Essai`)
    render(
      <div className="lw-context-timeline">
        <ChatterTimeline
          entries={noms.map((n, i) => ({ ...base, id: 100 + i, kind: 'note', user_nom: n, body: 'x' }))}
          attachments={[{ id: 1, filename: 'toit.png', url: '/x', created_at: base.created_at }]}
        />
      </div>,
    )
    const ronds = [...document.querySelectorAll('.chatter-item > span[title]')]
    expect(new Set(ronds.map((r) => r.style.background)).size).toBeGreaterThanOrEqual(15)
    expect(document.querySelectorAll(SELECTEUR_ROND)).toHaveLength(noms.length + 1)
  })

  it.each([
    ['clair', /^:root \{$/m],
    ['sombre', /^\.dark \{$/m],
    ['plein soleil', /^:root\[data-sunlight='1'\] \{$/m],
  ])('thème %s : texte et fond du rond à 4,5:1 au moins', (_, ouverture) => {
    const corps = regle()
    // `!important` : la teinte d'Avatar est posée en style en ligne.
    const jeton = (prop) => new RegExp(`\\n\\s*${prop}: var\\((--[\\w-]+)\\) !important;`).exec(corps)?.[1]
    const fond = jeton('background')
    const texte = jeton('color')
    expect(fond).toBeTruthy()
    expect(texte).toBeTruthy()
    const tokens = lireSource('design/tokens.css')
    const bloc = tokens.slice(tokens.search(ouverture))
    const valeur = (nom) => new RegExp(`\\n\\s*${nom}:\\s*([^;]+);`).exec(bloc)[1].trim()
    const [clair, sombre] = [luminance(valeur(fond)), luminance(valeur(texte))].sort((a, b) => b - a)
    expect((clair + 0.05) / (sombre + 0.05)).toBeGreaterThanOrEqual(4.5)
  })
})
